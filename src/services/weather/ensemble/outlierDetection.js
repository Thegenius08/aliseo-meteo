// Rilevamento OUTLIER robusto (mediana + MAD).
//
// Un valore molto diverso dall'ensemble NON viene eliminato: riceve un anomaly
// score. Se l'outlier e' ISOLATO il peso viene ridotto; se piu' fonti
// indipendenti mostrano lo stesso comportamento, NON e' un outlier ma un
// possibile segnale meteorologico reale (regime).

function median(values) {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * @param {Array<{sourceId:string,value:number,weight:number}>} points
 * @param {{zThreshold?:number, clusterThreshold?:number}} [options]
 */
export function detectOutliers(points, options = {}) {
  const zThreshold = options.zThreshold ?? 3;
  const clusterThreshold = options.clusterThreshold ?? 3;
  const valid = (points || []).filter((p) => Number.isFinite(p.value));
  if (valid.length < 4) return { outliers: [], regimes: [], median: valid[0]?.value ?? null, sigma: 0 };

  const values = valid.map((p) => p.value);
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  const sigma = mad > 0 ? 1.4826 * mad : Math.max(1e-6, standardDeviation(values));

  const scored = valid.map((p) => ({ ...p, z: (p.value - med) / sigma }));
  const flagged = scored.filter((p) => Math.abs(p.z) > zThreshold);

  const regimes = [];
  const outliers = [];
  for (const side of [-1, 1]) {
    const group = flagged.filter((p) => Math.sign(p.z) === side);
    if (group.length >= clusterThreshold) {
      regimes.push(...group.map((p) => ({ ...p, side: side > 0 ? 'sopra' : 'sotto' })));
    } else {
      outliers.push(...group.map((p) => ({ ...p, side: side > 0 ? 'sopra' : 'sotto', isolated: true })));
    }
  }

  return { outliers, regimes, median: med, sigma };
}

function standardDeviation(values) {
  if (values.length <= 1) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
}

/**
 * Moltiplicatori di peso: outlier isolato ridotto, membro di un regime leggermente
 * rafforzato (potrebbe essere un segnale reale).
 */
export function outlierWeightAdjustments(detection, { isolatedFactor = 0.5, regimeFactor = 1.1 } = {}) {
  const adjustments = {};
  for (const o of detection?.outliers || []) adjustments[o.sourceId] = isolatedFactor;
  for (const r of detection?.regimes || []) adjustments[r.sourceId] = regimeFactor;
  return adjustments;
}
