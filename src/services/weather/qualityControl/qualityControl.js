// Quality Control: scarta valori fisicamente impossibili, misura la
// disponibilita' per variabile e assegna un punteggio di qualita' a ogni fonte.
// Non elimina mai una fonte per un singolo valore: la rende solo meno pesante.

import { VARIABLES } from '../sources/weatherSources.js';

const RANGES = {
  [VARIABLES.TEMPERATURE]: [-90, 60],
  [VARIABLES.APPARENT_TEMPERATURE]: [-100, 70],
  [VARIABLES.HUMIDITY]: [0, 100],
  [VARIABLES.DEW_POINT]: [-100, 50],
  [VARIABLES.PRECIPITATION]: [0, 800],
  [VARIABLES.PRECIPITATION_PROBABILITY]: [0, 100],
  [VARIABLES.RAIN]: [0, 800],
  [VARIABLES.SHOWERS]: [0, 800],
  [VARIABLES.SNOWFALL]: [0, 2000],
  [VARIABLES.WEATHER_CODE]: [0, 99],
  [VARIABLES.PRESSURE]: [800, 1100],
  [VARIABLES.CLOUD_COVER]: [0, 100],
  [VARIABLES.VISIBILITY]: [0, 200000],
  [VARIABLES.WIND_SPEED]: [0, 600],
  [VARIABLES.WIND_DIRECTION]: [0, 360],
  [VARIABLES.WIND_GUSTS]: [0, 800],
  [VARIABLES.UV_INDEX]: [0, 40],
  [VARIABLES.CAPE]: [0, 20000],
  [VARIABLES.FREEZING_LEVEL]: [-500, 7000],
  [VARIABLES.LIGHTNING]: [0, 100],
};

export function isValidValue(variable, value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return false;
  const range = RANGES[variable];
  if (!range) return true;
  return value >= range[0] && value <= range[1];
}

function availabilityOf(series) {
  if (!Array.isArray(series)) return 0;
  if (series.length === 0) return 0;
  const valid = series.filter((v) => Number.isFinite(v)).length;
  return valid / series.length;
}

/**
 * Applica il QC a una fonte normalizzata.
 * @returns {object} fonte con `values` puliti, `availability` per variabile e `quality`.
 */
export function qcSource(source) {
  const cleaned = {};
  const availability = {};
  let availabilitySum = 0;
  let variableCount = 0;

  for (const [variable, series] of Object.entries(source.values || {})) {
    if (!Array.isArray(series)) {
      cleaned[variable] = null;
      availability[variable] = 0;
      continue;
    }
    let rejected = 0;
    const out = series.map((v) => {
      if (v === null || v === undefined) return null;
      if (!isValidValue(variable, v)) {
        rejected += 1;
        return null;
      }
      return v;
    });
    cleaned[variable] = out;
    const av = availabilityOf(out);
    availability[variable] = av;
    availabilitySum += av;
    variableCount += 1;
    if (rejected > 0) availability[`${variable}__rejected`] = rejected;
  }

  const overall = variableCount > 0 ? availabilitySum / variableCount : 0;
  return {
    ...source,
    values: cleaned,
    availability,
    quality: Math.round((source.reliability || 0.5) * overall * 1000) / 1000,
  };
}

/** Esegue il QC su tutte le fonti normalizzate. */
export function runQualityControl(normalized) {
  const sources = {};
  let available = 0;
  let used = 0;

  for (const [id, source] of Object.entries(normalized?.sources || {})) {
    const qc = qcSource(source);
    sources[id] = qc;
    if (qc.hasAny) {
      used += 1;
      if (qc.quality > 0) available += 1;
    }
  }

  return {
    times: normalized?.times || [],
    sources,
    availableSourceCount: available,
    usedSourceCount: used,
  };
}
