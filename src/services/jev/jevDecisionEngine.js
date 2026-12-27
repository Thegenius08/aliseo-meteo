// Orchestratore del motore decisionale Jev.
//
// Flusso:
//   WEATHER SOURCES -> NORMALIZZAZIONE (statisticalEngine) -> STATISTICAL ENGINE
//   -> COMPACT JEV INPUT -> JEV -> VALIDAZIONE -> JEV RESULT -> UI
//
// In caso di errore (timeout / HTTP / JSON / schema / rate limit / key mancante /
// breaker aperto / dati incompleti / Jev disabilitato) si torna SEMPRE al
// motore statistico, senza crash e senza duplicarne la logica.

import { buildJevPayload, isJevPayloadUsable } from './jevPayload.js';
import { parseJevResponse } from './jevSchema.js';
import { buildJevCacheKey, createJevCache } from './jevCache.js';
import { createJevCircuitBreaker } from './jevCircuitBreaker.js';
import { deriveStatisticalDecision } from './jevFallback.js';
import { getBackendBase } from '../pushClient.js';
import {
  JEV_SOURCES,
  JEV_MODEL,
  JEV_PAYLOAD_VERSION,
  JEV_DEFAULT_HORIZON_HOURS,
  JEV_DEFAULT_TIMEOUT_MS,
} from '../../types/jev.js';

export class JevError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'JevError';
    this.code = code;
  }
}

// Istanze condivise per la sessione browser (il server ha le proprie).
export const jevCache = createJevCache();
export const jevBreaker = createJevCircuitBreaker();

/** Logger di default: silenzioso in produzione, niente dati sensibili. */
export function createConsoleLogger(prefix = '[jev]') {
  return (event) => {
    try {
      // eslint-disable-next-line no-console
      console.debug(prefix, event);
    } catch {
      // niente console: ignora
    }
  };
}

const noopLogger = () => {};

function isDev() {
  try {
    return !!(import.meta && import.meta.env && import.meta.env.DEV);
  } catch {
    return false;
  }
}

const defaultLogger = isDev() ? createConsoleLogger() : noopLogger;

/**
 * Trasporto reale: chiama il backend esistente (push-server), che e' l'unico a
 * possedere JEV_API_KEY. Il browser non vede mai la chiave.
 */
export async function serverJevTransport(payload, meta, { signal } = {}) {
  const base = getBackendBase(); // '' = stessa origine (Vercel /api/*)
  let res;
  try {
    res = await fetch(`${base}/api/jev/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, meta }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw new JevError('timeout', 'Richiesta Jev annullata');
    throw new JevError('network_error', 'Server Jev non raggiungibile');
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw new JevError(body?.reason || 'http_error', `Jev HTTP ${res.status}`);
  }
  if (!body || !body.answers) {
    throw new JevError('empty_response', 'Risposta Jev vuota');
  }
  return body;
}

function withTimeout(makePromise, ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // gia' annullato
      }
      reject(new JevError('timeout', `Jev timeout dopo ${ms}ms`));
    }, ms);
  });
  const work = Promise.resolve().then(() => makePromise(controller?.signal));
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Analizza il consenso e restituisce la decisione, preferendo Jev e cadendo
 * sempre sul motore statistico in caso di problema.
 *
 * @param {object} weatherData consenso multi-modello
 * @param {object} [options] dipendenze e configurazione (iniettabili nei test)
 * @returns {Promise<object>} decisione con campo `source`: 'jev' | 'statistics'
 */
export async function analyzeForecastDecision(weatherData, options = {}) {
  const stats = deriveStatisticalDecision(weatherData, { timezone: options.location?.timezone });
  const {
    enabled = true,
    fallbackEnabled = true,
    location = null,
    transport = serverJevTransport,
    cache = jevCache,
    breaker = jevBreaker,
    now = () => Date.now(),
    logger = defaultLogger,
    payloadVersion = JEV_PAYLOAD_VERSION,
    horizonHours = JEV_DEFAULT_HORIZON_HOURS,
    timeoutMs = JEV_DEFAULT_TIMEOUT_MS,
    analysisType = 'forecast',
    anomalyThreshold,
    notifyThreshold,
  } = options;

  const fallback = (reason) => (fallbackEnabled ? { ...stats, reason } : null);
  if (!enabled) {
    logger({ event: 'jev_disabled' });
    return fallback('disabled');
  }

  let payload;
  let meta;
  let key;
  try {
    payload = buildJevPayload(weatherData, { horizonHours, timezone: location?.timezone });
    if (!isJevPayloadUsable(payload)) {
      throw new JevError('incomplete_data', 'Dati meteo incompleti');
    }
    meta = {
      latitude: Number.isFinite(location?.latitude) ? Math.round(location.latitude*100)/100 : null,
      longitude: Number.isFinite(location?.longitude) ? Math.round(location.longitude*100)/100 : null,
      forecastTime: weatherData?.hourly?.[0]?.time ?? null,
      analysisType,
      payloadVersion,
    };
    key = buildJevCacheKey(meta);
  } catch (err) {
    logger({ event: 'jev_skip', code: err?.code || 'invalid_payload' });
    return fallback(err?.code || 'invalid_payload');
  }

  const cached = cache.get(key);
  if (cached) {
    logger({ event: 'jev_cache_hit', analysisType });
    return cached;
  }
  logger({ event: 'jev_cache_miss', analysisType });

  if (!breaker.canAttempt()) {
    logger({ event: 'jev_circuit_open' });
    return fallback('circuit_open');
  }

  const started = now();
  try {
    const raw = await withTimeout(
      (signal) => transport(payload, meta, { timeoutMs, signal }),
      timeoutMs
    );
    const { jev_model, ...decision } = parseJevResponse(raw, { anomalyThreshold, notifyThreshold });
    const result = {
      ...decision,
      source: JEV_SOURCES.JEV,
      analysis_type: analysisType,
      payload_version: payloadVersion,
      model: jev_model || JEV_MODEL,
    };
    breaker.onSuccess();
    cache.set(key, result);
    logger({
      event: 'jev_success',
      latencyMs: now() - started,
      usage: decision.jev_usage || raw?.usage || null,
    });
    return result;
  } catch (err) {
    breaker.onFailure();
    logger({
      event: 'jev_failure',
      code: err?.code || 'error',
      latencyMs: now() - started,
    });
    return fallback(err?.code || 'jev_error');
  }
}
