// MICRO-CALIBRATORE Jev.
//
// Jev NON e' il motore principale: interviene solo quando porta valore reale
// (confidenza bassa, divergenza, anomalia, intervallo trascorso) e solo
// sull'ultimo livello. Se qualcosa va storto (timeout/API/JSON/schema/breaker)
// si prosegue IMMEDIATAMENTE con la previsione locale gia' calcolata.

import { buildCalibrationPayload } from './jevCalibrationPayload.js';
import { parseJevCalibration } from '../../jev/jevCalibrationSchema.js';
import { createJevCache } from '../../jev/jevCache.js';
import { createJevCircuitBreaker } from '../../jev/jevCircuitBreaker.js';
import { buildGeographicKey } from '../cache/geographicCache.js';
import { getBackendBase } from '../../pushClient.js';
import { DEFAULT_TUNING } from '../config/featureFlags.js';

export const jevCalibrationCache = createJevCache();
export const jevCalibrationBreaker = createJevCircuitBreaker({
  failureThreshold: 5,
  cooldownMs: 5 * 60 * 1000,
});

export class JevCalibrationTransportError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Trasporto reale verso il backend (che possiede la API key). */
export async function serverCalibrationTransport(payload, meta, { signal } = {}) {
  const base = getBackendBase(); // '' = stessa origine (Vercel /api/*)
  let res;
  try {
    res = await fetch(`${base}/api/jev/calibrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload, meta }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw new JevCalibrationTransportError('timeout', 'richiesta annullata');
    throw new JevCalibrationTransportError('network_error', 'backend non raggiungibile');
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = new JevCalibrationTransportError(body?.reason || 'http_error', `HTTP ${res.status}`);
    err.status = res.status;
    err.upstreamStatus = body?.upstreamStatus ?? null;
    throw err;
  }
  if (!body?.answers) throw new JevCalibrationTransportError('empty_response', 'risposta vuota');
  return body;
}

function withTimeout(makePromise, ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort(); } catch { /* gia' annullato */ }
      reject(new JevCalibrationTransportError('timeout', `timeout dopo ${ms}ms`));
    }, ms);
  });
  const work = Promise.resolve().then(() => makePromise(controller?.signal));
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Decide se vale la pena chiamare Jev.
 * @returns {{needs:boolean, reason:string|null}}
 */
export function shouldCalibrate({
  confidence = 1,
  divergence = 0,
  anomaly = false,
  lastCalibrationAt = null,
  now = Date.now(),
  minIntervalMs = DEFAULT_TUNING.JEV_CALIBRATION_MIN_INTERVAL_MS,
  confidenceThreshold = 0.6,
  divergenceThreshold = 0.5,
} = {}) {
  if (confidence < confidenceThreshold) return { needs: true, reason: 'low_confidence' };
  if (anomaly) return { needs: true, reason: 'anomaly' };
  if (divergence > divergenceThreshold) return { needs: true, reason: 'divergence' };
  if (!lastCalibrationAt || now - lastCalibrationAt >= minIntervalMs) return { needs: true, reason: 'interval' };
  return { needs: false, reason: null };
}

/**
 * Esegue la micro-calibrazione (o decide di non farla).
 * @returns {Promise<object>} correzioni + provenienza; applicabile solo se `applied`.
 */
export async function calibrateWithJev(input = {}, options = {}) {
  const {
    enabled = true,
    transport = serverCalibrationTransport,
    cache = jevCalibrationCache,
    breaker = jevCalibrationBreaker,
    timeoutMs = options.tuning?.JEV_CALIBRATION_TIMEOUT_MS ?? DEFAULT_TUNING.JEV_CALIBRATION_TIMEOUT_MS,
    now = () => Date.now(),
    lastCalibrationAt = null,
    confidence = 1,
    divergence = 0,
    anomaly = false,
    location = null,
    horizonHours = 6,
    ensemble = {},
    topSignals = [],
    observationBias = {},
  } = options;

  if (!enabled) return { applied: false, source: 'local', reason: 'disabled' };

  const decision = shouldCalibrate({
    confidence,
    divergence,
    anomaly,
    lastCalibrationAt,
    now: now(),
    minIntervalMs: options.minIntervalMs ?? DEFAULT_TUNING.JEV_CALIBRATION_MIN_INTERVAL_MS,
  });
  if (!decision.needs) return { applied: false, source: 'local', reason: 'not_needed', decision };

  const payload = buildCalibrationPayload({ location, leadHours: horizonHours, ensemble, topSignals, confidence, observationBias });
  const meta = {
    latitude: Number.isFinite(location?.latitude) ? Math.round(location.latitude*100)/100 : null,
    longitude: Number.isFinite(location?.longitude) ? Math.round(location.longitude*100)/100 : null,
    forecastTime: input.forecastTime ?? null,
    analysisType: 'calibration',
    payloadVersion: 1,
  };
  const key = buildGeographicKey({ ...meta, horizonHours });

  const cached = cache.get(key);
  if (cached) return { ...cached, cache: 'hit' };

  if (!breaker.canAttempt()) {
    return { applied: false, source: 'local', reason: 'circuit_open' };
  }

  const started = now();
  try {
    const raw = await withTimeout(
      (signal) => transport(payload, meta, { timeoutMs, signal }),
      timeoutMs
    );
    const corrections = parseJevCalibration(raw);
    const result = {
      applied: true,
      source: 'jev',
      reason: decision.reason,
      latencyMs: now() - started,
      cache: 'miss',
      model: corrections.jev_model,
      usage: corrections.jev_usage,
      corrections: {
        temperatureCorrection: corrections.temperatureCorrection,
        precipitationCorrection: corrections.precipitationCorrection,
        windCorrection: corrections.windCorrection,
        confidenceAdjustment: corrections.confidenceAdjustment,
      },
    };
    breaker.onSuccess();
    cache.set(key, result);
    return result;
  } catch (err) {
    breaker.onFailure();
    return {
      applied: false,
      source: 'local',
      reason: err?.code || 'jev_error',
      latencyMs: now() - started,
      httpStatus: err?.upstreamStatus ?? err?.status ?? null,
    };
  }
}
