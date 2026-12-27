// Vercel Serverless Function (Node): backend JEV + Developer per ATMO pubblicato.
//
// Su Vercel non esiste il push-server locale: questa funzione espone gli STESSI
// endpoint (/api/jev/status, /api/jev/analyze, /api/jev/calibrate, /api/developer/*)
// riusando i moduli condivisi in src/services/jev e src/services/developer.
// La JEV_API_KEY vive SOLO qui (Environment Variable Vercel), mai nel frontend.

import { readJevEnv, buildJevQuestions, buildJevCalibrationQuestions, callJev } from './jevServerCore.js';
import { createJevCache, buildJevCacheKey } from './jevCache.js';
import { createJevCircuitBreaker } from './jevCircuitBreaker.js';
import { parseJevResponse } from './jevSchema.js';
import { parseJevCalibration } from './jevCalibrationSchema.js';
import { createDevMetrics } from '../developer/devMetrics.js';
import { createLazyMetricsStore, createMetricsStore, describeMetricsStoreEnv, TEST_METRICS_PREFIX } from '../developer/metricsStore.js';
import { createDeveloperAuth, verifyPassword } from '../developer/developerAuth.js';
import { JEV_DEFAULT_PRICE_PER_MTOK } from '../developer/jevCost.js';
import { deriveStatisticalDecision } from './jevFallback.js';
import {
  createSharedRateLimiter,
  jevPayloadHash,
  clientIpFromRequest,
  isAllowedApiOrigin,
  validateJevRequestBody,
  JEV_MAX_BODY_BYTES,
} from './apiGuard.js';

// Rate limit anti-abuso quota Jev. Contatore CONDIVISO tra istanze
// serverless via Redis REST quando le env KV/Upstash sono configurate
// (stesse delle metriche); senza env ripiega in-memory best-effort
// (tetto = limite x istanze) e il tetto duro resta il limite di spesa
// lato provider. Valori larghi per l'uso normale dell'app (analyze a ogni
// cambio localita', calibrate al massimo ogni ~10 min per area).
const analyzeLimiter = createSharedRateLimiter({ limit: Number(process.env.JEV_RATE_LIMIT_ANALYZE || 20), windowMs: 60 * 1000, namespace: 'analyze' });
const calibrateLimiter = createSharedRateLimiter({ limit: Number(process.env.JEV_RATE_LIMIT_CALIBRATE || 10), windowMs: 60 * 1000, namespace: 'calibrate' });
const jevGlobalLimiter = createSharedRateLimiter({ limit: Number(process.env.JEV_RATE_LIMIT_GLOBAL || 300), windowMs: 60 * 1000, namespace: 'global' });

const jev = readJevEnv(process.env);
const cacheTtlMs = Number(process.env.JEV_CACHE_TTL_MS || 12 * 60 * 1000);
const jevCache = createJevCache({ ttlMs: cacheTtlMs });
const jevBreaker = createJevCircuitBreaker({
  failureThreshold: Number(process.env.JEV_FAILURE_THRESHOLD || 3),
  cooldownMs: Number(process.env.JEV_COOLDOWN_MS || 60000),
});
// Store pigro: la risoluzione Redis/memory avviene al primo uso reale e viene
// ripetuta finche' risulta memory con env nel frattempo configurate (punto 8).
// Solo telemetria: nessun effetto su forecast, JEV, pesi o cache.
const metrics = createDevMetrics({
  pricePerMTok: Number(process.env.JEV_PRICE_PER_MTOK || JEV_DEFAULT_PRICE_PER_MTOK),
  store: createLazyMetricsStore(() => process.env),
});

// Diagnostica server-side sicura (punto 1): solo booleani, mai URL o token.
try {
  const d = describeMetricsStoreEnv(process.env);
  console.log(`[jev] telemetry storage redisConfigured=${d.configured} redisProvider=${d.provider}`);
} catch { /* log best effort */ }
const developerAuth = createDeveloperAuth({
  passwordHash: process.env.DEVELOPER_PASSWORD_HASH || '',
  // Token HMAC stateless (validi cross-istanza): chiave derivata da hash +
  // questo secret opzionale. Stesso valore su ogni istanza (env di progetto).
  sessionSecret: process.env.DEVELOPER_SESSION_SECRET || '',
  sessionTtlMs: Number(process.env.DEVELOPER_SESSION_TTL_MS || 30 * 60 * 1000),
  maxAttempts: Number(process.env.DEVELOPER_MAX_ATTEMPTS || 5),
  globalMaxAttempts: Number(process.env.DEVELOPER_GLOBAL_MAX_ATTEMPTS || 50),
  lockoutMs: Number(process.env.DEVELOPER_LOCKOUT_MS || 5 * 60 * 1000),
  verify: (password, hash) => verifyPassword(password, hash, {
    loadBcrypt: () => import('bcryptjs'),
    loadArgon2: () => import('argon2'),
  }),
});
const serverStartedAt = Date.now();

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(obj));
}

function routePath(req) {
  const url = req.url || '/';
  const q = url.indexOf('?');
  return q >= 0 ? url.slice(0, q) : url;
}

class BodyTooLargeError extends Error {}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > JEV_MAX_BODY_BYTES) {
      throw new BodyTooLargeError('payload_too_large');
    }
    return req.body;
  }
  return new Promise((resolve, reject) => {
    let data = '';
    let settled = false;
    req.on('data', (c) => {
      if (settled) return;
      data += c;
      if (Buffer.byteLength(data, 'utf8') > JEV_MAX_BODY_BYTES) {
        settled = true;
        reject(new BodyTooLargeError('payload_too_large'));
        req.destroy?.();
      }
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
    });
    req.on('error', () => { if (!settled) { settled = true; resolve({}); } });
  });
}

async function checkJevRateLimit(req, res, limiter) {
  const ip = clientIpFromRequest(req);
  const perIp = await limiter.check(ip);
  const global = perIp.allowed ? await jevGlobalLimiter.check('global') : perIp;
  if (perIp.allowed && global.allowed) return true;
  const retryAfterMs = Math.max(perIp.retryAfterMs, global.retryAfterMs);
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
  send(res, 429, { ok: false, reason: 'rate_limited' });
  return false;
}

function readAuthToken(req) {
  const header = req.headers?.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(header);
  return m ? m[1].trim() : '';
}

// Status pubblico anonimo (/api/status, /api/jev/status): solo booleani
// innocui. Modello, ultimo successo/errore, latenza, TTL cache e stato
// breaker dettagliato restano negli endpoint Developer autenticati
// (jevStatusPayload): la UI pubblica non usa questi endpoint, DeveloperSheet
// legge /api/developer/jev e /api/developer/stats con token.
function publicJevStatusPayload() {
  const available = jev.enabled && Boolean(jev.apiKey) && jevBreaker.snapshot().state !== 'open';
  return { enabled: jev.enabled, configured: Boolean(jev.apiKey), available };
}

async function jevStatusPayload() {
  const breaker = jevBreaker.snapshot();
  const snap = await metrics.snapshot();
  const available = jev.enabled && Boolean(jev.apiKey) && breaker.state !== 'open';
  return {
    enabled: jev.enabled,
    configured: Boolean(jev.apiKey),
    available,
    source: snap.lastSource || (available ? 'jev' : 'statistics'),
    circuitBreaker: breaker.state,
    cacheEnabled: true,
    cacheTtlSeconds: Math.round(cacheTtlMs / 1000),
    lastSuccess: snap.lastSuccessAt,
    lastFailure: snap.lastFailureReason,
    lastLatencyMs: snap.lastLatencyMs,
    model: jev.model,
  };
}

function developerSystemPayload() {
  const breaker = jevBreaker.snapshot();
  const available = jev.enabled && Boolean(jev.apiKey) && breaker.state !== 'open';
  return {
    frontend: 'online',
    // Su Vercel non esiste alcun push-server: dichiararlo 'online' e' falso e
    // rende la dashboard incoerente (pill verde + pushBackend unsupported).
    pushServer: 'unavailable',
    jev: jev.enabled ? (available ? 'online' : 'offline') : 'disabled',
    statistics: 'ready',
    cache: 'ready',
    // Vercel non puo' ospitare il push-server persistente: il backend push NON e' disponibile.
    pushBackend: 'unsupported',
    backend: 'vercel',
    uptimeSeconds: Math.round((Date.now() - serverStartedAt) / 1000),
    host: 'vercel',
    port: 443,
    node: process.version,
    platform: process.platform,
    breaker,
  };
}

function developerProtectionEnabled() {
  return Boolean(process.env.DEVELOPER_PASSWORD_HASH);
}

// Fail-closed: senza DEVELOPER_PASSWORD_HASH la Developer Mode e' CHIUSA
// (503 not_configured), mai ad accesso libero. Su Vercel l'hash va impostato
// nelle Environment Variables; in locale in push-server/.env.
function requireDeveloper(req, res) {
  if (!developerProtectionEnabled()) {
    send(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
    return false;
  }
  if (developerAuth.validate(readAuthToken(req))) return true;
  send(res, 401, { ok: false, error: 'Autenticazione richiesta.' });
  return false;
}

async function callTypeSafe(payload, questions) {
  return callJev({
    payload,
    questions,
    apiKey: jev.apiKey,
    baseUrl: jev.baseUrl,
    model: jev.model,
    timeoutMs: jev.timeoutMs,
  });
}

export async function handleRequest(req, res) {
  // CORS ristretto alle origini proprie (dominio principale, same-host,
  // Capacitor; localhost/LAN solo fuori produzione, vedi apiGuard): niente
  // '*' che permetteva a qualsiasi sito di chiamare le API Jev a pagamento
  // dal browser dei visitatori.
  const origin = req.headers?.origin;
  if (origin && !isAllowedApiOrigin(origin, req.headers?.host)) {
    return send(res, 403, { ok: false, error: 'Origine non consentita.' });
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }

  const path = routePath(req);
  const method = req.method;

  try {
    if (method === 'GET' && path === '/api/status') {
      return send(res, 200, { ok: true, push: false, backend: 'vercel', jev: publicJevStatusPayload() });
    }

    if (method === 'GET' && path === '/api/jev/status') {
      return send(res, 200, { ok: true, ...publicJevStatusPayload() });
    }

    if (method === 'POST' && path === '/api/jev/analyze') {
      if (!(await checkJevRateLimit(req, res, analyzeLimiter))) return;
      if (!jev.enabled) { await metrics.noteFallback({ reason: 'disabled' }); return send(res, 503, { ok: false, reason: 'disabled' }); }
      if (!jev.apiKey) { await metrics.noteFallback({ reason: 'missing_api_key' }); return send(res, 503, { ok: false, reason: 'missing_api_key' }); }
      const data = await readBody(req);
      const validation = validateJevRequestBody(data, 'analyze');
      if (!validation.ok) return send(res, validation.status, { ok: false, reason: validation.reason });
      const { payload, meta } = data;
      const key = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
      const cached = jevCache.get(key);
      // Cache HIT: nessuna richiesta API reale -> non incrementa "Richieste".
      if (cached) { await metrics.noteCacheHit(); metrics.log('Cache hit'); return send(res, 200, { ok: true, ...cached }); }
      await metrics.noteRequest();
      await metrics.noteCacheMiss();
      if (!jevBreaker.canAttempt()) { await metrics.noteFallback({ reason: 'circuit_open' }); return send(res, 503, { ok: false, reason: 'circuit_open' }); }
      const started = Date.now();
      try {
        const body = await callTypeSafe(payload, buildJevQuestions());
        parseJevResponse(body);
        const latencyMs = Date.now() - started;
        jevBreaker.onSuccess();
        jevCache.set(key, body);
        await metrics.noteSuccess({ latencyMs, usage: body?.usage });
        metrics.log(`Jev success ${latencyMs} ms`);
        return send(res, 200, { ok: true, ...body });
      } catch (err) {
        const latencyMs = Date.now() - started;
        jevBreaker.onFailure();
        const reason = err?.code || 'upstream_error';
        await metrics.noteFailure({ reason, latencyMs });
        const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
        console.error(`[jev] analyze upstream error reason=${reason} status=${err?.status ?? 'n/a'}`);
        return send(res, status, { ok: false, reason: 'upstream_error' });
      }
    }

    if (method === 'POST' && path === '/api/jev/calibrate') {
      if (!(await checkJevRateLimit(req, res, calibrateLimiter))) return;
      if (!jev.enabled) { await metrics.noteCalibrationFailure({ reason: 'disabled' }); return send(res, 503, { ok: false, reason: 'disabled' }); }
      if (!jev.apiKey) { await metrics.noteCalibrationFailure({ reason: 'missing_api_key' }); return send(res, 503, { ok: false, reason: 'missing_api_key' }); }
      const data = await readBody(req);
      const validation = validateJevRequestBody(data, 'calibrate');
      if (!validation.ok) return send(res, validation.status, { ok: false, reason: validation.reason });
      const { payload, meta } = data;
      const key = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
      const cached = jevCache.get(key);
      // Cache HIT: nessuna richiesta API reale -> solo hit/miss coerenti.
      if (cached) { await metrics.noteCacheHit(); return send(res, 200, { ok: true, ...cached }); }
      await metrics.noteCalibrationRequest();
      await metrics.noteCacheMiss();
      if (!jevBreaker.canAttempt()) { await metrics.noteCalibrationFailure({ reason: 'circuit_open' }); return send(res, 503, { ok: false, reason: 'circuit_open' }); }
      const started = Date.now();
      try {
        const body = await callTypeSafe(payload, buildJevCalibrationQuestions());
        parseJevCalibration(body);
        const latencyMs = Date.now() - started;
        jevBreaker.onSuccess();
        jevCache.set(key, body);
        await metrics.noteCalibrationSuccess({ latencyMs, usage: body?.usage });
        metrics.log(`Jev calibration success ${latencyMs} ms`);
        return send(res, 200, { ok: true, ...body });
      } catch (err) {
        const latencyMs = Date.now() - started;
        jevBreaker.onFailure();
        const reason = err?.code || 'upstream_error';
        await metrics.noteCalibrationFailure({ reason, latencyMs });
        metrics.log(`Jev calibration ${reason}${Number.isFinite(err?.status) ? ` (${err.status})` : ''}`);
        const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
        console.error(`[jev] calibrate upstream error reason=${reason} status=${err?.status ?? 'n/a'}`);
        return send(res, status, { ok: false, reason: 'upstream_error' });
      }
    }

    // --- Developer Mode ---
    if (method === 'POST' && path === '/api/developer/login') {
      const data = await readBody(req);
      if (!developerProtectionEnabled()) return send(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
      // Lockout per-IP: un terzo che sbaglia password blocca solo il suo IP.
      const result = await developerAuth.login(data?.password, clientIpFromRequest(req));
      if (result.ok) { await metrics.noteLogin(true); return send(res, 200, { ok: true, token: result.token, expiresInSeconds: result.expiresInSeconds }); }
      await metrics.noteLogin(false);
      if (result.reason === 'locked') { res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.retryAfterMs || 0) / 1000)))); return send(res, 429, { ok: false, error: 'Autenticazione fallita.' }); }
      return send(res, 401, { ok: false, error: 'Autenticazione fallita.' });
    }
    if (method === 'POST' && path === '/api/developer/logout') {
      if (!developerProtectionEnabled()) return send(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
      const token = readAuthToken(req);
      if (!developerAuth.validate(token)) return send(res, 401, { ok: false, error: 'Autenticazione richiesta.' });
      developerAuth.logout(token);
      return send(res, 200, { ok: true });
    }
    if (method === 'GET' && path === '/api/developer/stats') {
      if (!requireDeveloper(req, res)) return;
      return send(res, 200, { ok: true, jev: await jevStatusPayload(), metrics: await metrics.snapshot(), developer: developerAuth.snapshot(), developerProtection: developerProtectionEnabled() });
    }
    if (method === 'GET' && path === '/api/developer/jev') {
      if (!requireDeveloper(req, res)) return;
      return send(res, 200, { ok: true, ...(await jevStatusPayload()), metrics: await metrics.snapshot() });
    }
    if (method === 'GET' && path === '/api/developer/system') {
      if (!requireDeveloper(req, res)) return;
      return send(res, 200, { ok: true, ...developerSystemPayload() });
    }
    if (method === 'GET' && path === '/api/developer/logs') {
      if (!requireDeveloper(req, res)) return;
      return send(res, 200, { ok: true, events: metrics.getEvents() });
    }
    if (method === 'POST' && path === '/api/developer/metrics/reset') {
      // Reset della telemetria condivisa: stessa protezione dell'area Developer.
      if (!requireDeveloper(req, res)) return;
      const ok = await metrics.reset();
      metrics.log(ok ? 'Metriche resettate' : 'Reset metriche fallito (storage)');
      return send(res, 200, { ok, metrics: await metrics.snapshot() });
    }
    if (method === 'POST' && path === '/api/developer/storage/test') {
      // Test interno dell'adapter (punto 4): verifica la persistenza SENZA usare
      // JEV (nessuna chiamata TypeSafe, nessun token consumato). Opera SOLO sulla
      // chiave di test isolata e la cancella alla fine: mai la telemetria reale.
      if (!requireDeveloper(req, res)) return;
      const desc = describeMetricsStoreEnv(process.env);
      const testStore = createMetricsStore(process.env, { prefix: TEST_METRICS_PREFIX });
      const steps = {};
      let ok = false;
      try {
        if (!testStore.configured) {
          return send(res, 200, {
            ok: false,
            reason: 'storage_not_configured',
            steps,
            storage: { provider: desc.provider, configured: false, available: false },
          });
        }
        // Campi reali (requests/lastSource) ma sotto il prefix di test isolato:
        // la telemetria vera (prefix atmo:dm:) non viene mai toccata.
        await testStore.apply({ incr: {}, set: { lastSource: 'probe-1' } });
        const r1 = await testStore.readAll();
        steps.writeRead = r1?.lastSource === 'probe-1';
        await testStore.increment({ requests: 1 });
        await testStore.increment({ requests: 1 });
        const r2 = await testStore.readAll();
        steps.increment = Number(r2?.requests) === 2;
        await testStore.reset();
        const r3 = await testStore.readAll();
        steps.reset = r3?.lastSource == null && r3?.requests == null;
        ok = steps.writeRead === true && steps.increment === true && steps.reset === true;
        return send(res, 200, {
          ok,
          steps,
          storage: { provider: testStore.kind === 'redis-rest' ? desc.provider : 'memory', configured: true, available: ok },
        });
      } catch (err) {
        console.error('[jev] developer storage test error', err?.message || err);
        return send(res, 200, {
          ok: false,
          reason: 'storage_error',
          steps,
          storage: { provider: desc.provider, configured: true, available: false },
        });
      } finally {
        try { await testStore.reset(); } catch { /* cleanup best effort */ }
      }
    }
    if (method === 'POST' && path === '/api/developer/test/jev') {
      if (!requireDeveloper(req, res)) return;
      await metrics.noteTestJev();
      if (!jev.enabled || !jev.apiKey) return send(res, 200, { ok: false, source: 'statistics', reason: !jev.enabled ? 'disabled' : 'missing_api_key', latencyMs: null });
      const started = Date.now();
      try {
        const body = await callTypeSafe({ test: true, note: 'minimal developer test' }, buildJevQuestions());
        parseJevResponse(body);
        const latencyMs = Date.now() - started;
        await metrics.noteSuccess({ latencyMs, usage: body?.usage });
        return send(res, 200, { ok: true, source: 'jev', latencyMs, model: body?.model || jev.model, usage: body?.usage || null });
      } catch (err) {
        const latencyMs = Date.now() - started;
        const reason = err?.code || 'upstream_error';
        await metrics.noteFailure({ reason, latencyMs });
        return send(res, 200, { ok: false, source: 'statistics', reason, latencyMs });
      }
    }
    if (method === 'POST' && path === '/api/developer/test/fallback') {
      if (!requireDeveloper(req, res)) return;
      await metrics.noteTestFallback();
      const decision = deriveStatisticalDecision({
        current: { temperature: 22, windSpeed: 14, windGusts: 30, precipitationProbability: 45, cape: 400, confidence: { score: 82 }, outliers: [], models: { icon_eu: { temperature: 22 }, ecmwf_ifs025: { temperature: 22.4 }, gfs_seamless: { temperature: 21.7 } } },
        hourly: [],
        daily: [],
      });
      return send(res, 200, { ok: true, simulated: true, reason: 'simulated_error', source: decision.source, decision });
    }

    return send(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    if (err instanceof BodyTooLargeError) {
      return send(res, 413, { ok: false, reason: 'payload_too_large' });
    }
    console.error('[jev] request error', err?.message || err);
    return send(res, 400, { ok: false, error: 'Richiesta non valida.' });
  }
}

export default handleRequest;
