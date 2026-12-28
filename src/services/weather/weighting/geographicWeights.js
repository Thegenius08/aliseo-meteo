// Pesatura GEOGRAFICA continua.
//
// Il peso di una fonte non e' mai fisso: dipende dalla posizione reale
// dell'utente tramite una funzione continua sulla distanza dalle aree di
// copertura, piu' un boost per le fonti ottimizzate proprio su quella regione.
// Niente regola binaria "Italia / non Italia".

import { getSource } from '../sources/weatherSources.js';

const KM_PER_DEG = 111.32;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/** Distanza approssimata (equirettangolare) in km. */
export function distanceKm(lat1, lon1, lat2, lon2) {
  const meanLat = toRadians((lat1 + lat2) / 2);
  const dLat = (lat2 - lat1) * KM_PER_DEG;
  let dLonDeg = lon2 - lon1;
  dLonDeg = ((dLonDeg + 540) % 360) - 180; // wrap antimeridiano
  const dLon = dLonDeg * KM_PER_DEG * Math.cos(meanLat);
  return Math.sqrt(dLat * dLat + dLon * dLon);
}

/** Distanza del punto dal bbox di copertura (0 se dentro). */
export function bboxDistanceKm(coverage, lat, lon) {
  if (!coverage || coverage.type === 'global') return 0;
  const clampedLat = Math.min(Math.max(lat, coverage.minLat), coverage.maxLat);
  const clampedLon = Math.min(Math.max(lon, coverage.minLon), coverage.maxLon);
  return distanceKm(lat, lon, clampedLat, clampedLon);
}

/**
 * Affinita' di copertura 0..1: 1 dentro l'area, decade con la distanza.
 * La scala (km) e' configurabile: aree piccole decadono piu' in fretta.
 */
export function coverageAffinity(coverage, lat, lon, scaleKm = 600) {
  if (!coverage || coverage.type === 'global') return 1;
  const d = bboxDistanceKm(coverage, lat, lon);
  if (d <= 0) return 1;
  return Math.exp(-d / Math.max(1, scaleKm));
}

/** Raggio di scala della regione (meta' diagonale del bbox), minimo 500 km. */
function regionScaleKm(coverage) {
  if (!coverage || coverage.type === 'global') return 600;
  const diagonal = distanceKm(coverage.minLat, coverage.minLon, coverage.maxLat, coverage.maxLon);
  return Math.max(500, diagonal / 2);
}

/** Boost regionale continuo: massimo al centro della regione, cala con la distanza. */
export function regionalAffinity(source, lat, lon) {
  const coverage = source?.coverage;
  if (!coverage || coverage.type === 'global') return 1;
  const d = distanceKm(lat, lon, coverage.centerLat, coverage.centerLon);
  return 1 + 0.25 * Math.exp(-d / regionScaleKm(coverage));
}

/** Peso geografico finale di una fonte per la posizione data. */
export function geographicWeight(source, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 1;
  const affinity = coverageAffinity(source.coverage, lat, lon, source.resolution ? Math.max(400, source.resolution * 60) : 600);
  return affinity * regionalAffinity(source, lat, lon);
}

/** Spiegazione leggibile del peso geografico (per la dashboard debug). */
export function describeGeographicWeight(source, lat, lon) {
  const geo = geographicWeight(source, lat, lon);
  if (geo >= 1.1) return 'regione ottimale';
  if (geo >= 0.9) return 'copertura piena';
  if (geo >= 0.3) return 'copertura parziale';
  if (geo > 0.01) return 'copertura marginale';
  return 'fuori copertura';
}

// =========================================================================
// PESATURA TERRITORIALE a priorità (richiesta utente)
// =========================================================================
// Oltre alla distanza continua, diamo un vantaggio NETTO alle fonti del
// territorio dell'utente: stessa nazione > stesso continente > modelli globali
// > regioni lontane. Moltiplicatori configurabili.

export const TERRITORIAL_TIERS = {
  local: 4.0,        // stessa nazione dell'utente: priorità assoluta
  continental: 1.6,  // stesso continente (es. Europa per un utente italiano)
  near: 1.25,        // paese diverso ma vicino (< ~900 km)
  global: 1.0,       // modelli globali (affidabili ma non locali)
  remote: 0.5,       // altre regioni/continenti
};

// Provider -> paese/area di origine (coerente con il registry).
const SOURCE_COUNTRY = {
  ECMWF: 'EU',
  DWD: 'DE',
  NOAA: 'US',
  'Meteo-France': 'FR',
  CMC: 'CA',
  JMA: 'JP',
  'UK Met Office': 'GB',
  KNMI: 'NL',
  DMI: 'DK',
  'MET Norway': 'NO',
  MeteoSwiss: 'CH',
  'GeoSphere Austria': 'AT',
  CHMI: 'CZ',
  'ItaliaMeteo/ARPAE': 'IT',
  'Stima Italia (derivata)': 'IT',
  CMA: 'CN',
  'Open-Meteo': 'GLOBAL',
  'Open-Meteo Ensemble': 'GLOBAL',
  'Open-Meteo Satellite': 'GLOBAL',
  'Open-Meteo / ECMWF ERA5': 'EU',
  'Open-Meteo / Copernicus CAMS': 'GLOBAL',
  RainViewer: 'GLOBAL',
};

const CONTINENTS = {
  europe: ['IT', 'FR', 'DE', 'GB', 'IE', 'ES', 'PT', 'CH', 'AT', 'NL', 'BE', 'DK', 'NO', 'SE', 'FI', 'PL', 'CZ', 'GR', 'EU'],
  north_america: ['US', 'CA', 'MX'],
  asia: ['JP', 'KR', 'CN'],
  oceania: ['AU', 'NZ'],
};

// BBox nazionali per dedurre il paese dell'utente dalle sole coordinate.
const HOME_BBOXES = [
  ['IT', 36, 47.5, 6, 19],
  ['CH', 45.8, 47.9, 5.9, 10.5],
  ['AT', 46.3, 49.1, 9.5, 17.2],
  ['NL', 50.7, 53.6, 3.3, 7.3],
  ['BE', 49.5, 51.5, 2.5, 6.4],
  ['DK', 54.5, 57.8, 8, 15.2],
  ['GB', 49.8, 59, -8.6, 1.8],
  ['IE', 51.4, 55.4, -10.5, -5.9],
  ['PT', 36.9, 42.2, -9.6, -6.2],
  ['ES', 35.9, 43.8, -9.3, 4.3],
  ['FR', 41, 51.5, -5.5, 9.6],
  ['DE', 47.2, 55.1, 5.8, 15.1],
  ['PL', 49, 54.9, 14.1, 24.2],
  ['CZ', 48.5, 51.1, 12.1, 18.9],
  ['SE', 55.3, 69.1, 10.9, 24.2],
  ['NO', 57.9, 71.2, 4.6, 31.1],
  ['FI', 59.8, 70.1, 20.5, 31.6],
  ['GR', 34.8, 41.8, 19.3, 29.6],
  ['US', 24, 50, -125, -66],
  ['CA', 41, 70, -141, -52],
  ['JP', 30, 46, 129, 146],
  ['KR', 33, 39, 124, 132],
  ['CN', 18, 54, 73, 135],
  ['AU', -45, -10, 110, 155],
  ['NZ', -48, -34, 165, 179],
];

function normalizeCountry(code) {
  return typeof code === 'string' && code ? code.toUpperCase() : null;
}

/** Paese della fonte (dal provider; fallback al registry tramite id). */
export function sourceCountry(source) {
  const provider = source?.provider || getSource(source?.id)?.provider;
  return SOURCE_COUNTRY[provider] || 'GLOBAL';
}

/** Continente di un codice paese. */
export function continentOf(code) {
  for (const [continent, codes] of Object.entries(CONTINENTS)) {
    if (codes.includes(code)) return continent;
  }
  return code === 'GLOBAL' ? 'global' : 'other';
}

/** Paese dell'utente: dal country_code se presente, altrimenti dedotto dal bbox. */
export function homeCountry(location) {
  const fromCode = normalizeCountry(location?.country_code);
  if (fromCode) return fromCode;
  const lat = Number(location?.latitude);
  const lon = Number(location?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'GLOBAL';
  for (const [code, minLat, maxLat, minLon, maxLon] of HOME_BBOXES) {
    if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon) return code;
  }
  return 'GLOBAL';
}

/** Livello territoriale di una fonte rispetto all'utente. */
export function territorialTier(source, location) {
  const home = homeCountry(location);
  const code = sourceCountry(source);
  if (!home || home === 'GLOBAL') return code === 'GLOBAL' ? 'global' : 'global';
  if (code !== 'GLOBAL' && code === home) return 'local';
  const sameContinent = code !== 'GLOBAL'
    && continentOf(code) === continentOf(home)
    && continentOf(home) !== 'other';
  if (sameContinent) return 'continental';
  if (code === 'GLOBAL' || source?.coverage?.type === 'global') return 'global';
  const lat = Number(location?.latitude);
  const lon = Number(location?.longitude);
  if (source?.coverage && source.coverage.type !== 'global' && Number.isFinite(lat) && Number.isFinite(lon)) {
    if (bboxDistanceKm(source.coverage, lat, lon) < 900) return 'near';
  }
  return 'remote';
}

/** Peso territoriale (priorità per nazione/continente). */
export function territorialWeight(source, location) {
  const tier = territorialTier(source, location);
  return TERRITORIAL_TIERS[tier] ?? 1;
}

/** Etichetta leggibile del livello territoriale (dashboard). */
export function describeTerritorialWeight(source, location) {
  const tier = territorialTier(source, location);
  const labels = {
    local: 'stessa nazione',
    continental: 'stesso continente',
    global: 'modello globale',
    near: 'paese vicino',
    remote: 'regione lontana',
  };
  return labels[tier] || tier;
}

/**
 * Fonti realmente APPLICABILI alla posizione (ELEGIBLE): copertura globale o
 * area di copertura raggiunta. Serve a NON richiedere modelli fuori dominio.
 */
export function eligibleModelIds(lat, lon, ids, threshold = 0.05) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return ids.slice();
  return ids.filter((id) => {
    const source = getSource(id);
    if (!source) return true;
    if (source.coverage?.type === 'global') return true;
    return coverageAffinity(source.coverage, Number(lat), Number(lon), 600) > threshold;
  });
}

export function isSourceEligible(source, lat, lon, threshold = 0.05) {
  if (!source) return false;
  if (source.coverage?.type === 'global') return true;
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return true;
  return coverageAffinity(source.coverage, Number(lat), Number(lon), 600) > threshold;
}
