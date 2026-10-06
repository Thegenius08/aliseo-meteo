// Normalizzazione: dal payload grezzo Open-Meteo a serie per-fonte per-variabile.
// Non interpreta ancora nulla: rende solo i dati omogenei e allineati nel tempo,
// riusando i nomi canonici del registry.

import { VARIABLES, MODEL_SOURCES, SOURCES_BY_ID } from '../sources/weatherSources.js';

// Variabile canonica -> campo Open-Meteo.
export const OPEN_METEO_FIELD = {
  [VARIABLES.TEMPERATURE]: 'temperature_2m',
  [VARIABLES.APPARENT_TEMPERATURE]: 'apparent_temperature',
  [VARIABLES.HUMIDITY]: 'relative_humidity_2m',
  [VARIABLES.DEW_POINT]: 'dew_point_2m',
  [VARIABLES.PRECIPITATION]: 'precipitation',
  [VARIABLES.PRECIPITATION_PROBABILITY]: 'precipitation_probability',
  [VARIABLES.RAIN]: 'rain',
  [VARIABLES.SHOWERS]: 'showers',
  [VARIABLES.SNOWFALL]: 'snowfall',
  [VARIABLES.WEATHER_CODE]: 'weather_code',
  [VARIABLES.PRESSURE]: 'pressure_msl',
  [VARIABLES.CLOUD_COVER]: 'cloud_cover',
  [VARIABLES.VISIBILITY]: 'visibility',
  [VARIABLES.WIND_SPEED]: 'wind_speed_10m',
  [VARIABLES.WIND_DIRECTION]: 'wind_direction_10m',
  [VARIABLES.WIND_GUSTS]: 'wind_gusts_10m',
  [VARIABLES.UV_INDEX]: 'uv_index',
  [VARIABLES.CAPE]: 'cape',
  [VARIABLES.FREEZING_LEVEL]: 'freezing_level_height',
  [VARIABLES.LIGHTNING]: 'lightning_potential',
};

// Campi che Open-Meteo restituisce a volte senza suffisso modello.
const UNPREFIXED_OK = new Set([
  'cloud_cover', 'visibility', 'surface_pressure', 'pressure_msl', 'relative_humidity_2m',
]);

function readSeries(hourly, field, modelId) {
  if (!hourly) return null;
  const prefixed = hourly[`${field}_${modelId}`];
  if (Array.isArray(prefixed)) return prefixed;
  if (UNPREFIXED_OK.has(field) && Array.isArray(hourly[field])) return hourly[field];
  return null;
}

/**
 * Normalizza un payload Open-Meteo multi-modello.
 *
 * @param {object} raw payload grezzo (con `hourly.time`)
 * @param {{horizonHours?:number, sourceIds?:string[]}} [options]
 * @returns {{times:string[], sources:object, modelCount:number, variableCount:number}}
 */
export function normalizeOpenMeteoPayload(raw, options = {}) {
  const hourly = raw?.hourly;
  const times = Array.isArray(hourly?.time) ? hourly.time : [];
  const horizon = Math.max(1, Math.round(options.horizonHours ?? (times.length || 1)));
  const limit = Math.min(times.length, horizon);
  const wanted = options.sourceIds ? new Set(options.sourceIds) : null;

  const sources = {};
  let modelCount = 0;

  for (const source of MODEL_SOURCES) {
    if (wanted && !wanted.has(source.id)) continue;
    const modelId = source.openMeteoModel;
    const values = {};
    let hasAny = false;

    for (const variable of source.variables) {
      const field = OPEN_METEO_FIELD[variable];
      if (!field) continue;
      const series = readSeries(hourly, field, modelId);
      if (!series) {
        values[variable] = null;
        continue;
      }
      const sliced = new Array(limit);
      let valid = false;
      for (let i = 0; i < limit; i++) {
        const v = series[i];
        sliced[i] = typeof v === 'number' && Number.isFinite(v) ? v : null;
        if (sliced[i] !== null) valid = true;
      }
      values[variable] = valid ? sliced : null;
      if (valid) hasAny = true;
    }

    sources[source.id] = {
      id: source.id,
      values,
      region: source.region,
      coverage: source.coverage,
      providerType: source.providerType,
      modelType: source.modelType,
      resolution: source.resolution,
      reliability: source.reliability,
      defaultWeight: source.defaultWeight,
      variables: source.variables,
      hasAny,
    };
    if (hasAny) modelCount += 1;
  }

  return {
    times: times.slice(0, limit),
    sources,
    modelCount,
    variableCount: 0,
  };
}

/** Normalizza la serie 15-minuti (nowcast) in una pseudo-fonte osservativa. */
export function normalizeMinutely15(raw, timesFallback = []) {
  const m = raw?.minutely_15;
  if (!m || !Array.isArray(m.time)) return null;
  const limit = m.time.length;
  const source = SOURCES_BY_ID.get('nowcast_minutely15');
  const values = {};
  for (const variable of [VARIABLES.TEMPERATURE, VARIABLES.PRECIPITATION, VARIABLES.WEATHER_CODE, VARIABLES.WIND_GUSTS]) {
    const field = OPEN_METEO_FIELD[variable];
    const series = m[field];
    if (!Array.isArray(series)) {
      values[variable] = null;
      continue;
    }
    const sliced = new Array(limit);
    let valid = false;
    for (let i = 0; i < limit; i++) {
      const v = series[i];
      sliced[i] = typeof v === 'number' && Number.isFinite(v) ? v : null;
      if (sliced[i] !== null) valid = true;
    }
    values[variable] = valid ? sliced : null;
  }
  return {
    id: 'nowcast_minutely15',
    values,
    region: source?.region || 'global',
    coverage: source?.coverage || { type: 'global' },
    providerType: 'nowcast',
    modelType: 'nowcast',
    resolution: source?.resolution ?? 2,
    reliability: source?.reliability ?? 0.74,
    defaultWeight: source?.defaultWeight ?? 0.18,
    variables: source?.variables || [],
    times: m.time.slice(0, limit),
    timesFallback: timesFallback.slice(0, limit),
    // Passo temporale dichiarato: il nowcast e' a 15', NON orario. Il motore
    // avanzato lo esclude dall'ensemble orario (evita il disallineamento
    // 15'-orario) e lo usa solo per stato corrente/radar/calibrazione.
    timeStepMinutes: 15,
    hasAny: Object.values(values).some((v) => Array.isArray(v)),
  };
}
