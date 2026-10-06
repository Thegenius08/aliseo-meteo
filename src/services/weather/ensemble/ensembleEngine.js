// Ensemble engine: statistica ponderata robusta per variabile.
// Non sceglie il valore "piu' alto": calcola media/mediana ponderate, percentili,
// spread e IQR, cosi' ogni previsione porta con se' la distribuzione dell'ensemble.

function validPoints(points) {
  return (points || []).filter(
    (p) => p && Number.isFinite(p.value) && Number.isFinite(p.weight) && p.weight > 0
  );
}

/** Sommario ponderato: media, mediana, P10..P90, spread, MAD, IQR, trimmed mean. */
export function weightedStats(points) {
  const valid = validPoints(points);
  if (valid.length === 0) return null;

  const sorted = [...valid].sort((a, b) => a.value - b.value);
  const totalWeight = sorted.reduce((s, p) => s + p.weight, 0);
  const mean = sorted.reduce((s, p) => s + p.value * p.weight, 0) / totalWeight;

  const quantile = (q) => {
    const target = q * totalWeight;
    let acc = 0;
    for (const p of sorted) {
      acc += p.weight;
      if (acc >= target) return p.value;
    }
    return sorted[sorted.length - 1].value;
  };

  const variance = sorted.reduce((s, p) => s + p.weight * (p.value - mean) ** 2, 0) / totalWeight;
  const p10 = quantile(0.1);
  const p25 = quantile(0.25);
  const p50 = quantile(0.5);
  const p75 = quantile(0.75);
  const p90 = quantile(0.9);

  // MAD robusta: mediana ponderata degli scarti assoluti dalla mediana.
  const deviations = sorted
    .map((p) => ({ value: Math.abs(p.value - p50), weight: p.weight }))
    .sort((a, b) => a.value - b.value);
  let acc = 0;
  let mad = 0;
  const half = totalWeight / 2;
  for (const d of deviations) {
    acc += d.weight;
    if (acc >= half) { mad = d.value; break; }
  }

  return {
    mean: round(mean),
    median: round(p50),
    trimmedMean: round(trimmedWeightedMean(sorted, totalWeight, 0.1)),
    p10: round(p10),
    p25: round(p25),
    p50: round(p50),
    p75: round(p75),
    p90: round(p90),
    spread: round(Math.sqrt(variance)),
    mad: round(mad),
    iqr: round(p75 - p25),
    min: round(sorted[0].value),
    max: round(sorted[sorted.length - 1].value),
    count: sorted.length,
    totalWeight: round(totalWeight),
  };
}

/** Media ponderata "trimmed": esclude il 10% estremo per lato (robusta agli outlier). */
function trimmedWeightedMean(sorted, totalWeight, trimFraction) {
  const cut = totalWeight * trimFraction;
  let acc = 0;
  let sum = 0;
  let weight = 0;
  for (const p of sorted) {
    const next = acc + p.weight;
    if (next <= cut || acc >= totalWeight - cut) { acc = next; continue; }
    sum += p.value * p.weight;
    weight += p.weight;
    acc = next;
  }
  return weight > 0 ? sum / weight : sorted[sorted.length - 1]?.value ?? 0;
}

function round(n) {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : n;
}

/** Costruisce i punti {value, weight, sourceId} per una variabile a un indice. */
export function pointsFromSources(sources, variable, index, weights) {
  const points = [];
  for (const [id, source] of Object.entries(sources || {})) {
    const series = source.values?.[variable];
    if (!Array.isArray(series)) continue;
    const value = series[index];
    if (!Number.isFinite(value)) continue;
    // Con un set di pesi calcolato, una fonte OMESSA (esclusa da geo/
    // disponibilita') NON deve rientrare col default: solo chi ha un peso
    // positivo partecipa. Senza `weights` si usa il default della fonte.
    const weight = weights ? (weights[id] ?? 0) : (source.defaultWeight ?? 0);
    if (!(weight > 0)) continue;
    points.push({ sourceId: id, value, weight });
  }
  return points;
}

export function ensembleAt(sources, variable, index, weights) {
  return weightedStats(pointsFromSources(sources, variable, index, weights));
}

/** Sommario per ogni istante temporale di una variabile. */
export function ensembleSeries(sources, variable, weights, length) {
  const out = new Array(length);
  for (let i = 0; i < length; i++) out[i] = ensembleAt(sources, variable, i, weights);
  return out;
}

/** Accordo 0..1 basato su spread relativo a una scala tipica della variabile. */
export function agreementFromStats(stats, scale) {
  if (!stats || !Number.isFinite(stats.spread) || !(scale > 0)) return null;
  return Math.max(0, Math.min(1, Math.exp(-stats.spread / scale)));
}

/** Accordo robusto basato sulla MAD (ignora gli outlier): piu' affidabile in casi semplici. */
export function agreementFromMad(stats, scale) {
  if (!stats || !Number.isFinite(stats.mad) || !(scale > 0)) return null;
  return Math.max(0, Math.min(1, Math.exp(-stats.mad / scale)));
}

/**
 * Valore robusto per l'ACCUMULO di precipitazione.
 * La media e' sensibile agli outlier (asimmetria: molti 0/pochi picchi).
 * - ensemble AMPIO: trimmed weighted mean (rimuove le code, non il segnale).
 * - ensemble PICCOLO o forte disaccordo: ancora alla mediana (resiste al
 *   singolo modello anomalo) senza azzerare la pioggia reale quando i modelli
 *   concordano su valori alti.
 * Con accordo pieno il risultato coincide con la media.
 */
export function robustPrecipitationValue(stats) {
  if (!stats) return null;
  const { mean, median, trimmedMean, spread, count } = stats;
  if (!Number.isFinite(mean)) return Number.isFinite(median) ? median : null;
  if (!Number.isFinite(median)) return mean;
  const agreement = Math.exp(-(Number.isFinite(spread) ? spread : 0) / 3);
  const robustBase = Number.isFinite(trimmedMean) ? trimmedMean : mean;
  const lean = (Number.isFinite(count) && count >= 8) ? robustBase : median;
  const value = lean + (mean - lean) * agreement * agreement;
  return Math.round(Math.max(0, value) * 1000) / 1000;
}
