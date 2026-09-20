// Backtest metrics: confronto OLD vs ADVANCED senza dichiarare superiorita' non
// misurata. Calcola errori REALI (False Rain, Missed Rain, Brier, MAE) su coppie
// forecast/osservazione. Se non ci sono dati, ritorna null (mai numeri inventati).

export function mae(pairs = []) {
  const valid = pairs.filter((p) => Number.isFinite(p.forecast) && Number.isFinite(p.observed));
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((s, p) => s + Math.abs(p.forecast - p.observed), 0) / valid.length) * 1000) / 1000;
}

export function brier(pairs = []) {
  const valid = pairs.filter((p) => Number.isFinite(p.probability) && Number.isFinite(p.observed));
  if (valid.length === 0) return null;
  const score = valid.reduce((s, p) => s + (p.probability - p.observed) ** 2, 0) / valid.length;
  return Math.round(score * 10000) / 10000;
}

/** Matrice di contingenza + metriche per pioggia/no-pioggia. */
export function contingency(pairs = [], threshold = 0.5) {
  const valid = pairs.filter((p) => Number.isFinite(p.probability) && Number.isFinite(p.observed));
  if (valid.length === 0) return null;
  let hits = 0;
  let misses = 0;
  let falseAlarms = 0;
  let correctNegatives = 0;
  for (const p of valid) {
    const predictedRain = p.probability >= threshold;
    const observedRain = p.observed >= 0.5;
    if (predictedRain && observedRain) hits += 1;
    else if (!predictedRain && observedRain) misses += 1;
    else if (predictedRain && !observedRain) falseAlarms += 1;
    else correctNegatives += 1;
  }
  return {
    hits,
    misses,
    falseAlarms,
    correctNegatives,
    hitRate: ratio(hits, hits + misses),
    falseAlarmRate: ratio(falseAlarms, falseAlarms + correctNegatives),
    falseRainForecastRate: ratio(falseAlarms, falseAlarms + hits),
    precision: ratio(hits, hits + falseAlarms),
    recall: ratio(hits, hits + misses),
    samples: valid.length,
  };
}

function ratio(a, b) {
  return b > 0 ? Math.round((a / b) * 1000) / 1000 : null;
}

/** Curva di affidabilita': probabilita' prevista vs frequenza osservata per bin. */
export function reliabilityCurve(pairs = [], bins = 5) {
  const valid = pairs.filter((p) => Number.isFinite(p.probability) && Number.isFinite(p.observed));
  if (valid.length === 0) return [];
  const buckets = Array.from({ length: bins }, (_, i) => ({ from: i / bins, to: (i + 1) / bins, predicted: 0, observed: 0, n: 0 }));
  for (const p of valid) {
    const idx = Math.min(bins - 1, Math.floor(p.probability * bins));
    buckets[idx].predicted += p.probability;
    buckets[idx].observed += p.observed;
    buckets[idx].n += 1;
  }
  return buckets
    .filter((b) => b.n > 0)
    .map((b) => ({ bin: `${b.from}-${b.to}`, predicted: Math.round((b.predicted / b.n) * 1000) / 1000, observed: Math.round((b.observed / b.n) * 1000) / 1000, samples: b.n }));
}

/**
 * Confronta due motori di probabilita' di pioggia sullo stesso dataset osservato.
 * @returns {{legacy:object, advanced:object, delta:object}|null}
 */
export function compareEngines({ observed = [], legacy = [], advanced = [] } = {}) {
  const length = Math.min(observed.length, legacy.length, advanced.length);
  if (length === 0) return null;
  const legacyPairs = [];
  const advancedPairs = [];
  for (let i = 0; i < length; i++) {
    legacyPairs.push({ probability: legacy[i], observed: observed[i] });
    advancedPairs.push({ probability: advanced[i], observed: observed[i] });
  }
  const legacyMetrics = { brier: brier(legacyPairs), ...contingency(legacyPairs), reliability: reliabilityCurve(legacyPairs) };
  const advancedMetrics = { brier: brier(advancedPairs), ...contingency(advancedPairs), reliability: reliabilityCurve(advancedPairs) };
  return {
    legacy: legacyMetrics,
    advanced: advancedMetrics,
    delta: {
      brier: round(advancedMetrics.brier - legacyMetrics.brier),
      falseRainForecastRate: round(advancedMetrics.falseRainForecastRate - legacyMetrics.falseRainForecastRate),
      hitRate: round(advancedMetrics.hitRate - legacyMetrics.hitRate),
    },
    samples: length,
  };
}

function round(n) {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}
