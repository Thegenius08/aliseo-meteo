// precipitationCalibrationEngine.
//
// La probabilita' di pioggia NON e' una media cieca dei modelli. Si parte da una
// statistica robusta dell'ensemble e si applica una soppressione calibrata dalle
// EVIDENZE reali (osservazioni, radar, nowcast, nuvole, accordo NWP), modulata da
// orizzonte e regime. Nei casi convettivi la soppressione e' ridotta (prudenza).
//
// Nessun valore fisso arbitrario: la probabilita' finale e' una conseguenza della
// calibrazione, non un numero scritto a mano. Ogni strato e' tracciato per il debug.

import { drySignalHorizonWeight } from '../regime/regimeClassifier.js';

const CONVECTIVE_REGIMES = new Set(['CONVECTIVE', 'PRECIPITATING', 'FRONTAL', 'SNOW', 'TRANSITION']);

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/**
 * @param {object} input
 * @param {object} input.probabilityStats weightedStats della probabilita' (0..100)
 * @param {object} input.amountStats weightedStats dell'accumulo (mm)
 * @param {object} input.currentState output di estimateCurrentState
 * @param {string} input.regime regime meteo
 * @param {number} input.horizonHours orizzonte in ore dell'istante
 * @param {number|null} input.cape CAPE dell'istante (J/kg)
 */
const DRY_LABELS = {
  observation: 'observations',
  radar: 'radar',
  nowcast: 'nowcast',
  cloud: 'cloud cover',
  nwp: 'model agreement',
};

/**
 * Spiega il motivo della calibrazione leggendo SOLO le evidenze disponibili.
 * Non cita mai una fonte non disponibile (es. radar/nowcast assenti).
 */
export function buildEvidenceExplanation(dryComponents = [], { drySuppression = 0, wetEvidence = 0 } = {}) {
  const available = (dryComponents || []).filter((c) => c && typeof c.dry === 'number');
  if (wetEvidence >= 0.5) {
    const wetNames = available.filter((c) => c.dry < 0.5).map((c) => DRY_LABELS[c.name] || c.name);
    return `wet evidence from ${wetNames.length ? wetNames.join(' + ') : 'observations'}`;
  }
  if (drySuppression > 0.3) {
    const dryNames = available.filter((c) => c.dry >= 0.5).map((c) => DRY_LABELS[c.name] || c.name);
    return dryNames.length ? `strong dry evidence from ${dryNames.join(' + ')}` : 'strong dry evidence';
  }
  return 'ensemble-driven';
}

export function calibratePrecipitationStep(input = {}) {
  const {
    probabilityStats = null,
    amountStats = null,
    currentState = {},
    regime = 'TRANSITION',
    horizonHours = 0,
    cape = null,
  } = input;

  const rawProbability = Number.isFinite(probabilityStats?.rawMean) ? probabilityStats.rawMean : null;
  const weightedProbability = Number.isFinite(probabilityStats?.median)
    ? probabilityStats.median
    : (Number.isFinite(probabilityStats?.mean) ? probabilityStats.mean : null);

  if (!Number.isFinite(weightedProbability)) {
    return {
      rawProbability, weightedProbability: null,
      radarAdjustment: 0, nowcastAdjustment: 0, observationAdjustment: 0,
      regimeAdjustment: 0, drySuppression: 0,
      calibratedProbability: null, finalProbability: null,
      amountCalibrated: amountStats?.median ?? null,
    };
  }

  const dry = clamp01(currentState.dryScore ?? 0);
  const horizonWeight = drySignalHorizonWeight(horizonHours);
  const convectiveDamp = CONVECTIVE_REGIMES.has(regime)
    ? 0.55
    : (Number.isFinite(cape) && cape >= 1000 ? 0.5 : 0);

  // Evidenza BAGNATA (radar/nowcast/osservazione): a brevissimo termine puo'
  // correggere verso l'alto un NWP troppo asciutto.
  let wetEvidence = 0;
  if (currentState.radarState === 'wet') wetEvidence += 0.4;
  if (currentState.nowcastState === 'wet') wetEvidence += 0.35;
  if ((currentState.rainNow ?? 0) > 0.1) wetEvidence += 0.25;
  wetEvidence = clamp01(wetEvidence);
  const wetFloor = 65 * wetEvidence * horizonWeight;

  // Soppressione massima 0.95: non azzera mai arbitrariamente a 0.
  const drySuppression = clamp01(dry * horizonWeight * (1 - convectiveDamp) * 0.95);
  const totalDrop = weightedProbability * drySuppression;

  // Attribuzione del calo alle diverse evidenze (somma = totalDrop).
  const components = Array.isArray(currentState.dryComponents) ? currentState.dryComponents : [];
  const weightOf = (name) => components.find((c) => c.name === name)?.weight ?? 0;
  const componentWeight = (name) => {
    const total = components.reduce((s, c) => s + c.weight, 0) || 1;
    return weightOf(name) / total;
  };
  const observationAdjustment = -round2(totalDrop * componentWeight('observation'));
  const radarAdjustment = -round2(totalDrop * componentWeight('radar'));
  const nowcastAdjustment = -round2(totalDrop * componentWeight('nowcast'));
  const regimeAdjustment = regime === 'CLEAR_STABLE' ? -round2(totalDrop * componentWeight('cloud')) : 0;

  const attributedDrop = Math.abs(observationAdjustment) + Math.abs(radarAdjustment) + Math.abs(nowcastAdjustment) + Math.abs(regimeAdjustment);
  const unaccounted = totalDrop - attributedDrop;

  const floor = weightedProbability * 0.02; // mai sotto il 2% del valore di ensemble
  const calibratedProbability = clamp(Math.max(weightedProbability - totalDrop, wetFloor), floor, 100);
  const wetAdjustment = round2(Math.max(0, calibratedProbability - (weightedProbability - totalDrop)));

  // Accumulo: ridotto con la stessa soppressione (coerente con la probabilita').
  const amountBase = Number.isFinite(amountStats?.median) ? amountStats.median : amountStats?.mean;
  const amountCalibrated = Number.isFinite(amountBase)
    ? round2(Math.max(0, amountBase * (1 - drySuppression)))
    : null;

  return {
    rawProbability: round2(rawProbability),
    weightedProbability: round2(weightedProbability),
    dryScore: round2(dry),
    drySuppression: Math.round(drySuppression * 1000) / 1000,
    wetEvidence: Math.round(wetEvidence * 1000) / 1000,
    wetAdjustment,
    horizonWeight,
    convectiveDamp,
    observationAdjustment,
    radarAdjustment,
    nowcastAdjustment,
    regimeAdjustment,
    unattributedAdjustment: round2(-unaccounted),
    calibratedProbability: round2(calibratedProbability),
    finalProbability: round2(calibratedProbability),
    amountCalibrated,
    radarState: currentState.radarState ?? 'unavailable',
    nowcastState: currentState.nowcastState ?? 'unavailable',
    reason: buildEvidenceExplanation(currentState.dryComponents, { drySuppression, wetEvidence }),
  };
}
