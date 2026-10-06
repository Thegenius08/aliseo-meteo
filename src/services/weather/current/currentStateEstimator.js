// CurrentStateEstimator: prima di prevedere il futuro, stima lo stato REALE
// attuale combinando osservazioni, nowcast, radar e consenso NWP.
//
// Produce un "dryScore" (0..1) basato su evidenze indipendenti: e' la base per
// riconoscere rapidamente i casi semplici (cielo sereno) senza inventare valori.

import { VARIABLES } from '../sources/weatherSources.js';

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function clamp01(n) {
  return Math.max(0, Math.min(1, n));
}

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function seriesSum(series, slots) {
  if (!Array.isArray(series)) return null;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < Math.min(slots, series.length); i++) {
    if (Number.isFinite(series[i])) { sum += series[i]; count += 1; }
  }
  return count > 0 ? round2(sum) : null;
}

function seriesMax(series, slots) {
  if (!Array.isArray(series)) return null;
  let max = null;
  for (let i = 0; i < Math.min(slots, series.length); i++) {
    if (Number.isFinite(series[i]) && (max === null || series[i] > max)) max = series[i];
  }
  return max;
}

/**
 * @param {object} input
 * @param {object} input.observations osservazioni/analisi correnti (canoniche)
 * @param {object} input.nowcastSource fonte normalizzata `nowcast_minutely15`
 * @param {object} input.radarSignal output di deriveRadarSignal
 * @param {object} input.ensembleAt0 sommari d'ensemble all'indice 0 per variabile
 */
export function estimateCurrentState(input = {}) {
  const observations = input.observations || {};
  const nowcastSource = input.nowcastSource || null;
  const radarSignal = input.radarSignal || null;
  const ensembleAt0 = input.ensembleAt0 || {};

  const temperature = num(observations.temperature) ?? ensembleAt0.temperature?.median ?? null;
  const cloudCover = num(observations.cloudCover) ?? ensembleAt0.cloudCover?.median ?? null;
  const humidity = num(observations.relativeHumidity) ?? ensembleAt0.relativeHumidity?.median ?? null;
  const pressure = num(observations.pressureMsl) ?? ensembleAt0.pressureMsl?.median ?? null;
  const wind = num(observations.windSpeed) ?? ensembleAt0.windSpeed?.median ?? null;
  const gusts = num(observations.windGusts) ?? ensembleAt0.windGusts?.median ?? null;

  const nowSeries = nowcastSource?.values?.[VARIABLES.PRECIPITATION];
  const rainLast30m = seriesSum(nowSeries, 2);
  const rainLast1h = seriesSum(nowSeries, 4);
  const rainLast3h = seriesSum(nowSeries, 12);

  const obsPrecipRaw = num(observations.precipitation);
  const obsPrecip = obsPrecipRaw ?? 0;
  const rainNow = Math.max(obsPrecip, rainLast30m ?? 0);

  const radarDry = radarSignal?.available ? radarSignal.signal === 'no_rain' : null;
  const nowcastMax = seriesMax(nowSeries, 12);
  const nowcastDry = nowcastMax === null ? null : nowcastMax <= 0.05;
  // Osservazione di precipitazione ASSENTE = evidenza non disponibile (null),
  // mai "asciutto": altrimenti il bias verso il secco falsa la probabilita'.
  const obsDry = obsPrecipRaw === null ? null : obsPrecip <= 0.1;
  const cloudDry = Number.isFinite(cloudCover) ? clamp01(1 - cloudCover / 100) : null;

  // Accordo NWP sull'asciutto: 1 = tutti asciutti, 0 = tutti bagnati.
  let nwpDryAgreement = null;
  const prob0 = ensembleAt0.precipitationProbability;
  if (prob0 && Number.isFinite(prob0.mean)) nwpDryAgreement = clamp01(1 - prob0.mean / 100);
  else if (ensembleAt0.precipitation && Number.isFinite(ensembleAt0.precipitation.mean)) {
    nwpDryAgreement = clamp01(1 - ensembleAt0.precipitation.mean / 2);
  }

  const components = [];
  if (cloudDry !== null) components.push({ name: 'cloud', dry: cloudDry, weight: 0.25 });
  if (radarDry !== null) components.push({ name: 'radar', dry: radarDry ? 1 : 0, weight: 0.20 });
  if (nowcastDry !== null) components.push({ name: 'nowcast', dry: nowcastDry ? 1 : 0, weight: 0.20 });
  if (obsDry !== null) components.push({ name: 'observation', dry: obsDry ? 1 : 0, weight: 0.20 });
  if (nwpDryAgreement !== null) components.push({ name: 'nwp', dry: nwpDryAgreement, weight: 0.15 });

  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const dryScore = totalWeight > 0
    ? components.reduce((s, c) => s + c.dry * c.weight, 0) / totalWeight
    : null;
  const observationAgreement = components.length
    ? components.reduce((s, c) => s + c.dry, 0) / components.length
    : null;

  const cape = ensembleAt0.cape?.mean ?? null;
  const stormSignal = (cape ?? 0) >= 1000 || rainNow > 2;

  // Dry score per singola evidenza: null = fonte NON disponibile (mai "dry").
  const dryScores = {
    observation: obsDry === null ? null : (obsDry ? 1 : 0),
    cloud: cloudDry === null ? null : Math.round(cloudDry * 1000) / 1000,
    radar: radarDry === null ? null : (radarDry ? 1 : 0),
    nowcast: nowcastDry === null ? null : (nowcastDry ? 1 : 0),
    model: nwpDryAgreement === null ? null : Math.round(nwpDryAgreement * 1000) / 1000,
  };

  return {
    temperature,
    cloudCover,
    humidity,
    pressure,
    wind,
    windGusts: gusts,
    rainNow: round2(rainNow),
    rainLast30m,
    rainLast1h,
    rainLast3h,
    observationPrecipitation: obsPrecip,
    radarSignal,
    radarState: radarDry === null ? 'unavailable' : (radarDry ? 'dry' : 'wet'),
    radarAvailable: radarDry !== null,
    nowcastState: nowcastDry === null ? 'unavailable' : (nowcastDry ? 'dry' : 'wet'),
    nowcastAvailable: nowcastDry !== null,
    stormSignal: Boolean(stormSignal),
    observationAgreement: observationAgreement === null ? null : Math.round(observationAgreement * 1000) / 1000,
    dryScore: dryScore === null ? null : Math.round(dryScore * 1000) / 1000,
    dryScores,
    dryComponents: components,
  };
}
