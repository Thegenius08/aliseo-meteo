// Metriche Developer: unica logica, storage intercambiabile.
//
//   devMetrics  ->  metricsStore (memory locale | Redis REST su Vercel)
//
// La struttura e la semantica dei contatori restano quelle del Developer
// Dashboard. La telemetria e' BEST EFFORT: ogni scrittura passa da `safe()`,
// non solleva mai eccezioni e quindi non puo' compromettere il forecast.
// Gli eventi diagnostici restano in-memory (non persistenti): non fanno parte
// della telemetria JEV condivisa.
//
// Nessun dato sensibile (API key, token, password, payload) viene memorizzato.

import { estimateJevCostUsd, JEV_DEFAULT_PRICE_PER_MTOK } from './jevCost.js';
import { createMetricsStore } from './metricsStore.js';

export function createDevMetrics({
  maxEvents = 100,
  pricePerMTok = JEV_DEFAULT_PRICE_PER_MTOK,
  now = () => Date.now(),
  store = createMetricsStore(),
} = {}) {
  const startedAt = new Date(now()).toISOString();
  const events = [];
  let inputTokensLast = null;
  let storageError = null;

  const stamp = () => new Date(now()).toTimeString().slice(0, 8);

  function log(message) {
    events.push(`[${stamp()}] ${message}`);
    if (events.length > maxEvents) events.splice(0, events.length - maxEvents);
  }

  // Best effort: non lancia mai. Registra solo l'ultimo errore di storage.
  async function safe(fn) {
    try {
      await fn();
      storageError = null;
      return true;
    } catch (e) {
      storageError = e?.message || 'storage_error';
      return false;
    }
  }

  const commit = (incr, set) => safe(() => store.apply({ incr, set }));

  function latencyUpdates(latencyMs, incr, set) {
    if (!Number.isFinite(latencyMs)) return;
    incr.latencySumMs = (incr.latencySumMs || 0) + latencyMs;
    incr.latencyCount = (incr.latencyCount || 0) + 1;
    set.lastLatencyMs = Math.round(latencyMs);
  }

  function usageUpdates(usage, incr, set) {
    const inTok = usage?.input_tokens;
    const outTok = usage?.output_tokens;
    if (Number.isFinite(inTok)) {
      incr.inputTokensTotal = (incr.inputTokensTotal || 0) + inTok;
      inputTokensLast = inTok;
      set.usageSeen = '1';
    }
    if (Number.isFinite(outTok)) {
      incr.outputTokensTotal = (incr.outputTokensTotal || 0) + outTok;
      set.usageSeen = '1';
    }
  }

  async function noteRequest() {
    await commit({ requests: 1 }, {});
  }

  async function noteCacheHit() {
    await commit({ cacheHits: 1 }, { lastSource: 'jev' });
  }

  async function noteCacheMiss() {
    await commit({ cacheMisses: 1 }, {});
  }

  async function noteSuccess({ latencyMs, usage } = {}) {
    const incr = { success: 1 };
    const set = {
      lastSource: 'jev',
      lastSuccessAt: new Date(now()).toISOString(),
      consecutiveErrors: 0,
    };
    latencyUpdates(latencyMs, incr, set);
    usageUpdates(usage, incr, set);
    await commit(incr, set);
  }

  async function noteFailure({ reason = 'error', latencyMs } = {}) {
    const incr = { failure: 1, fallbacks: 1, consecutiveErrors: 1 };
    if (reason === 'timeout') incr.timeouts = 1;
    const set = {
      lastSource: 'statistics',
      lastFailureAt: new Date(now()).toISOString(),
      lastFailureReason: reason,
    };
    latencyUpdates(latencyMs, incr, set);
    await commit(incr, set);
  }

  /** Fallback senza chiamata upstream (disabled / key mancante / breaker). */
  async function noteFallback({ reason = 'fallback' } = {}) {
    await commit({ fallbacks: 1, consecutiveErrors: 1 }, {
      lastSource: 'statistics',
      lastFailureReason: reason,
      lastFailureAt: new Date(now()).toISOString(),
    });
  }

  async function noteTestJev() {
    await commit({ testJevRuns: 1 }, {});
  }

  async function noteTestFallback() {
    await commit({ testFallbackRuns: 1 }, { lastSource: 'statistics' });
  }

  async function noteCalibrationRequest() {
    // La micro-calibrazione e' una VERA richiesta Jev: aggiorna anche le
    // statistiche generali (un solo sistema di telemetria, nessun doppione).
    await commit({ calibrationRequests: 1, requests: 1 }, {});
  }

  async function noteCalibrationSuccess({ latencyMs, usage } = {}) {
    const incr = { calibrationSuccess: 1, success: 1 };
    const set = {
      lastSource: 'jev',
      lastSuccessAt: new Date(now()).toISOString(),
      lastCalibrationAt: new Date(now()).toISOString(),
      consecutiveErrors: 0,
    };
    if (Number.isFinite(latencyMs)) set.calibrationLatencyLast = Math.round(latencyMs);
    latencyUpdates(latencyMs, incr, set);
    usageUpdates(usage, incr, set);
    await commit(incr, set);
  }

  async function noteCalibrationFailure({ reason = 'error', latencyMs } = {}) {
    // Fallimento reale della calibrazione: aggiorna le statistiche generali.
    const incr = { calibrationFailure: 1, failure: 1, consecutiveErrors: 1 };
    if (reason === 'timeout') {
      incr.timeouts = 1;
      incr.calibrationTimeout = 1;
    }
    const set = {
      lastSource: 'statistics',
      lastFailureAt: new Date(now()).toISOString(),
      lastFailureReason: reason,
    };
    if (Number.isFinite(latencyMs)) set.calibrationLatencyLast = Math.round(latencyMs);
    latencyUpdates(latencyMs, incr, set);
    await commit(incr, set);
  }

  async function noteLogin(ok) {
    await commit(ok ? { loginSuccess: 1 } : { loginFailure: 1 }, {});
  }

  async function snapshot() {
    let raw = {};
    let readOk = true;
    try {
      raw = await store.readAll();
      storageError = null;
    } catch (e) {
      readOk = false;
      storageError = e?.message || 'storage_error';
    }
    const num = (k) => {
      const n = Number(raw[k]);
      return Number.isFinite(n) ? n : 0;
    };
    const val = (k) => {
      const v = raw[k];
      return v === null || v === undefined || v === '' ? null : v;
    };
    const numOrNull = (k) => {
      const v = val(k);
      return v === null ? null : Number(v);
    };
    const usageSeen = raw.usageSeen === '1' || raw.usageSeen === 1
      || raw.usageSeen === true || raw.usageSeen === 'true';
    const requests = num('requests');
    const fallbacks = num('fallbacks');
    const latencyCount = num('latencyCount');
    const avg = latencyCount ? Math.round(num('latencySumMs') / latencyCount) : null;
    const fallbackRate = requests > 0
      ? Math.round((fallbacks / requests) * 10000) / 10000
      : null;
    const inTotal = num('inputTokensTotal');
    return {
      startedAt,
      requests,
      success: num('success'),
      failure: num('failure'),
      fallbacks,
      timeouts: num('timeouts'),
      cacheHits: num('cacheHits'),
      cacheMisses: num('cacheMisses'),
      latencySumMs: num('latencySumMs'),
      latencyCount,
      lastLatencyMs: numOrNull('lastLatencyMs'),
      lastSuccessAt: val('lastSuccessAt'),
      lastFailureAt: val('lastFailureAt'),
      lastFailureReason: val('lastFailureReason'),
      lastSource: val('lastSource'),
      inputTokensLast,
      // Token/costo: N/D finche' una risposta Jev non fornisce davvero l'usage.
      inputTokensTotal: usageSeen ? inTotal : null,
      outputTokensTotal: usageSeen ? num('outputTokensTotal') : null,
      calibrationRequests: num('calibrationRequests'),
      calibrationSuccess: num('calibrationSuccess'),
      calibrationFailure: num('calibrationFailure'),
      calibrationTimeout: num('calibrationTimeout'),
      calibrationLatencyLast: numOrNull('calibrationLatencyLast'),
      lastCalibrationAt: val('lastCalibrationAt'),
      usageSeen,
      loginSuccess: num('loginSuccess'),
      loginFailure: num('loginFailure'),
      consecutiveErrors: num('consecutiveErrors'),
      estimatedCostUsd: usageSeen ? estimateJevCostUsd(inTotal, pricePerMTok) : null,
      avgLatencyMs: avg,
      fallbackRate,
      pricePerMTok,
      cache: { hits: num('cacheHits'), misses: num('cacheMisses') },
      storage: {
        kind: store.kind,
        configured: store.configured,
        available: readOk && storageError === null,
        error: storageError,
      },
    };
  }

  async function reset() {
    events.length = 0;
    inputTokensLast = null;
    storageError = null;
    return safe(() => store.reset());
  }

  return {
    log,
    noteRequest,
    noteCacheHit,
    noteCacheMiss,
    noteSuccess,
    noteFailure,
    noteFallback,
    noteTestJev,
    noteTestFallback,
    noteCalibrationRequest,
    noteCalibrationSuccess,
    noteCalibrationFailure,
    noteLogin,
    snapshot,
    reset,
    getEvents: () => events.slice(),
    storage: () => ({ kind: store.kind, configured: store.configured, available: storageError === null, error: storageError }),
  };
}
