// Calibrazione statistica locale (deterministica, nessun JEV).
//
// - bias correction per variabile via EWMA (media mobile esponenziale) basata su
//   osservazioni reali;
// - correzione della dispersione (spread) quando l'ensemble tende a essere
//   troppo sicuro o troppo incerto;
// - nessun dato inventato: se non ci sono osservazioni, il bias resta 0.

export function createBiasModel({ alpha = 0.3, maxBias = 20 } = {}) {
  const biases = new Map();
  const counts = new Map();

  function update(variable, observed, predicted) {
    if (!variable) return false;
    if (!Number.isFinite(observed) || !Number.isFinite(predicted)) return false;
    const residual = observed - predicted;
    const prev = biases.get(variable) || 0;
    const next = counts.get(variable) ? prev * (1 - alpha) + residual * alpha : residual;
    biases.set(variable, clamp(next, -maxBias, maxBias));
    counts.set(variable, (counts.get(variable) || 0) + 1);
    return true;
  }

  function bias(variable) {
    return biases.get(variable) || 0;
  }

  function samples(variable) {
    return counts.get(variable) || 0;
  }

  function correct(variable, value) {
    if (!Number.isFinite(value)) return value;
    return value + bias(variable);
  }

  function apply(series, variable) {
    if (!Array.isArray(series)) return series;
    const b = bias(variable);
    if (b === 0) return series.slice();
    return series.map((v) => (Number.isFinite(v) ? v + b : v));
  }

  function snapshot() {
    const out = {};
    for (const [variable, value] of biases) out[variable] = { bias: value, samples: counts.get(variable) || 0 };
    return out;
  }

  return { update, bias, samples, correct, apply, snapshot };
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Calibra un sommario d'ensemble applicando bias e scala di spread.
 * Restituisce un nuovo sommario senza mutare l'originale.
 */
export function calibrateSummary(stats, { bias = 0, spreadScale = 1 } = {}) {
  if (!stats) return null;
  const shift = (v) => (Number.isFinite(v) ? round(v + bias) : v);
  const scale = (v) => (Number.isFinite(v) ? round(v * spreadScale) : v);
  return {
    ...stats,
    mean: shift(stats.mean),
    median: shift(stats.median),
    p10: shift(stats.p10),
    p25: shift(stats.p25),
    p50: shift(stats.p50),
    p75: shift(stats.p75),
    p90: shift(stats.p90),
    min: shift(stats.min),
    max: shift(stats.max),
    spread: scale(stats.spread),
    iqr: scale(stats.iqr),
    biasApplied: round(bias),
  };
}

function round(n) {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : n;
}
