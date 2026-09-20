// Confidence engine.
//
// Produce un "Forecast Confidence" 0..100 che rappresenta il livello di
// ACCORDO/AFFIDABILITA' del sistema, NON la probabilita' che la previsione sia
// corretta. Fattori: accordo modelli, affidabilita' fonti, accordo osservazioni,
// skill regionale, orizzonte, freschezza dati, spread, accordo radar, calibrazione JEV.

import { horizonConfidenceFactor } from '../weighting/temporalWeights.js';

export const DEFAULT_CONFIDENCE_WEIGHTS = {
  modelAgreement: 0.24,
  sourceReliability: 0.14,
  observationAgreement: 0.12,
  regionalSkill: 0.08,
  dataFreshness: 0.06,
  ensembleSpread: 0.10,
  radarAgreement: 0.06,
  regimeStability: 0.10,
  dryAgreement: 0.04,
  jevCalibration: 0.06,
};

function clamp01(n) {
  if (!Number.isFinite(n)) return null;
  return Math.min(1, Math.max(0, n));
}

/**
 * @param {object} inputs fattori 0..1 (quelli mancanti vengono ignorati e i pesi rinormalizzati)
 * @returns {{score:number, factors:object}}
 */
export function computeConfidence(inputs = {}, weights = DEFAULT_CONFIDENCE_WEIGHTS) {
  const factors = {
    modelAgreement: clamp01(inputs.modelAgreement),
    sourceReliability: clamp01(inputs.sourceReliability),
    observationAgreement: clamp01(inputs.observationAgreement),
    regionalSkill: clamp01(inputs.regionalSkill),
    dataFreshness: clamp01(inputs.dataFreshness),
    ensembleSpread: clamp01(inputs.ensembleSpread),
    radarAgreement: clamp01(inputs.radarAgreement),
    regimeStability: clamp01(inputs.regimeStability),
    dryAgreement: clamp01(inputs.dryAgreement),
    jevCalibration: clamp01(inputs.jevCalibration),
  };

  let weighted = 0;
  let totalWeight = 0;
  for (const [key, value] of Object.entries(factors)) {
    if (value === null) continue;
    const w = weights[key] ?? 0;
    weighted += value * w;
    totalWeight += w;
  }

  const base = totalWeight > 0 ? weighted / totalWeight : 0.5;
  const horizon = horizonConfidenceFactor(inputs.horizonHours ?? 24);
  const score = Math.round(clamp01(base * horizon) * 100);
  return { score, factors, horizonFactor: horizon };
}

/** Accordo 0..1 dai pesi e dallo spread (spread normalizzato su una scala). */
export function agreementFromSpread(spread, scale) {
  if (!Number.isFinite(spread) || !(scale > 0)) return null;
  return clamp01(Math.exp(-spread / scale));
}
