// Metriche ed eventi in-memory del backend (max 100 eventi).
// Pure JS, `now` iniettabile: testabile e senza segreti.
// Nessun dato sensibile viene mai memorizzato qui (niente chiavi/token/payload).

import { estimateJevCostUsd, JEV_DEFAULT_PRICE_PER_MTOK } from './jevCost.js';

export function createDevMetrics({
  maxEvents = 100,
  pricePerMTok = JEV_DEFAULT_PRICE_PER_MTOK,
  now = () => Date.now(),
} = {}) {
  const state = {
    startedAt: new Date(now()).toISOString(),
    requests: 0,
    success: 0,
    failure: 0,
    fallbacks: 0,
    timeouts: 0,
    cacheHits: 0,
    cacheMisses: 0,
    latencySumMs: 0,
    latencyCount: 0,
    lastLatencyMs: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastFailureReason: null,
    lastSource: null,
    inputTokensLast: null,
    inputTokensTotal: 0,
    outputTokensTotal: 0,
    testJevRuns: 0,
    testFallbackRuns: 0,
    calibrationRequests: 0,
    calibrationSuccess: 0,
    calibrationFailure: 0,
    calibrationLatencyLast: null,
    loginSuccess: 0,
    loginFailure: 0,
  };

  const events = [];
  const stamp = () => new Date(now()).toTimeString().slice(0, 8);

  function log(message) {
    events.push(`[${stamp()}] ${message}`);
    if (events.length > maxEvents) events.splice(0, events.length - maxEvents);
  }

  function trackLatency(latencyMs) {
    if (!Number.isFinite(latencyMs)) return;
    state.lastLatencyMs = Math.round(latencyMs);
    state.latencySumMs += latencyMs;
    state.latencyCount += 1;
  }

  function noteRequest() {
    state.requests += 1;
  }

  function noteCacheHit() {
    state.cacheHits += 1;
    state.lastSource = 'jev';
  }

  function noteCacheMiss() {
    state.cacheMisses += 1;
  }

  function noteSuccess({ latencyMs, usage } = {}) {
    state.success += 1;
    state.lastSource = 'jev';
    state.lastSuccessAt = new Date(now()).toISOString();
    trackLatency(latencyMs);
    const inTok = usage?.input_tokens;
    const outTok = usage?.output_tokens;
    if (Number.isFinite(inTok)) {
      state.inputTokensLast = inTok;
      state.inputTokensTotal += inTok;
    }
    if (Number.isFinite(outTok)) {
      state.outputTokensTotal += outTok;
    }
  }

  function noteFailure({ reason = 'error', latencyMs } = {}) {
    state.failure += 1;
    state.fallbacks += 1;
    if (reason === 'timeout') state.timeouts += 1;
    state.lastSource = 'statistics';
    state.lastFailureAt = new Date(now()).toISOString();
    state.lastFailureReason = reason;
    trackLatency(latencyMs);
  }

  /** Fallback senza chiamata upstream (disabled / key mancante / breaker). */
  function noteFallback({ reason = 'fallback' } = {}) {
    state.fallbacks += 1;
    state.lastSource = 'statistics';
    state.lastFailureReason = reason;
    state.lastFailureAt = new Date(now()).toISOString();
  }

  function noteTestJev() {
    state.testJevRuns += 1;
  }

  function noteTestFallback() {
    state.testFallbackRuns += 1;
    state.lastSource = 'statistics';
  }

  function noteCalibrationRequest() {
    state.calibrationRequests += 1;
  }

  function noteCalibrationSuccess({ latencyMs, usage } = {}) {
    state.calibrationSuccess += 1;
    state.lastSource = 'jev';
    state.lastSuccessAt = new Date(now()).toISOString();
    if (Number.isFinite(latencyMs)) state.calibrationLatencyLast = Math.round(latencyMs);
    const inTok = usage?.input_tokens;
    if (Number.isFinite(inTok)) {
      state.inputTokensLast = inTok;
      state.inputTokensTotal += inTok;
    }
    const outTok = usage?.output_tokens;
    if (Number.isFinite(outTok)) state.outputTokensTotal += outTok;
  }

  function noteCalibrationFailure({ reason = 'error', latencyMs } = {}) {
    state.calibrationFailure += 1;
    if (Number.isFinite(latencyMs)) state.calibrationLatencyLast = Math.round(latencyMs);
    state.lastFailureAt = new Date(now()).toISOString();
    state.lastFailureReason = reason;
  }

  function noteLogin(ok) {
    if (ok) state.loginSuccess += 1;
    else state.loginFailure += 1;
  }

  function snapshot() {
    const avg = state.latencyCount ? Math.round(state.latencySumMs / state.latencyCount) : null;
    const fallbackRate = state.requests > 0
      ? Math.round((state.fallbacks / state.requests) * 10000) / 10000
      : null;
    return {
      ...state,
      avgLatencyMs: avg,
      fallbackRate,
      estimatedCostUsd: estimateJevCostUsd(state.inputTokensTotal, pricePerMTok),
      pricePerMTok,
      cache: { hits: state.cacheHits, misses: state.cacheMisses },
    };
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
    getEvents: () => events.slice(),
  };
}
