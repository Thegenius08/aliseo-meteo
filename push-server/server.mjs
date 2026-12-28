// MeteoConsensus push-server — invia le allerte anche a web app chiusa.
// Uso: 1) `npm install`  2) chiavi in .env (`npm run gen-vapid`)  3) `npm start`
// Va tenuto in esecuzione su un PC/server sempre acceso con accesso a internet:
// è lui a interrogare Open-Meteo e a svegliare i dispositivi via Web Push
// (FCM/APNs dei browser). Senza questo processo, restano solo gli avvisi in-app.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webpushModule from 'web-push';
// Motore decisionale Jev: la logica e' condivisa col frontend (src/services/jev)
// per non duplicare nulla. La JEV_API_KEY vive SOLO qui, mai nel browser.
import { createJevCache, buildJevCacheKey } from '../src/services/jev/jevCache.js';
import { createJevCircuitBreaker } from '../src/services/jev/jevCircuitBreaker.js';
import { parseJevResponse } from '../src/services/jev/jevSchema.js';
import { parseJevCalibration } from '../src/services/jev/jevCalibrationSchema.js';
import { buildJevQuestions, buildJevCalibrationQuestions, callJev } from '../src/services/jev/jevServerCore.js';
import {
  JEV_MODEL,
  JEV_SERVER_TIMEOUT_MS,
  JEV_DEFAULT_CACHE_TTL_MS,
  JEV_DEFAULT_FAILURE_THRESHOLD,
  JEV_DEFAULT_COOLDOWN_MS,
} from '../src/types/jev.js';
import { createDevMetrics } from '../src/services/developer/devMetrics.js';
import { createMetricsStore } from '../src/services/developer/metricsStore.js';
import { JEV_DEFAULT_PRICE_PER_MTOK } from '../src/services/developer/jevCost.js';
import { createDeveloperAuth, verifyPassword } from '../src/services/developer/developerAuth.js';
import { deriveStatisticalDecision } from '../src/services/jev/jevFallback.js';
import {
  isAllowedOrigin,
  isValidLatLon,
  isValidPushEndpoint,
  clientIpFromRequest as localClientIp,
  parseTrustProxy,
  isValidRegistrationToken,
} from './originGuard.mjs';
import {
  createSubscriptionStore,
  applyPollResults,
  upsertSubscription,
  removeSubscription,
  DEFAULT_MAX_SUBSCRIPTIONS,
  DEFAULT_SUBSCRIPTION_MAX_AGE_MS,
  DEFAULT_MAX_SEND_FAILURES,
} from './subscriptionStore.mjs';
import { createRateLimiter, validateJevRequestBody, jevPayloadHash } from '../src/services/jev/apiGuard.js';

// Rate limit anti-abuso quota Jev (stessi valori del backend Vercel).
const analyzeLimiter = createRateLimiter({ limit: 20, windowMs: 60 * 1000 });
const calibrateLimiter = createRateLimiter({ limit: 10, windowMs: 60 * 1000 });
const jevGlobalLimiter = createRateLimiter({ limit: 300, windowMs: 60 * 1000 });

function checkJevRateLimit(req, res, limiter) {
  // IP dal socket: X-Real-IP/XFF solo con TRUST_PROXY esplicito (vedi
  // originGuard.mjs); fidarsene di default aggirava limiti e lockout.
  const perIp = limiter.check(localClientIp(req, { trustProxy: config.TRUST_PROXY }));
  const global = perIp.allowed ? jevGlobalLimiter.check('global') : perIp;
  if (perIp.allowed && global.allowed) return true;
  const retryAfterMs = Math.max(perIp.retryAfterMs, global.retryAfterMs);
  res.setHeader('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1000))));
  sendJson(res, 429, { ok: false, reason: 'rate_limited' });
  return false;
}

const webpush = webpushModule.default || webpushModule;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- Config da .env (formato KEY=VALUE, senza dipendenze) ---
function loadEnv() {
  const env = {};
  try {
    const raw = fs.readFileSync(path.join(__dirname, '.env'), 'utf-8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq > 0) env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
  } catch {
    // nessun .env: si usano env di sistema / default
  }
  return {
    PORT: Number(env.PORT || process.env.PORT || 4174),
    // Bind locale di default: la Developer Dashboard non e' raggiungibile dalla rete.
    // Per un server push remoto (telefoni fuori casa) impostare HOST=0.0.0.0.
    HOST: env.HOST || process.env.HOST || '127.0.0.1',
    VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '',
    VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE_KEY || '',
    VAPID_CONTACT: env.VAPID_CONTACT || process.env.VAPID_CONTACT || 'mailto:fvma@example.com',
    POLL_MINUTES: Number(env.POLL_MINUTES || process.env.POLL_MINUTES || 30),
    // --- Jev (TypeSafe AI) — feature flag e configurazione ---
    // JEV_ENABLED=false disattiva Jev senza toccare il codice (statistiche).
    JEV_ENABLED: String(env.JEV_ENABLED ?? process.env.JEV_ENABLED ?? 'true') !== 'false',
    JEV_API_KEY: env.JEV_API_KEY || process.env.JEV_API_KEY || '',
    JEV_BASE_URL: env.JEV_BASE_URL || process.env.JEV_BASE_URL || 'https://api.typesafe.ai/v1/systemone',
    JEV_MODEL: env.JEV_MODEL || process.env.JEV_MODEL || JEV_MODEL,
    JEV_TIMEOUT_MS: Number(env.JEV_TIMEOUT_MS || process.env.JEV_TIMEOUT_MS || JEV_SERVER_TIMEOUT_MS),
    JEV_CACHE_TTL_MS: Number(env.JEV_CACHE_TTL_MS || process.env.JEV_CACHE_TTL_MS || JEV_DEFAULT_CACHE_TTL_MS),
    JEV_FAILURE_THRESHOLD: Number(env.JEV_FAILURE_THRESHOLD || process.env.JEV_FAILURE_THRESHOLD || JEV_DEFAULT_FAILURE_THRESHOLD),
    JEV_COOLDOWN_MS: Number(env.JEV_COOLDOWN_MS || process.env.JEV_COOLDOWN_MS || JEV_DEFAULT_COOLDOWN_MS),
    JEV_PRICE_PER_MTOK: Number(env.JEV_PRICE_PER_MTOK || process.env.JEV_PRICE_PER_MTOK || JEV_DEFAULT_PRICE_PER_MTOK),
    // --- Developer Mode: fail-closed ---
    // Senza DEVELOPER_PASSWORD_HASH gli endpoint /api/developer/* sono CHIUSI
    // (503 not_configured), mai ad accesso libero. Genera l'hash con:
    //   node scripts/hash-developer-password.mjs   (dalla root del progetto)
    DEVELOPER_PASSWORD_HASH: env.DEVELOPER_PASSWORD_HASH || process.env.DEVELOPER_PASSWORD_HASH || '',
    DEVELOPER_SESSION_TTL_MS: Number(env.DEVELOPER_SESSION_TTL_MS || process.env.DEVELOPER_SESSION_TTL_MS || 30 * 60 * 1000),
    DEVELOPER_MAX_ATTEMPTS: Number(env.DEVELOPER_MAX_ATTEMPTS || process.env.DEVELOPER_MAX_ATTEMPTS || 5),
    DEVELOPER_GLOBAL_MAX_ATTEMPTS: Number(env.DEVELOPER_GLOBAL_MAX_ATTEMPTS || process.env.DEVELOPER_GLOBAL_MAX_ATTEMPTS || 50),
    DEVELOPER_LOCKOUT_MS: Number(env.DEVELOPER_LOCKOUT_MS || process.env.DEVELOPER_LOCKOUT_MS || 5 * 60 * 1000),
    // Segreto dedicato per firmare i token Developer (opzionale, consigliato):
    // combinato con l'hash; stesso valore ovunque si vogliano gli stessi token.
    DEVELOPER_SESSION_SECRET: env.DEVELOPER_SESSION_SECRET || process.env.DEVELOPER_SESSION_SECRET || '',
    // Fidarsi di X-Real-IP/X-Forwarded-For SOLO dietro un proprio reverse
    // proxy che li sovrascrive. Default: no, IP dal socket.
    TRUST_PROXY: parseTrustProxy(env.TRUST_PROXY || process.env.TRUST_PROXY),
    // Token di registrazione push opzionale: se impostato, /api/subscribe e
    // /api/unsubscribe richiedono header X-Push-Registration-Token uguale
    // (client: VITE_PUSH_REGISTRATION_TOKEN). Vuoto = default locale aperto.
    PUSH_REGISTRATION_TOKEN: env.PUSH_REGISTRATION_TOKEN || process.env.PUSH_REGISTRATION_TOKEN || '',
    PUSH_MAX_SUBSCRIPTIONS: Number(env.PUSH_MAX_SUBSCRIPTIONS || process.env.PUSH_MAX_SUBSCRIPTIONS || DEFAULT_MAX_SUBSCRIPTIONS),
    // Potatura iscrizioni: eta' massima senza aggiornamento (giorni, 0 = mai)
    // e fallimenti di invio consecutivi prima della rimozione (404/410 subito).
    PUSH_SUBSCRIPTION_MAX_AGE_DAYS: Number(env.PUSH_SUBSCRIPTION_MAX_AGE_DAYS || process.env.PUSH_SUBSCRIPTION_MAX_AGE_DAYS || (DEFAULT_SUBSCRIPTION_MAX_AGE_MS / 86400000)),
    PUSH_MAX_SEND_FAILURES: Number(env.PUSH_MAX_SEND_FAILURES || process.env.PUSH_MAX_SEND_FAILURES || DEFAULT_MAX_SEND_FAILURES),
    // --- Storage metriche Developer condiviso (OPZIONALE in locale) ---
    // Se assenti -> telemetria in memoria di processo. Su Vercel sono fornite
    // dall'integrazione KV/Upstash e restano SOLO lato server.
    KV_REST_API_URL: env.KV_REST_API_URL || process.env.KV_REST_API_URL || '',
    KV_REST_API_TOKEN: env.KV_REST_API_TOKEN || process.env.KV_REST_API_TOKEN || '',
    UPSTASH_REDIS_REST_URL: env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_URL || '',
    UPSTASH_REDIS_REST_TOKEN: env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '',
  };
}

const config = loadEnv();
// Le chiavi VAPID servono solo al push: senza di esse il server resta attivo
// per servire l'API Jev (utile per testare Jev senza configurare il push).
const pushEnabled = Boolean(config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY);
if (pushEnabled) {
  webpush.setVapidDetails(config.VAPID_CONTACT, config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY);
} else {
  console.warn('[push-server] Chiavi VAPID assenti: push disattivato (API Jev comunque attive).');
}

// --- Jev: cache condivisa + circuit breaker (configurabili da .env) ---
const jevCache = createJevCache({ ttlMs: config.JEV_CACHE_TTL_MS });
const jevBreaker = createJevCircuitBreaker({
  failureThreshold: config.JEV_FAILURE_THRESHOLD,
  cooldownMs: config.JEV_COOLDOWN_MS,
});

// --- Metriche/eventi Developer: storage condiviso se configurato, altrimenti
//     memoria di processo. Gli eventi diagnostici restano in-memory. ---
const metrics = createDevMetrics({
  pricePerMTok: config.JEV_PRICE_PER_MTOK,
  store: createMetricsStore(config),
});
const serverStartedAt = Date.now();

// Autenticazione Developer (verifica SOLO lato backend; nessuna password nel frontend).
const developerAuth = createDeveloperAuth({
  passwordHash: config.DEVELOPER_PASSWORD_HASH,
  sessionSecret: config.DEVELOPER_SESSION_SECRET,
  sessionTtlMs: config.DEVELOPER_SESSION_TTL_MS,
  maxAttempts: config.DEVELOPER_MAX_ATTEMPTS,
  globalMaxAttempts: config.DEVELOPER_GLOBAL_MAX_ATTEMPTS,
  lockoutMs: config.DEVELOPER_LOCKOUT_MS,
  verify: (password, hash) => verifyPassword(password, hash, {
    loadBcrypt: () => import('bcryptjs'),
    loadArgon2: () => import('argon2'),
  }),
});

function developerProtectionEnabled() {
  return Boolean(config.DEVELOPER_PASSWORD_HASH);
}

function readAuthToken(req) {
  const header = req.headers['authorization'] || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : '';
}

/** Fail-closed: senza hash configurato nega sempre (503), mai accesso libero. */
function requireDeveloper(req, res) {
  if (!developerProtectionEnabled()) {
    sendJson(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
    return false;
  }
  if (developerAuth.validate(readAuthToken(req))) return true;
  sendJson(res, 401, { ok: false, error: 'Autenticazione richiesta.' });
  return false;
}

async function handleDeveloperLogin(req, res) {
  let data = {};
  try {
    data = await readJson(req);
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Richiesta non valida.' });
  }
  if (!developerProtectionEnabled()) {
    return sendJson(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
  }
  // Lockout per-IP: un terzo che sbaglia password blocca solo il suo IP.
  const result = await developerAuth.login(data?.password, localClientIp(req, { trustProxy: config.TRUST_PROXY }));
  if (result.ok) {
    metrics.log('Developer login ok');
    return sendJson(res, 200, { ok: true, token: result.token, expiresInSeconds: result.expiresInSeconds });
  }
  if (result.reason === 'not_configured') {
    return sendJson(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
  }
  if (result.reason === 'locked') {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.retryAfterMs || 0) / 1000))));
    return sendJson(res, 429, { ok: false, error: 'Autenticazione fallita.' });
  }
  metrics.log('Developer login fallito');
  return sendJson(res, 401, { ok: false, error: 'Autenticazione fallita.' });
}

function handleDeveloperLogout(req, res) {
  if (!developerProtectionEnabled()) {
    return sendJson(res, 503, { ok: false, reason: 'not_configured', error: 'Developer Mode non configurata sul server.' });
  }
  const token = readAuthToken(req);
  if (!developerAuth.validate(token)) {
    return sendJson(res, 401, { ok: false, error: 'Autenticazione richiesta.' });
  }
  developerAuth.logout(token);
  return sendJson(res, 200, { ok: true });
}

/** Uno stato sintetico ma reale per il test fallback (nessun dato sensibile). */
function sampleWeatherData() {
  return {
    current: {
      temperature: 22,
      windSpeed: 14,
      windGusts: 30,
      precipitationProbability: 45,
      cape: 400,
      confidence: { score: 82 },
      outliers: [],
      models: {
        icon_eu: { temperature: 22 },
        ecmwf_ifs025: { temperature: 22.4 },
        gfs_seamless: { temperature: 21.7 },
      },
    },
    hourly: Array.from({ length: 12 }, (_, i) => ({
      time: `2026-01-01T${String(i).padStart(2, '0')}:00`,
      weatherCode: i === 4 ? 61 : 0,
      precipitation: i === 4 ? 2 : 0,
      precipitationProbability: i === 4 ? 70 : 20,
      temperature: 22,
    })),
    daily: [],
  };
}

// Status pubblico anonimo (/api/status, /api/jev/status): solo booleani
// innocui, come su Vercel. Dettagli (modello, ultimo successo/errore,
// latenza, TTL) solo negli endpoint Developer autenticati; il Launcher
// legge questi endpoint solo come health check e ne logga il corpo.
function publicJevStatusPayload() {
  const available = config.JEV_ENABLED && Boolean(config.JEV_API_KEY)
    && jevBreaker.snapshot().state !== 'open';
  return { enabled: config.JEV_ENABLED, configured: Boolean(config.JEV_API_KEY), available };
}

async function jevStatusPayload() {
  const breaker = jevBreaker.snapshot();
  const snap = await metrics.snapshot();
  const enabled = config.JEV_ENABLED;
  const configured = Boolean(config.JEV_API_KEY);
  const available = enabled && configured && breaker.state !== 'open';
  return {
    enabled,
    configured,
    available,
    source: snap.lastSource || (available ? 'jev' : 'statistics'),
    circuitBreaker: breaker.state,
    cacheEnabled: true,
    cacheTtlSeconds: Math.round(config.JEV_CACHE_TTL_MS / 1000),
    lastSuccess: snap.lastSuccessAt,
    lastFailure: snap.lastFailureReason,
    lastLatencyMs: snap.lastLatencyMs,
    model: config.JEV_MODEL,
  };
}


// Le domande Jev e la chiamata a TypeSafe vivono nel modulo CONDIVISO
// src/services/jev/jevServerCore.js (usato anche dalle funzioni Vercel).
// Qui NON vengono duplicate.

async function handleJevAnalyze(req, res) {
  if (!checkJevRateLimit(req, res, analyzeLimiter)) return;
  if (!config.JEV_ENABLED) {
    await metrics.noteFallback({ reason: 'disabled' });
    metrics.log('Jev disabled -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'disabled' });
  }
  if (!config.JEV_API_KEY) {
    await metrics.noteFallback({ reason: 'missing_api_key' });
    metrics.log('JEV_API_KEY assente -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'missing_api_key' });
  }

  const data = await readJson(req);
  const validation = validateJevRequestBody(data, 'analyze');
  if (!validation.ok) return sendJson(res, validation.status, { ok: false, reason: validation.reason });
  const { payload, meta } = data;

  const key = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
  const cached = jevCache.get(key);
  if (cached) {
    await metrics.noteCacheHit();
    metrics.log('Cache hit');
    return sendJson(res, 200, { ok: true, ...cached });
  }
  // Cache miss: questa e' una VERA richiesta Jev -> conteggio una sola volta.
  await metrics.noteRequest();
  await metrics.noteCacheMiss();

  if (!jevBreaker.canAttempt()) {
    await metrics.noteFallback({ reason: 'circuit_open' });
    metrics.log('Circuit breaker aperto -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'circuit_open' });
  }

  const started = Date.now();
  try {
    const body = await callJev({ payload, questions: buildJevQuestions(), apiKey: config.JEV_API_KEY, baseUrl: config.JEV_BASE_URL, model: config.JEV_MODEL, timeoutMs: config.JEV_TIMEOUT_MS });
    parseJevResponse(body); // valida prima di cachare
    const latencyMs = Date.now() - started;
    jevBreaker.onSuccess();
    jevCache.set(key, body);
    await metrics.noteSuccess({ latencyMs, usage: body?.usage });
    metrics.log(`Jev success ${latencyMs} ms`);
    return sendJson(res, 200, { ok: true, ...body });
  } catch (err) {
    const latencyMs = Date.now() - started;
    jevBreaker.onFailure();
    const reason = err?.code || 'upstream_error';
    await metrics.noteFailure({ reason, latencyMs });
    metrics.log(`Jev ${reason} -> fallback statistics`);
    const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
    return sendJson(res, status, { ok: false, reason: 'upstream_error' });
  }
}

// --- Micro-calibrazione Jev (ultimo livello del motore avanzato) ---
async function handleJevCalibrate(req, res) {
  if (!checkJevRateLimit(req, res, calibrateLimiter)) return;
  if (!config.JEV_ENABLED) {
    await metrics.noteCalibrationFailure({ reason: 'disabled' });
    return sendJson(res, 503, { ok: false, reason: 'disabled' });
  }
  if (!config.JEV_API_KEY) {
    await metrics.noteCalibrationFailure({ reason: 'missing_api_key' });
    return sendJson(res, 503, { ok: false, reason: 'missing_api_key' });
  }

  const data = await readJson(req);
  const validation = validateJevRequestBody(data, 'calibrate');
  if (!validation.ok) return sendJson(res, validation.status, { ok: false, reason: validation.reason });
  const { payload, meta } = data;

  const key = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
  const cached = jevCache.get(key);
  if (cached) {
    await metrics.noteCacheHit();
    metrics.log('Calibration cache hit');
    return sendJson(res, 200, { ok: true, ...cached });
  }
  // Cache miss: vera richiesta Jev di calibrazione -> aggiorna telemetria generale.
  await metrics.noteCalibrationRequest();
  await metrics.noteCacheMiss();

  if (!jevBreaker.canAttempt()) {
    await metrics.noteCalibrationFailure({ reason: 'circuit_open' });
    return sendJson(res, 503, { ok: false, reason: 'circuit_open' });
  }

  const started = Date.now();
  try {
    const body = await callJev({ payload, questions: buildJevCalibrationQuestions(), apiKey: config.JEV_API_KEY, baseUrl: config.JEV_BASE_URL, model: config.JEV_MODEL, timeoutMs: config.JEV_TIMEOUT_MS });
    parseJevCalibration(body); // valida prima di cachare
    const latencyMs = Date.now() - started;
    jevBreaker.onSuccess();
    jevCache.set(key, body);
    await metrics.noteCalibrationSuccess({ latencyMs, usage: body?.usage });
    metrics.log(`Jev calibration success ${latencyMs} ms`);
    return sendJson(res, 200, { ok: true, ...body });
  } catch (err) {
    const latencyMs = Date.now() - started;
    jevBreaker.onFailure();
    const reason = err?.code || 'upstream_error';
    await metrics.noteCalibrationFailure({ reason, latencyMs });
    metrics.log(`Jev calibration ${reason} -> solo motore locale`);
    const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
    return sendJson(res, status, { ok: false, reason: 'upstream_error' });
  }
}

// --- Developer Mode (fail-closed: senza hash e' chiusa) ---
// Gli endpoint restano locali per default (HOST=127.0.0.1) E richiedono
// login con DEVELOPER_PASSWORD_HASH impostato.

function developerSystemPayload() {
  const breaker = jevBreaker.snapshot();
  const available = config.JEV_ENABLED && Boolean(config.JEV_API_KEY) && breaker.state !== 'open';
  return {
    frontend: 'online',
    pushServer: 'online',
    jev: config.JEV_ENABLED ? (available ? 'online' : 'offline') : 'disabled',
    statistics: 'ready',
    cache: 'ready',
    pushBackend: pushEnabled ? 'ready' : 'unconfigured',
    uptimeSeconds: Math.round((Date.now() - serverStartedAt) / 1000),
    host: config.HOST,
    port: config.PORT,
    node: process.version,
    platform: process.platform,
    breaker,
  };
}

async function handleDeveloperTestJev(res) {
  await metrics.noteTestJev();
  if (!config.JEV_ENABLED || !config.JEV_API_KEY) {
    const reason = !config.JEV_ENABLED ? 'disabled' : 'missing_api_key';
    metrics.log(`Test Jev: ${reason}`);
    return sendJson(res, 200, { ok: false, source: 'statistics', reason, latencyMs: null });
  }
  const started = Date.now();
  try {
    const body = await callJev({ payload: { test: true, note: 'minimal developer test' }, questions: buildJevQuestions(), apiKey: config.JEV_API_KEY, baseUrl: config.JEV_BASE_URL, model: config.JEV_MODEL, timeoutMs: config.JEV_TIMEOUT_MS });
    parseJevResponse(body);
    const latencyMs = Date.now() - started;
    await metrics.noteSuccess({ latencyMs, usage: body?.usage });
    metrics.log(`Test Jev: success ${latencyMs} ms`);
    return sendJson(res, 200, {
      ok: true,
      source: 'jev',
      latencyMs,
      model: body?.model || config.JEV_MODEL,
      usage: body?.usage || null,
    });
  } catch (err) {
    const latencyMs = Date.now() - started;
    const reason = err?.code || 'upstream_error';
    await metrics.noteFailure({ reason, latencyMs });
    metrics.log(`Test Jev: ${reason} -> fallback statistics`);
    return sendJson(res, 200, { ok: false, source: 'statistics', reason, latencyMs });
  }
}

async function handleDeveloperTestFallback(res) {
  await metrics.noteTestFallback();
  // Errore Jev simulato -> si usa il motore statistico reale. Nessuna
  // configurazione viene modificata: al termine si torna alla modalita' normale.
  const decision = deriveStatisticalDecision(sampleWeatherData());
  metrics.log('Test fallback: errore Jev simulato -> statistics');
  return sendJson(res, 200, {
    ok: true,
    simulated: true,
    reason: 'simulated_error',
    source: decision.source,
    decision,
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status);
  res.end(JSON.stringify(obj));
}

// --- Storage iscrizioni (JSON su disco) ---
const STORE_PATH = path.join(__dirname, 'subscriptions.json');
function loadStore() {
  try {
    const data = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
    if (Array.isArray(data.subs)) return data;
  } catch {
    // primo avvio
  }
  return { subs: [] };
}
function saveStore(store) {
  // Scrittura atomica: tmp + rename, mai un subscriptions.json troncato
  // se il processo muore a meta' scrittura. Le mutazioni sono serializzate
  // da subscriptionStore.mutate() (coda + rilettura fresca).
  const tmp = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, STORE_PATH);
}

const MAX_SUBSCRIPTIONS = Number.isFinite(config.PUSH_MAX_SUBSCRIPTIONS) && config.PUSH_MAX_SUBSCRIPTIONS > 0
  ? Math.floor(config.PUSH_MAX_SUBSCRIPTIONS)
  : DEFAULT_MAX_SUBSCRIPTIONS;
const SUBSCRIPTION_MAX_AGE_MS = Number.isFinite(config.PUSH_SUBSCRIPTION_MAX_AGE_DAYS)
  ? Math.max(0, config.PUSH_SUBSCRIPTION_MAX_AGE_DAYS) * 86400000
  : DEFAULT_SUBSCRIPTION_MAX_AGE_MS;
const MAX_SEND_FAILURES = Number.isFinite(config.PUSH_MAX_SEND_FAILURES) && config.PUSH_MAX_SEND_FAILURES > 0
  ? Math.floor(config.PUSH_MAX_SEND_FAILURES)
  : DEFAULT_MAX_SEND_FAILURES;
const pruneOptions = () => ({ maxAgeMs: SUBSCRIPTION_MAX_AGE_MS, maxFailures: MAX_SEND_FAILURES });
// Tutte le mutazioni dello store passano dalla coda serializzata con
// rilettura fresca: il poll (lungo, con rete) non puo' piu' sovrascrivere
// subscribe/unsubscribe arrivati nel frattempo. Vedi subscriptionStore.mjs.
const subscriptionStore = createSubscriptionStore({ load: loadStore, save: saveStore });
// Rate limit iscrizioni per IP: l'endpoint e' senza autenticazione per
// design (il client si registra con la propria subscription push, che e'
// gia' un segreto per-dispositivo), ma va protetto da flood/riempimento.
const subscribeBuckets = new Map();
function subscribeRateLimited(req) {
  const ip = localClientIp(req, { trustProxy: config.TRUST_PROXY });
  const now = Date.now();
  let bucket = subscribeBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    if (subscribeBuckets.size > 10000) subscribeBuckets.clear();
    bucket = { count: 0, resetAt: now + 60 * 1000 };
    subscribeBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count > 30;
}
function isValidSubscriptionKeys(sub) {
  const keys = sub?.keys;
  return Boolean(
    keys &&
    typeof keys.p256dh === 'string' && keys.p256dh.length >= 20 && keys.p256dh.length <= 200 &&
    typeof keys.auth === 'string' && keys.auth.length >= 8 && keys.auth.length <= 100
  );
}

// --- Derivazione allerte gravi (stesse soglie dell'app, solo alta/estrema) ---
const STORM = [95, 96, 99];
const SNOW = [71, 73, 75, 77, 85, 86];

function deriveSevereAlerts(forecast) {
  const alerts = [];
  const hourly = forecast.hourly || {};
  const daily = forecast.daily || {};
  const current = forecast.current || {};
  const times = hourly.time || [];
  const codes = hourly.weather_code || [];
  const precs = hourly.precipitation || [];

  const stormIdx = codes.findIndex((c, i) => i < 12 && STORM.includes(c));
  if (stormIdx >= 0) {
    const violent = codes[stormIdx] === 96 || codes[stormIdx] === 99;
    alerts.push({
      id: `storm_${String(times[stormIdx]).slice(0, 10)}`,
      title: violent ? 'Temporale violento con grandine' : 'Temporale in arrivo',
      body: 'Tuoni e fulmini sulla tua posizione. Evita spostamenti non necessari.',
    });
  }

  const maxPrec = Math.max(0, ...precs.slice(0, 24).map((v) => Number(v) || 0));
  const maxSum = Math.max(0, ...((daily.precipitation_sum || []).slice(0, 2).map((v) => Number(v) || 0)));
  if (maxPrec >= 4 || maxSum >= 15) {
    alerts.push({
      id: `rain_${new Date().toISOString().slice(0, 10)}`,
      title: maxPrec >= 10 || maxSum >= 30 ? 'Pioggia intensa' : 'Pioggia in arrivo',
      body: `Accumuli fino a ${Math.round(Math.max(maxPrec, maxSum))} mm sulla tua posizione. Guida con prudenza.`,
    });
  }

  const gusts = Number(current.wind_gusts_10m) || 0;
  const maxWind = Math.max(0, ...((daily.wind_speed_10m_max || []).slice(0, 2).map((v) => Number(v) || 0)));
  const kmh = Math.round(Math.max(gusts, maxWind));
  if (kmh >= 50) {
    alerts.push({
      id: `wind_${new Date().toISOString().slice(0, 10)}`,
      title: kmh >= 70 ? 'Raffiche pericolose' : 'Vento forte',
      body: `Raffiche fino a ${kmh} km/h sulla tua posizione.`,
    });
  }

  const maxT = Math.max(-99, ...((daily.temperature_2m_max || []).slice(0, 3).map((v) => Number(v) || -99)));
  if (maxT >= 35) {
    alerts.push({
      id: `heat_${new Date().toISOString().slice(0, 10)}`,
      title: maxT >= 38 ? 'Caldo estremo' : 'Ondata di calore',
      body: `Fino a ${Math.round(maxT)}°C. Bevi molto ed evita il sole nelle ore centrali.`,
    });
  }

  const minT = Math.min(99, ...((daily.temperature_2m_min || []).slice(0, 3).map((v) => Number(v) || 99)));
  if (minT <= -5) {
    alerts.push({
      id: `frost_${new Date().toISOString().slice(0, 10)}`,
      title: 'Gelo intenso',
      body: `Minime fino a ${Math.round(minT)}°C. Possibile ghiaccio su strade e marciapiedi.`,
    });
  }

  const snowIdx = codes.findIndex((c, i) => i < 24 && SNOW.includes(c));
  if (snowIdx >= 0) {
    const blizzard = codes[snowIdx] === 75 || codes[snowIdx] === 86;
    alerts.push({
      id: `snow_${String(times[snowIdx]).slice(0, 10)}`,
      title: blizzard ? 'Bufera di neve' : 'Nevicate in arrivo',
      body: 'Neve sulla tua posizione. Monta le gomme invernali.',
    });
  }

  return alerts;
}

async function checkZone(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m` +
    `&hourly=weather_code,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=3`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return deriveSevereAlerts(await res.json());
}

let pollInFlight = false;

async function pollOnce() {
  // Niente poll sovrapposti (intervallo piu' corto del tempo di rete):
  // due poll concorrenti duplicherebbero gli invii.
  if (pollInFlight) {
    console.log('[push-server] Controllo gia\' in corso, salto.');
    return;
  }
  pollInFlight = true;
  try {
    await pollOnceInner();
  } finally {
    pollInFlight = false;
  }
}

async function pollOnceInner() {
  // Snapshot per il lavoro di rete; lo store vero viene riletto alla fine e
  // riceve solo il delta per endpoint (applyPollResults): subscribe e
  // unsubscribe arrivati durante il poll non vengono persi/resuscitati.
  const store = subscriptionStore.loadSnapshot();
  if (store.subs.length === 0) {
    console.log('[push-server] Nessun iscritto, salto il controllo.');
    return;
  }
  // Raggruppa per zona (0.1° ≈ 11 km): una sola chiamata meteo per zona
  const zones = new Map();
  for (const s of store.subs) {
    const key = `${Number(s.latitude).toFixed(1)}_${Number(s.longitude).toFixed(1)}`;
    if (!zones.has(key)) zones.set(key, { lat: s.latitude, lon: s.longitude, subs: [] });
    zones.get(key).subs.push(s);
  }
  console.log(`[push-server] Controllo ${zones.size} zone per ${store.subs.length} iscritti...`);

  const results = [];
  for (const [key, zone] of zones) {
    let alerts = [];
    try {
      alerts = await checkZone(zone.lat, zone.lon);
    } catch (err) {
      console.warn(`[push-server] Zona ${key}:`, err.message);
      continue; // nessun delta per questa zona: lastAlertIds intatti
    }
    for (const sub of zone.subs) {
      const known = new Set(sub.lastAlertIds || []);
      const fresh = alerts.filter((a) => !known.has(a.id));
      const sentAlertIds = [];
      let dead = false;
      let failed = false;
      for (const alert of fresh) {
        try {
          await webpush.sendNotification(sub.subscription, JSON.stringify({
            title: `⚠️ ${alert.title}`,
            body: alert.body,
            tag: `${key}_${alert.id}`,
            url: './',
          }));
          sentAlertIds.push(alert.id);
          console.log(`[push-server] Inviata "${alert.title}" a ${sub.label || sub.endpoint.slice(0, 40)}`);
        } catch (err) {
          console.warn('[push-server] Invio fallito:', err?.statusCode || err?.message);
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            dead = true; // sottoscrizione scaduta: verra' potata dal delta
            break;
          }
          // Fallimento transitorio: l'ID NON entra in lastAlertIds, cosi'
          // al prossimo poll l'allerta viene ritentata invece che persa.
          failed = true;
        }
      }
      results.push({
        endpoint: sub.endpoint,
        activeAlertIds: alerts.map((a) => a.id),
        sentAlertIds,
        dead,
        failed,
      });
    }
  }

  const { removed, pruned } = await subscriptionStore.mutate((fresh) =>
    applyPollResults(fresh, results, pruneOptions()));
  if (removed > 0) console.log(`[push-server] Rimossi ${removed} iscritti scaduti (404/410).`);
  if (pruned > 0) console.log(`[push-server] Potati ${pruned} iscritti vecchi/falliti.`);
}

// --- HTTP API minima (niente dipendenze) ---
function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let settled = false;
    req.on('data', (c) => {
      if (settled) return;
      body += c;
      if (body.length > 32 * 1024) {
        // Oltre il limite si smette di accumulare e si chiude la richiesta:
        // prima il body continuava a crescere in memoria senza tetto.
        settled = true;
        const err = new Error('Payload troppo grande'); err.code = 'payload_too_large'; reject(err);
        req.destroy();
      }
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON non valido'));
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  // CORS ristretto a origini locali/LAN (vedi originGuard.mjs): con '*'
  // qualsiasi sito pubblico poteva chiamare questo server locale e leggere
  // le risposte (Developer Mode, test Jev a pagamento, iscrizioni push).
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Origine non consentita' }));
    return;
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Push-Registration-Token');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/api/status') {
      res.writeHead(200);
      res.end(JSON.stringify({
        ok: true,
        push: pushEnabled,
        jev: publicJevStatusPayload(),
      }));
      return;
    }

    if (req.method === 'GET' && req.url === '/api/vapid-public-key') {
      // La chiave pubblica VAPID e' pubblica per definizione: il client la
      // chiede qui invece di averla hardcoded, cosi' una coppia generata in
      // self-hosting (npm run gen-vapid) funziona senza ricompilare il
      // frontend, e una rotazione chiave viene rilevata dal client.
      if (!pushEnabled) {
        sendJson(res, 503, { ok: false, reason: 'push_not_configured' });
        return;
      }
      sendJson(res, 200, { ok: true, publicKey: config.VAPID_PUBLIC_KEY });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/jev/analyze') {
      await handleJevAnalyze(req, res);
      return;
    }

    if (req.method === 'GET' && req.url === '/api/jev/status') {
      sendJson(res, 200, { ok: true, ...publicJevStatusPayload() });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/jev/calibrate') {
      await handleJevCalibrate(req, res);
      return;
    }

    // --- Developer Mode: fail-closed, login obbligatorio ---
    if (req.method === 'POST' && req.url === '/api/developer/login') {
      await handleDeveloperLogin(req, res);
      return;
    }
    if (req.method === 'POST' && req.url === '/api/developer/logout') {
      handleDeveloperLogout(req, res);
      return;
    }
    if (req.method === 'GET' && req.url === '/api/developer/stats') {
      if (!requireDeveloper(req, res)) return;
      sendJson(res, 200, {
        ok: true,
        jev: await jevStatusPayload(),
        metrics: await metrics.snapshot(),
        developerProtection: developerProtectionEnabled(),
      });
      return;
    }
    if (req.method === 'GET' && req.url === '/api/developer/jev') {
      if (!requireDeveloper(req, res)) return;
      sendJson(res, 200, { ok: true, ...(await jevStatusPayload()), metrics: await metrics.snapshot() });
      return;
    }
    if (req.method === 'GET' && req.url === '/api/developer/system') {
      if (!requireDeveloper(req, res)) return;
      sendJson(res, 200, { ok: true, ...developerSystemPayload() });
      return;
    }
    if (req.method === 'GET' && req.url === '/api/developer/logs') {
      if (!requireDeveloper(req, res)) return;
      sendJson(res, 200, { ok: true, events: metrics.getEvents() });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/developer/metrics/reset') {
      // Reset della telemetria condivisa: stessa protezione dell'area Developer.
      if (!requireDeveloper(req, res)) return;
      const ok = await metrics.reset();
      metrics.log(ok ? 'Metriche resettate' : 'Reset metriche fallito (storage)');
      sendJson(res, 200, { ok, metrics: await metrics.snapshot() });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/developer/test/jev') {
      if (!requireDeveloper(req, res)) return;
      await handleDeveloperTestJev(res);
      return;
    }
    if (req.method === 'POST' && req.url === '/api/developer/test/fallback') {
      if (!requireDeveloper(req, res)) return;
      await handleDeveloperTestFallback(res);
      return;
    }

    if (req.method === 'POST' && req.url === '/api/subscribe') {
      if (subscribeRateLimited(req)) {
        res.writeHead(429, { 'Retry-After': '60' });
        res.end(JSON.stringify({ ok: false, error: 'Troppe richieste' }));
        return;
      }
      if (!isValidRegistrationToken(req.headers['x-push-registration-token'], config.PUSH_REGISTRATION_TOKEN)) {
        res.writeHead(401);
        res.end(JSON.stringify({ ok: false, error: 'Token di registrazione richiesto' }));
        return;
      }
      const data = await readJson(req);
      if (!isValidPushEndpoint(data.subscription?.endpoint) || !isValidSubscriptionKeys(data.subscription) || !isValidLatLon(data.latitude, data.longitude)) {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'endpoint push di un servizio noto (FCM/Apple/Mozilla/WNS) + latitude/longitude nei range richiesti' }));
        return;
      }
      const entry = {
        endpoint: data.subscription.endpoint,
        subscription: data.subscription,
        latitude: data.latitude,
        longitude: data.longitude,
        label: String(data.label || '').slice(0, 120),
        updatedAt: new Date().toISOString(),
      };
      // Mutazione serializzata su store fresco: niente race col poll.
      const result = await subscriptionStore.mutate((fresh) =>
        upsertSubscription(fresh, entry, { maxSubscriptions: MAX_SUBSCRIPTIONS, ...pruneOptions() }));
      if (!result.ok) {
        res.writeHead(507);
        res.end(JSON.stringify({ ok: false, error: 'Limite iscrizioni raggiunto' }));
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/unsubscribe') {
      if (subscribeRateLimited(req)) {
        res.writeHead(429, { 'Retry-After': '60' });
        res.end(JSON.stringify({ ok: false, error: 'Troppe richieste' }));
        return;
      }
      if (!isValidRegistrationToken(req.headers['x-push-registration-token'], config.PUSH_REGISTRATION_TOKEN)) {
        res.writeHead(401);
        res.end(JSON.stringify({ ok: false, error: 'Token di registrazione richiesto' }));
        return;
      }
      const data = await readJson(req);
      await subscriptionStore.mutate((fresh) => removeSubscription(fresh, data.endpoint));
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  } catch (err) {
    if (err?.code === 'payload_too_large') {
      res.writeHead(413);
      res.end(JSON.stringify({ ok: false, reason: 'payload_too_large' }));
      return;
    }
    console.error('[push-server] request error', err?.message || err);
    res.writeHead(400);
    res.end(JSON.stringify({ ok: false, error: 'Richiesta non valida.' }));
  }
});

server.listen(config.PORT, config.HOST, () => {
  console.log(`[push-server] In ascolto su http://${config.HOST}:${config.PORT}.`);
  if (config.JEV_ENABLED && config.JEV_API_KEY) {
    console.log(`[push-server] Jev attivo (${config.JEV_MODEL}).`);
  } else if (!config.JEV_ENABLED) {
    console.log('[push-server] Jev disattivato (JEV_ENABLED=false): solo statistiche.');
  } else {
    console.log('[push-server] JEV_API_KEY assente: Jev non disponibile, solo statistiche.');
  }
  console.log(developerProtectionEnabled()
    ? '[push-server] Developer Mode protetta da password.'
    : '[push-server] Developer Mode CHIUSA: imposta DEVELOPER_PASSWORD_HASH per abilitarla.');
  if (config.TRUST_PROXY) console.log('[push-server] TRUST_PROXY attivo: IP client da X-Real-IP/X-Forwarded-For (solo dietro reverse proxy proprio).');
  if (config.PUSH_REGISTRATION_TOKEN) console.log('[push-server] Token di registrazione push richiesto per subscribe/unsubscribe.');
  if (!pushEnabled) return;
  console.log(`[push-server] Controllo push ogni ${config.POLL_MINUTES} min.`);
  pollOnce().catch((e) => console.warn('[push-server] Primo controllo:', e.message));
  setInterval(() => pollOnce().catch((e) => console.warn('[push-server] Controllo:', e.message)), config.POLL_MINUTES * 60 * 1000);
});
