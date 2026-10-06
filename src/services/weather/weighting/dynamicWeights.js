// Pesatura DINAMICA multi-fattore.
//
// finalWeight = baseWeight
//   * geographicWeight     (posizione reale, funzione continua)
//   * resolutionWeight     (risoluzione, con rendimenti decrescenti)
//   * skillScore           (performance storiche reali, o prior)
//   * recencyWeight        (freschezza del dato)
//   * availabilityWeight   (quanto dato utile ha la fonte per quella variabile)
//   * variableSkill        (specializzazione per variabile)
//   * temporalWeight       (orizzonte di previsione)
//
// I pesi finali vengono normalizzati a somma 1 per ogni variabile.

import { geographicWeight, describeGeographicWeight, territorialWeight, describeTerritorialWeight } from './geographicWeights.js';
import { temporalWeight } from './temporalWeights.js';
import { variableSkill } from './variableWeights.js';

const REFERENCE_RESOLUTION_KM = 25;

/** Risoluzione -> peso, temperato per non fidarsi ciecamente del "piu' fine". */
export function resolutionWeight(source) {
  const resolution = Number.isFinite(source?.resolution) ? source.resolution : REFERENCE_RESOLUTION_KM;
  const safe = Math.max(0.5, resolution);
  return 1 + 0.35 * Math.log10(REFERENCE_RESOLUTION_KM / safe + 0.1);
}

export function recencyWeight(source, freshness = 1) {
  if (!Number.isFinite(freshness)) return 1;
  return Math.max(0.2, Math.min(1.2, freshness));
}

// Famiglia/provider di modello: varianti dello stesso provider NON sono del tutto
// indipendenti (ICON Global/Seamless/EU/D2; GFS Global/Seamless; GEM ...). Vengono
// mantenute ma il loro peso e' ridotto con un correlationFactor.
const FAMILY_ALIASES = {
  ecmwf: 'ecmwf', gfs: 'noaa', ncep: 'noaa', icon: 'dwd', dmi: 'dmi', knmi: 'knmi',
  metno: 'metno', meteofrance: 'meteofrance', gem: 'cmc', jma: 'jma', kma: 'kma',
  meteoswiss: 'meteoswiss', geosphere: 'geosphere', chmi: 'chmi', cma: 'cma', bom: 'bom',
  ukmo: 'ukmo', italia: 'italia_meteo',
};

export function familyOf(sourceId) {
  const prefix = String(sourceId).split('_')[0];
  return FAMILY_ALIASES[prefix] || prefix;
}

/** Fattore di correlazione: 1/sqrt(numero di varianti della stessa famiglia). */
export function correlationFactor(sourceId, familyCounts) {
  const count = familyCounts?.[familyOf(sourceId)] || 1;
  return count > 1 ? 1 / Math.sqrt(count) : 1;
}

/**
 * INDIPENDENZA (anti-doppio-conteggio): una fonte DERIVATA (es. 3B Meteo /
 * Aeronautica in Italia) e' una combinazione di modelli GIA' presenti
 * nell'ensemble: non e' un osservatore indipendente in piu'. Il fattore < 1
 * viene applicato alla SUA affidabilita' nel calcolo della confidence, cosi'
 * l'accordo tra fonti correlate non gonfia l'affidabilita' complessiva.
 * NON riduce il peso nel consenso (la dominanza territoriale resta intatta).
 * Se le componenti non sono presenti, la fonte aggiunge informazione -> 1.
 */
export function independenceFactor(source, sources) {
  const base = Array.isArray(source?.derivedFrom) ? source.derivedFrom : null;
  if (!base || base.length === 0) return 1;
  let present = 0;
  for (const id of base) {
    if (sources?.[id]?.hasAny) present += 1;
  }
  if (present === 0) return 1;
  return 1 / Math.sqrt(1 + present);
}

function availabilityWeight(source, variable) {
  const availability = source?.availability;
  if (availability && typeof availability === 'object') {
    const av = availability[variable];
    // Chiave assente = variabile non fornita dalla fonte -> peso 0.
    return Number.isFinite(av) ? av : 0;
  }
  return source?.hasAny ? 1 : 0;
}

function buildReason(source, lat, lon, parts, territorialLabel) {
  const tags = [describeGeographicWeight(source, lat, lon)];
  if (territorialLabel) tags.unshift(territorialLabel);
  if (parts.variableSkill > 1.05) tags.push('specialista');
  if (parts.temporal > 1.1) tags.push('adatta all\u2019orizzonte');
  if (parts.resolution > 1.15) tags.push('alta risoluzione');
  if (parts.availability >= 0.99) tags.push('dato completo');
  else if (parts.availability >= 0.5) tags.push('dato parziale');
  return tags.join(', ');
}

/**
 * Calcola i pesi normalizzati per una variabile.
 * @returns {{weights:Record<string,number>, raw:Record<string,number>, top:Array, reasonById:Record<string,string>}}
 */
export function computeVariableWeights({
  sources,
  variable,
  location,
  horizonHours,
  skill,
} = {}) {
  const lat = Number(location?.latitude);
  const lon = Number(location?.longitude);
  const raw = {};
  const reasonById = {};

  // Conteggio varianti per famiglia (per il correlationFactor).
  const familyCounts = {};
  for (const [id, source] of Object.entries(sources || {})) {
    if (!source?.hasAny) continue;
    const family = familyOf(id);
    familyCounts[family] = (familyCounts[family] || 0) + 1;
  }

  for (const [id, source] of Object.entries(sources || {})) {
    if (!source?.hasAny) continue;
    const base = source.defaultWeight ?? source.reliability ?? 0.5;
    // Peso geografico continuo * priorità territoriale (nazione > continente > globale).
    const geo = geographicWeight(source, lat, lon) * territorialWeight(source, location);
    if (geo <= 0.001) continue;
    const resolution = resolutionWeight(source);
    const availability = availabilityWeight(source, variable);
    if (availability <= 0) continue;
    const skillScore = skill ? skill(id, variable, source.reliability ?? 0.7) : (source.reliability ?? 0.7);
    const vSkill = variableSkill(id, variable);
    const temporal = temporalWeight(source, horizonHours);
    const correlation = correlationFactor(id, familyCounts);

    const weight = base * geo * resolution * skillScore * availability * vSkill * temporal * correlation;
    if (!(weight > 0)) continue;

    raw[id] = weight;
    reasonById[id] = buildReason(source, lat, lon, {
      resolution, availability, variableSkill: vSkill, temporal,
    }, describeTerritorialWeight(source, location));
  }

  const total = Object.values(raw).reduce((s, w) => s + w, 0);
  const weights = {};
  if (total > 0) {
    for (const [id, w] of Object.entries(raw)) weights[id] = w / total;
  }

  const top = Object.entries(weights)
    .map(([id, weight]) => ({ id, weight: Math.round(weight * 10000) / 10000, reason: reasonById[id] }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 8);

  return { weights, raw, top, reasonById };
}

/** Calcola i pesi per piu' variabili in una volta. */
export function computeDynamicWeights({ sources, variables, location, horizonHours, skill } = {}) {
  const byVariable = {};
  for (const variable of variables || []) {
    byVariable[variable] = computeVariableWeights({ sources, variable, location, horizonHours, skill });
  }
  return byVariable;
}
