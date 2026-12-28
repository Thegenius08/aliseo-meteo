// Sintesi delle stime Italia derivate (miscele interne, nessun ente interrogato).
//
// Nel registry esistono come fonti "derived": non hanno un modello Open-Meteo
// proprio ma vengono derivate dai modelli reali che coprono meglio l'Italia
// (ItaliaMeteo 2km, ICON-EU, ECMWF, Météo-France), esattamente come fa il motore
// legacy. Cosi' anche il motore avanzato le usa davvero (prima venivano escluse
// con peso 0) e, con la pesatura territoriale, dominano quando l'utente e' in Italia.

import { SOURCES_BY_ID } from '../sources/weatherSources.js';
import { qcSource } from '../qualityControl/qualityControl.js';

const TEMP_MIX = {
  treb_meteo: [['italia_meteo_arpae_icon_2i', 0.20], ['icon_eu', 0.45], ['ecmwf_ifs025', 0.35]],
  aeronautica_militare: [['italia_meteo_arpae_icon_2i', 0.25], ['icon_eu', 0.45], ['ecmwf_ifs025', 0.30]],
};
const PRECIP_MIX = {
  treb_meteo: [['italia_meteo_arpae_icon_2i', 0.45], ['icon_eu', 0.35], ['ecmwf_ifs025', 0.20]],
  aeronautica_militare: [['italia_meteo_arpae_icon_2i', 0.40], ['icon_eu', 0.45], ['ecmwf_ifs025', 0.15]],
};
const FIELD_MIX = [['icon_eu', 0.55], ['ecmwf_ifs025', 0.45]];

// Componenti reali da cui ogni fonte derivata e' costruita: servono a NON
// contarla come osservatore indipendente (anti-doppio-conteggio).
const DERIVED_FROM = {
  treb_meteo: ['italia_meteo_arpae_icon_2i', 'icon_eu', 'ecmwf_ifs025'],
  aeronautica_militare: ['italia_meteo_arpae_icon_2i', 'icon_eu', 'ecmwf_ifs025'],
};

const VARIABLE_GROUP = {
  temperature: 'temp',
  apparentTemperature: 'temp',
  relativeHumidity: 'temp',
  precipitation: 'precip',
  precipitationProbability: 'precip',
  rain: 'precip',
  showers: 'precip',
  snowfall: 'precip',
  cape: 'precip',
  cloudCover: 'field',
  pressureMsl: 'field',
  windSpeed: 'field',
  windGusts: 'field',
  windDirection: 'field',
  uvIndex: 'field',
  visibility: 'field',
  freezingLevel: 'field',
};

/** Media pesata a un indice tra le serie delle fonti indicate. */
function blendIndex(sources, specs, variable, index) {
  let sum = 0;
  let total = 0;
  for (const [id, weight] of specs) {
    const series = sources[id]?.values?.[variable];
    const value = Array.isArray(series) ? series[index] : null;
    if (Number.isFinite(value)) {
      sum += value * weight;
      total += weight;
    }
  }
  return total > 0 ? sum / total : null;
}

function pickIndex(sources, ids, variable, index) {
  for (const id of ids) {
    const series = sources[id]?.values?.[variable];
    const value = Array.isArray(series) ? series[index] : null;
    if (Number.isFinite(value)) return value;
  }
  return null;
}

function lengthOf(sources) {
  for (const source of Object.values(sources)) {
    for (const series of Object.values(source.values || {})) {
      if (Array.isArray(series)) return series.length;
    }
  }
  return 0;
}

/**
 * Deriva le fonti italiane sintetiche se hanno gli ingredienti disponibili.
 * Modifica `sources` in place aggiungendo valori/availability alle fonti derivate.
 * @returns {string[]} id delle fonti sintetizzate
 */
export function synthesizeDerivedItalian(sources) {
  if (!sources) return [];
  const derivedIds = ['treb_meteo', 'aeronautica_militare'];
  const length = lengthOf(sources);
  if (length === 0) return [];
  const synthesized = [];

  for (const id of derivedIds) {
    const target = SOURCES_BY_ID.get(id);
    const existing = sources[id];
    if (!target || (existing && existing.hasAny)) continue;

    const values = {};
    for (const variable of target.variables) {
      const group = VARIABLE_GROUP[variable];
      if (group === 'temp' || group === 'precip') {
        const mix = group === 'temp' ? TEMP_MIX[id] : PRECIP_MIX[id];
        values[variable] = fillSeries(sources, mix, variable, length);
      } else if (variable === 'weatherCode') {
        values[variable] = fillSeriesPick(sources, ['italia_meteo_arpae_icon_2i', 'icon_eu', 'ecmwf_ifs025'], variable, length);
      } else {
        values[variable] = variable === 'windDirection'
          ? fillDirectionSeries(sources, FIELD_MIX, length)
          : fillSeries(sources, FIELD_MIX, variable, length);
      }
    }

    const hasAny = Object.values(values).some((s) => Array.isArray(s) && s.some((v) => Number.isFinite(v)));
    if (!hasAny) continue;

    const qc = qcSource({
      id,
      values,
      reliability: target.reliability,
      resolution: target.resolution,
      coverage: target.coverage,
      providerType: 'derived',
      modelType: target.modelType,
      defaultWeight: target.defaultWeight,
      variables: target.variables,
      hasAny: true,
      derived: true,
      derivedFrom: DERIVED_FROM[id] || [],
    });
    sources[id] = qc;
    synthesized.push(id);
  }

  return synthesized;
}

function blendDirectionIndex(sources, specs, index) {
  let sx = 0; let sy = 0; let total = 0;
  for (const [id, weight] of specs) {
    const series = sources[id]?.values?.windDirection;
    const value = Array.isArray(series) ? series[index] : null;
    if (Number.isFinite(value) && Number.isFinite(weight) && weight > 0) {
      const rad = (value * Math.PI) / 180;
      sx += Math.cos(rad) * weight; sy += Math.sin(rad) * weight; total += weight;
    }
  }
  if (!total || (Math.abs(sx) < 1e-12 && Math.abs(sy) < 1e-12)) return null;
  return ((Math.atan2(sy, sx) * 180) / Math.PI + 360) % 360;
}
function fillDirectionSeries(sources, mix, length) {
  const out = new Array(length); let any = false;
  for (let i = 0; i < length; i++) {
    const v = blendDirectionIndex(sources, mix, i);
    out[i] = Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
    if (Number.isFinite(out[i])) any = true;
  }
  return any ? out : null;
}
function fillSeries(sources, mix, variable, length) {
  const out = new Array(length);
  let any = false;
  for (let i = 0; i < length; i++) {
    const value = blendIndex(sources, mix, variable, i);
    out[i] = Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
    if (Number.isFinite(out[i])) any = true;
  }
  return any ? out : null;
}

function fillSeriesPick(sources, ids, variable, length) {
  const out = new Array(length);
  let any = false;
  for (let i = 0; i < length; i++) {
    const value = pickIndex(sources, ids, variable, i);
    out[i] = Number.isFinite(value) ? value : null;
    if (Number.isFinite(out[i])) any = true;
  }
  return any ? out : null;
}
