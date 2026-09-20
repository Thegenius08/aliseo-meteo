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
import { JEV_CALIBRATION_LEVELS, parseJevCalibration } from '../src/services/jev/jevCalibrationSchema.js';
import {
  JEV_CONFIDENCE_LEVELS,
  JEV_MODEL,
  JEV_SERVER_TIMEOUT_MS,
  JEV_DEFAULT_CACHE_TTL_MS,
  JEV_DEFAULT_FAILURE_THRESHOLD,
  JEV_DEFAULT_COOLDOWN_MS,
} from '../src/types/jev.js';
import { createDevMetrics } from '../src/services/developer/devMetrics.js';
<<<<<<< HEAD
import { createDeveloperAuth, verifyPassword } from '../src/services/developer/developerAuth.js';
import bcryptModule from 'bcryptjs';
=======
>>>>>>> e6df258 (Aggiornamento progetto)
import { JEV_DEFAULT_PRICE_PER_MTOK } from '../src/services/developer/jevCost.js';
import { createDeveloperAuth, verifyPassword } from '../src/services/developer/developerAuth.js';
import { deriveStatisticalDecision } from '../src/services/jev/jevFallback.js';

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
    // --- Developer Mode: protezione OPZIONALE (solo locale) ---
    // Se DEVELOPER_PASSWORD_HASH e' impostato, gli endpoint /api/developer/*
    // richiedono login; se e' vuoto restano ad accesso libero (comportamento attuale).
    // Genera l'hash con: cd push-server && npm run dev-password
    DEVELOPER_PASSWORD_HASH: env.DEVELOPER_PASSWORD_HASH || process.env.DEVELOPER_PASSWORD_HASH || '',
    DEVELOPER_SESSION_TTL_MS: Number(env.DEVELOPER_SESSION_TTL_MS || process.env.DEVELOPER_SESSION_TTL_MS || 30 * 60 * 1000),
    DEVELOPER_MAX_ATTEMPTS: Number(env.DEVELOPER_MAX_ATTEMPTS || process.env.DEVELOPER_MAX_ATTEMPTS || 5),
    DEVELOPER_LOCKOUT_MS: Number(env.DEVELOPER_LOCKOUT_MS || process.env.DEVELOPER_LOCKOUT_MS || 5 * 60 * 1000),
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

// --- Metriche/eventi Developer (solo in memoria) ---
const metrics = createDevMetrics({ pricePerMTok: config.JEV_PRICE_PER_MTOK });
<<<<<<< HEAD
const bcrypt = bcryptModule.default || bcryptModule;
=======
const serverStartedAt = Date.now();

// Autenticazione Developer (verifica SOLO lato backend; nessuna password nel frontend).
>>>>>>> e6df258 (Aggiornamento progetto)
const developerAuth = createDeveloperAuth({
  passwordHash: config.DEVELOPER_PASSWORD_HASH,
  sessionTtlMs: config.DEVELOPER_SESSION_TTL_MS,
  maxAttempts: config.DEVELOPER_MAX_ATTEMPTS,
  lockoutMs: config.DEVELOPER_LOCKOUT_MS,
  verify: (password, hash) => verifyPassword(password, hash, {
<<<<<<< HEAD
    bcryptCompare: (value, digest) => bcrypt.compare(value, digest),
=======
    loadBcrypt: () => import('bcryptjs'),
    loadArgon2: () => import('argon2'),
>>>>>>> e6df258 (Aggiornamento progetto)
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

/** Consente l'accesso se la protezione e' spenta o la sessione e' valida. */
function requireDeveloper(req, res) {
  if (!developerProtectionEnabled()) return true;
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
    return sendJson(res, 200, { ok: true, open: true });
  }
  const result = await developerAuth.login(data?.password);
  if (result.ok) {
    metrics.log('Developer login ok');
    return sendJson(res, 200, { ok: true, token: result.token, expiresInSeconds: result.expiresInSeconds });
  }
  if (result.reason === 'not_configured') {
    return sendJson(res, 200, { ok: true, open: true });
  }
  if (result.reason === 'locked') {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.retryAfterMs || 0) / 1000))));
    return sendJson(res, 429, { ok: false, error: 'Autenticazione fallita.' });
  }
  metrics.log('Developer login fallito');
  return sendJson(res, 401, { ok: false, error: 'Autenticazione fallita.' });
}

function handleDeveloperLogout(req, res) {
  if (!developerProtectionEnabled()) return sendJson(res, 200, { ok: true });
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

function jevStatusPayload() {
  const breaker = jevBreaker.snapshot();
  const snap = metrics.snapshot();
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


// Le domande sono ATOMICHE e raggruppate in UNA sola richiesta: la confidence,
// l'accordo, il rischio, l'anomalia e la decisione di notifica arrivano insieme.
function buildJevQuestions() {
  return {
    forecast_confidence: {
      type: 'score',
      instructions:
        'Given the state, how much can this forecast be trusted overall, considering model agreement, spread and data coherence?',
      criteria: JEV_CONFIDENCE_LEVELS,
    },
    model_agreement: {
      type: 'choice',
      instructions: 'How much do the weather models agree with each other on this forecast?',
      criteria: {
        very_low: 'Models strongly disagree; no reliable signal.',
        low: 'Models disagree on important details.',
        medium: 'Models partially agree; some uncertainty remains.',
        high: 'Models largely agree with only minor differences.',
        very_high: 'Models are tightly aligned and consistent.',
      },
    },
    severe_weather_risk: {
      type: 'choice',
      instructions: 'How severe is the weather risk in the forecast horizon?',
      criteria: {
        none: 'No hazardous weather expected.',
        low: 'Minor inconvenience possible, no real danger.',
        moderate: 'Weather that requires attention and caution.',
        high: 'Potentially dangerous weather; plan around it.',
        extreme: 'Life-threatening or destructive weather is expected.',
      },
    },
    anomaly: {
      type: 'noul',
      instructions:
        'Is there at least one anomalous signal, such as an outlier model, inconsistent spread, or data that does not fit the overall picture?',
      criteria: {
        true: 'An anomalous or inconsistent signal is present.',
        false: 'The data is coherent with no anomalous signal.',
      },
    },
    notify_user: {
      type: 'noul',
      instructions:
        'Should the user be actively notified right now about this weather, based on the severity and priority of the situation?',
      criteria: {
        true: 'The situation warrants an active notification.',
        false: 'No notification is warranted at this time.',
      },
    },
    notification_priority: {
      type: 'choice',
      instructions: 'What notification priority does this situation have?',
      criteria: {
        none: 'No notification needed.',
        low: 'Informational, could be shown passively.',
        medium: 'Worth notifying, not urgent.',
        high: 'Important, should be notified promptly.',
        critical: 'Urgent, must be notified immediately.',
      },
    },
  };
}

// Micro-calibrazione: rubriche NUMERICHE. Gli score vengono convertiti in
// correzioni dal modulo condiviso jevCalibrationSchema.js (unica fonte di verita').
function buildJevCalibrationQuestions() {
  const labels = {
    temperatureCorrection: (v) => `Temperature adjustment ${v > 0 ? '+' : ''}${v} C`,
    precipitationCorrection: (v) => `Precipitation adjustment ${v > 0 ? '+' : ''}${v} mm`,
    windCorrection: (v) => `Wind adjustment ${v > 0 ? '+' : ''}${v} km/h`,
    confidenceAdjustment: (v) => `Confidence adjustment ${v > 0 ? '+' : ''}${v}`,
  };
  const instructions = {
    temperatureCorrection: 'How many degrees should the ensemble temperature be adjusted, given model agreement, spread and observation bias?',
    precipitationCorrection: 'How many millimetres should the ensemble precipitation be adjusted over the period?',
    windCorrection: 'How many km/h should the ensemble wind be adjusted?',
    confidenceAdjustment: 'How much should the forecast confidence be adjusted?',
  };
  const questions = {};
  for (const [key, spec] of Object.entries(JEV_CALIBRATION_LEVELS)) {
    questions[key] = {
      type: 'score',
      instructions: instructions[key],
      criteria: spec.values.map((v) => labels[key](v)),
    };
  }
  return questions;
}

/** Chiamata HTTP ufficiale TypeSafe: POST /v1/systemone + Bearer key. */
async function callJev(payload, questions) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.JEV_TIMEOUT_MS);
  try {
    const res = await fetch(config.JEV_BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.JEV_API_KEY}`,
      },
      body: JSON.stringify({
        model: config.JEV_MODEL,
        state: payload,
        questions: questions || buildJevQuestions(),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = new Error(`Jev HTTP ${res.status}`);
      err.code = res.status === 429 ? 'rate_limit' : res.status >= 500 ? 'server_error' : 'http_error';
      throw err;
    }

    const body = await res.json();
    return body;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const e = new Error('Jev timeout');
      e.code = 'timeout';
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function handleJevAnalyze(req, res) {
  metrics.noteRequest();

  if (!config.JEV_ENABLED) {
    metrics.noteFallback({ reason: 'disabled' });
    metrics.log('Jev disabled -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'disabled' });
  }
  if (!config.JEV_API_KEY) {
    metrics.noteFallback({ reason: 'missing_api_key' });
    metrics.log('JEV_API_KEY assente -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'missing_api_key' });
  }

  const data = await readJson(req);
  const { payload, meta } = data || {};
  if (!payload || typeof payload !== 'object' || !meta || typeof meta !== 'object') {
    return sendJson(res, 400, { ok: false, reason: 'invalid_request' });
  }

  const key = buildJevCacheKey(meta);
  const cached = jevCache.get(key);
  if (cached) {
    metrics.noteCacheHit();
    metrics.log('Cache hit');
    return sendJson(res, 200, { ok: true, ...cached });
  }
  metrics.noteCacheMiss();

  if (!jevBreaker.canAttempt()) {
    metrics.noteFallback({ reason: 'circuit_open' });
    metrics.log('Circuit breaker aperto -> fallback statistics');
    return sendJson(res, 503, { ok: false, reason: 'circuit_open' });
  }

  const started = Date.now();
  try {
    const body = await callJev(payload, buildJevQuestions());
    parseJevResponse(body); // valida prima di cachare
    const latencyMs = Date.now() - started;
    jevBreaker.onSuccess();
    jevCache.set(key, body);
    metrics.noteSuccess({ latencyMs, usage: body?.usage });
    metrics.log(`Jev success ${latencyMs} ms`);
    return sendJson(res, 200, { ok: true, ...body });
  } catch (err) {
    const latencyMs = Date.now() - started;
    jevBreaker.onFailure();
    const reason = err?.code || 'upstream_error';
    metrics.noteFailure({ reason, latencyMs });
    metrics.log(`Jev ${reason} -> fallback statistics`);
    const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
    return sendJson(res, status, { ok: false, reason });
  }
}

// --- Micro-calibrazione Jev (ultimo livello del motore avanzato) ---
async function handleJevCalibrate(req, res) {
  metrics.noteCalibrationRequest();

  if (!config.JEV_ENABLED) {
    metrics.noteCalibrationFailure({ reason: 'disabled' });
    return sendJson(res, 503, { ok: false, reason: 'disabled' });
  }
  if (!config.JEV_API_KEY) {
    metrics.noteCalibrationFailure({ reason: 'missing_api_key' });
    return sendJson(res, 503, { ok: false, reason: 'missing_api_key' });
  }

  const data = await readJson(req);
  const { payload, meta } = data || {};
  if (!payload || typeof payload !== 'object' || !meta || typeof meta !== 'object') {
    return sendJson(res, 400, { ok: false, reason: 'invalid_request' });
  }

  const key = buildJevCacheKey(meta);
  const cached = jevCache.get(key);
  if (cached) {
    metrics.noteCacheHit();
    metrics.log('Calibration cache hit');
    return sendJson(res, 200, { ok: true, ...cached });
  }

  if (!jevBreaker.canAttempt()) {
    metrics.noteCalibrationFailure({ reason: 'circuit_open' });
    return sendJson(res, 503, { ok: false, reason: 'circuit_open' });
  }

  const started = Date.now();
  try {
    const body = await callJev(payload, buildJevCalibrationQuestions());
    parseJevCalibration(body); // valida prima di cachare
    const latencyMs = Date.now() - started;
    jevBreaker.onSuccess();
    jevCache.set(key, body);
    metrics.noteCalibrationSuccess({ latencyMs, usage: body?.usage });
    metrics.log(`Jev calibration success ${latencyMs} ms`);
    return sendJson(res, 200, { ok: true, ...body });
  } catch (err) {
    const latencyMs = Date.now() - started;
    jevBreaker.onFailure();
    const reason = err?.code || 'upstream_error';
    metrics.noteCalibrationFailure({ reason, latencyMs });
    metrics.log(`Jev calibration ${reason} -> solo motore locale`);
    const status = reason === 'timeout' ? 504 : reason === 'rate_limit' ? 429 : 502;
    return sendJson(res, status, { ok: false, reason });
  }
}

// --- Developer Mode (solo locale, accesso libero) ---
// La dashboard e' aperta: nessuna password. Gli endpoint restano comunque
// locali per default (HOST=127.0.0.1), quindi non sono raggiungibili dalla rete.

function developerSystemPayload() {
  const breaker = jevBreaker.snapshot();
  const available = config.JEV_ENABLED && Boolean(config.JEV_API_KEY) && breaker.state !== 'open';
  return {
    frontend: 'online',
    pushServer: 'online',
    jev: config.JEV_ENABLED ? (available ? 'online' : 'offline') : 'disabled',
    statistics: 'ready',
    cache: 'ready',
    notifications: pushEnabled ? 'ready' : 'unconfigured',
    uptimeSeconds: Math.round((Date.now() - serverStartedAt) / 1000),
    host: config.HOST,
    port: config.PORT,
    node: process.version,
    platform: process.platform,
    breaker,
  };
}

async function handleDeveloperTestJev(res) {
  metrics.noteTestJev();
  if (!config.JEV_ENABLED || !config.JEV_API_KEY) {
    const reason = !config.JEV_ENABLED ? 'disabled' : 'missing_api_key';
    metrics.log(`Test Jev: ${reason}`);
    return sendJson(res, 200, { ok: false, source: 'statistics', reason, latencyMs: null });
  }
  const started = Date.now();
  try {
    const body = await callJev({ test: true, note: 'minimal developer test' }, buildJevQuestions());
    parseJevResponse(body);
    const latencyMs = Date.now() - started;
    metrics.noteSuccess({ latencyMs, usage: body?.usage });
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
    metrics.noteFailure({ reason, latencyMs });
    metrics.log(`Test Jev: ${reason} -> fallback statistics`);
    return sendJson(res, 200, { ok: false, source: 'statistics', reason, latencyMs });
  }
}

function handleDeveloperTestFallback(res) {
  metrics.noteTestFallback();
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
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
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

async function pollOnce() {
  const store = loadStore();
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

  for (const [key, zone] of zones) {
    let alerts = [];
    try {
      alerts = await checkZone(zone.lat, zone.lon);
    } catch (err) {
      console.warn(`[push-server] Zona ${key}:`, err.message);
      continue;
    }
    for (const sub of zone.subs) {
      const known = new Set(sub.lastAlertIds || []);
      const fresh = alerts.filter((a) => !known.has(a.id));
      for (const alert of fresh) {
        try {
          await webpush.sendNotification(sub.subscription, JSON.stringify({
            title: `⚠️ ${alert.title}`,
            body: alert.body,
            tag: `${key}_${alert.id}`,
            url: './',
          }));
          console.log(`[push-server] Inviata "${alert.title}" a ${sub.label || sub.endpoint.slice(0, 40)}`);
        } catch (err) {
          console.warn('[push-server] Invio fallito:', err?.statusCode || err?.message);
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            sub.dead = true; // sottoscrizione scaduta: verrà potata
          }
        }
      }
      sub.lastAlertIds = alerts.map((a) => a.id);
    }
  }

  const before = store.subs.length;
  store.subs = store.subs.filter((s) => !s.dead);
  if (store.subs.length !== before) console.log(`[push-server] Rimossi ${before - store.subs.length} iscritti scaduti.`);
  saveStore(store);
}

// --- HTTP API minima (niente dipendenze) ---
function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 64 * 1024) reject(new Error('Payload troppo grande'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON non valido'));
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/api/status') {
      const store = loadStore();
      res.writeHead(200);
      res.end(JSON.stringify({
        ok: true,
        subscriptions: store.subs.length,
        pollMinutes: config.POLL_MINUTES,
        push: pushEnabled,
        jev: {
          enabled: config.JEV_ENABLED,
          configured: Boolean(config.JEV_API_KEY),
          model: config.JEV_MODEL,
          breaker: jevBreaker.snapshot().state,
        },
      }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/jev/analyze') {
      await handleJevAnalyze(req, res);
      return;
    }

    if (req.method === 'GET' && req.url === '/api/jev/status') {
      sendJson(res, 200, { ok: true, ...jevStatusPayload() });
      return;
    }

    if (req.method === 'POST' && req.url === '/api/jev/calibrate') {
      await handleJevCalibrate(req, res);
      return;
    }

    // --- Developer Mode: dashboard locale (protezione opzionale via env) ---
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
        jev: jevStatusPayload(),
        metrics: metrics.snapshot(),
        developerProtection: developerProtectionEnabled(),
      });
      return;
    }
    if (req.method === 'GET' && req.url === '/api/developer/jev') {
      if (!requireDeveloper(req, res)) return;
      sendJson(res, 200, { ok: true, ...jevStatusPayload(), metrics: metrics.snapshot() });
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
    if (req.method === 'POST' && req.url === '/api/developer/test/jev') {
      if (!requireDeveloper(req, res)) return;
      await handleDeveloperTestJev(res);
      return;
    }
    if (req.method === 'POST' && req.url === '/api/developer/test/fallback') {
      if (!requireDeveloper(req, res)) return;
      handleDeveloperTestFallback(res);
      return;
    }

    if (req.method === 'POST' && req.url === '/api/subscribe') {
      const data = await readJson(req);
      if (!data.subscription?.endpoint || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'subscription endpoint + latitude/longitude richiesti' }));
        return;
      }
      const store = loadStore();
      const existing = store.subs.find((s) => s.endpoint === data.subscription.endpoint);
      const entry = {
        endpoint: data.subscription.endpoint,
        subscription: data.subscription,
        latitude: data.latitude,
        longitude: data.longitude,
        label: String(data.label || '').slice(0, 120),
        updatedAt: new Date().toISOString(),
        lastAlertIds: existing?.lastAlertIds || [],
      };
      if (existing) Object.assign(existing, entry);
      else store.subs.push(entry);
      saveStore(store);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/unsubscribe') {
      const data = await readJson(req);
      const store = loadStore();
      store.subs = store.subs.filter((s) => s.endpoint !== data.endpoint);
      saveStore(store);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  } catch (err) {
    res.writeHead(400);
    res.end(JSON.stringify({ ok: false, error: err.message }));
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
  console.log('[push-server] Developer Mode attivo (accesso libero, endpoint locali).');
  if (!pushEnabled) return;
  console.log(`[push-server] Controllo push ogni ${config.POLL_MINUTES} min.`);
  pollOnce().catch((e) => console.warn('[push-server] Primo controllo:', e.message));
  setInterval(() => pollOnce().catch((e) => console.warn('[push-server] Controllo:', e.message)), config.POLL_MINUTES * 60 * 1000);
});
