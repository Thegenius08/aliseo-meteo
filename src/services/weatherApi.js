import { processMultiModelPayload } from './statisticalEngine.js';

const GEOCODING_BASE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_QUALITY_BASE_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

// Modelli effettivi da richiedere all'API Open-Meteo (19 modelli reali core).
// Le 2 Stime Italia derivate sono miscele calcolate in statisticalEngine.js
// da modelli gia' richiesti: nessun ente aggiuntivo viene interrogato.
// ItaliaMeteo ARPAE copre solo l'Italia: altrove le sue chiavi mancano e il motore lo ignora da solo.
const API_MODELS = [
  'ecmwf_ifs025',               // ECMWF IFS 0.25° (EU)
  'ecmwf_aifs025',              // ECMWF AI/ML model (EU)
  'icon_seamless',              // DWD ICON Seamless (DE)
  'icon_global',                // DWD ICON Global (DE)
  'icon_eu',                    // DWD ICON EU (DE)
  'icon_d2',                    // DWD ICON D2 alta risoluzione (DE)
  'italia_meteo_arpae_icon_2i', // ItaliaMeteo ARPAE ICON 2I 2km (IT, solo Italia)
  'gfs_seamless',               // NOAA GFS Seamless (US)
  'gfs_global',                 // NOAA GFS Global (US)
  'meteofrance_seamless',       // Météo-France Seamless (FR)
  'meteofrance_arpege_world',   // Météo-France ARPEGE World (FR)
  'gem_seamless',               // Environment Canada GEM Seamless (CA)
  'gem_global',                 // Environment Canada GEM Global (CA)
  'cma_grapes_global',          // CMA GRAPES Global (CN)
  'knmi_harmonie_arome_europe', // KNMI Harmonie AROME Europe (NL)
  'dmi_seamless',               // DMI Harmonie Seamless (DK)
  'jma_seamless',               // JMA Seamless (JP)
  'metno_seamless',             // Met Norway Seamless (NO)
  'ukmo_seamless',              // UK Met Office Seamless (GB)
];



// Default fallback cities
export const DEFAULT_CITIES = [
  { id: 3169070, name: 'Roma', admin1: 'Lazio', country: 'Italia', country_code: 'IT', latitude: 41.8919, longitude: 12.5113, timezone: 'Europe/Rome' },
  { id: 3173435, name: 'Milano', admin1: 'Lombardia', country: 'Italia', country_code: 'IT', latitude: 45.4643, longitude: 9.1895, timezone: 'Europe/Rome' },
  { id: 3172394, name: 'Napoli', admin1: 'Campania', country: 'Italia', country_code: 'IT', latitude: 40.8518, longitude: 14.2681, timezone: 'Europe/Rome' },
  { id: 3176959, name: 'Firenze', admin1: 'Toscana', country: 'Italia', country_code: 'IT', latitude: 43.7696, longitude: 11.2558, timezone: 'Europe/Rome' },
  { id: 3164603, name: 'Venezia', admin1: 'Veneto', country: 'Italia', country_code: 'IT', latitude: 45.4408, longitude: 12.3155, timezone: 'Europe/Rome' },
  { id: 3175395, name: 'Palermo', admin1: 'Sicilia', country: 'Italia', country_code: 'IT', latitude: 38.1157, longitude: 13.3615, timezone: 'Europe/Rome' },
  { id: 3165524, name: 'Torino', admin1: 'Piemonte', country: 'Italia', country_code: 'IT', latitude: 45.0703, longitude: 7.6869, timezone: 'Europe/Rome' },
  { id: 3181928, name: 'Bologna', admin1: 'Emilia-Romagna', country: 'Italia', country_code: 'IT', latitude: 44.4949, longitude: 11.3426, timezone: 'Europe/Rome' },
  { id: 2988507, name: 'Parigi', admin1: 'Île-de-France', country: 'Francia', country_code: 'FR', latitude: 48.8566, longitude: 2.3522, timezone: 'Europe/Paris' },
  { id: 2643743, name: 'Londra', admin1: 'Inghilterra', country: 'Regno Unito', country_code: 'GB', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London' },
  { id: 5128581, name: 'New York', admin1: 'New York', country: 'Stati Uniti', country_code: 'US', latitude: 40.7128, longitude: -74.0060, timezone: 'America/New_York' },
  { id: 1850147, name: 'Tokyo', admin1: 'Tokyo', country: 'Giappone', country_code: 'JP', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
];

/**
 * Cerca città o località nel mondo
 */
export async function searchLocations(query, language = 'it') {
  if (!query || query.trim().length < 2) return [];

  try {
    const url = `${GEOCODING_BASE_URL}?name=${encodeURIComponent(query.trim())}&count=8&language=${language}&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Geocoding error: ${res.statusText}`);
    
    const data = await res.json();
    if (!data.results || data.results.length === 0) return [];

    return data.results.map(item => {
      const parts = [item.name];
      if (item.admin1 && item.admin1 !== item.name) parts.push(item.admin1);
      if (item.country) parts.push(item.country);

      return {
        id: item.id || `${item.latitude}_${item.longitude}`,
        name: item.name,
        admin1: item.admin1 || '',
        admin2: item.admin2 || '',
        country: item.country || '',
        country_code: item.country_code || '',
        latitude: item.latitude,
        longitude: item.longitude,
        elevation: item.elevation,
        timezone: item.timezone || 'auto',
        label: parts.join(', ')
      };
    });
  } catch (err) {
    console.error('Errore durante la ricerca della località:', err);
    return [];
  }
}

/**
 * Reverse geocoding da coordinate GPS
 */
export async function reverseGeocode(latitude, longitude) {
  try {
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=it`);
    if (res.ok) {
      const data = await res.json();
      const name = data.city || data.locality || data.principalSubdivision || 'Posizione Attuale';
      return {
        id: `gps_${latitude}_${longitude}`,
        name,
        admin1: data.principalSubdivision || '',
        country: data.countryName || '',
        country_code: data.countryCode || '',
        latitude,
        longitude,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
        label: `${name}, ${data.countryName || ''}`
      };
    }
  } catch (e) {
    console.warn('Reverse geocoding fallback to coords:', e);
  }

  return {
    id: `gps_${latitude}_${longitude}`,
    name: 'La Mia Posizione',
    admin1: '',
    country: '',
    country_code: '',
    latitude,
    longitude,
    timezone: 'auto',
    label: `GPS (${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°)`
  };
}

/**
 * Parser JSON tollerante: Open-Meteo a volte restituisce `nan` (non valido in
 * JSON) per latitude/longitude quando alcuni modelli non coprono la posizione.
 * Senza questo, `res.json()` lancia e intere richieste multi-modello vengono perse.
 */
export function parseTolerantJson(text) {
  const cleaned = String(text)
    .replace(/:\s*(-?nan|NaN|-?Infinity)\b/g, ':null')
    .replace(/,\s*(-?nan|NaN|-?Infinity)\b/g, ',null')
    .replace(/\[\s*(-?nan|NaN|-?Infinity)\b/g, '[null');
  return JSON.parse(cleaned);
}

/**
 * fetch con timeout REALE (abort della richiesta, non solo Promise.race).
 * AbortSignal.timeout dove disponibile; fallback AbortController+timer per
 * i browser piu' vecchi (Safari < 16) che non lo espongono.
 */
export async function fetchWithTimeout(url, timeoutMs = 8000) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  }
  if (typeof AbortController === 'undefined') return fetch(url);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch { /* gia' annullato */ }
  }, timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** GET + status check + parsing tollerante. */
async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return parseTolerantJson(await res.text());
}

/**
 * Recupera le previsioni multi-modello (fonti core).
 */
export async function fetchMultiModelForecast(latitude, longitude, timezone = 'auto', options = {}) {
  const countryCode = options.country_code ?? options.countryCode ?? null;
  try {
    const models = eligibleModelIds(latitude, longitude, API_MODELS);
    const modelsParam = models.join(',');
    const hourlyParams = [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'rain',
      'showers',
      'snowfall',
      'weather_code',
      'pressure_msl',
      'surface_pressure',
      'cloud_cover',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
      'uv_index',
      'cape',
      'freezing_level_height',
      'visibility'
    ].join(',');

    const dailyParams = [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'rain_sum',
      'showers_sum',
      'snowfall_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'sunrise',
      'sunset',
      'uv_index_max'
    ].join(',');

    const currentParams = [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'weather_code',
      'pressure_msl',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m'
    ].join(',');

    const url = `${WEATHER_BASE_URL}?latitude=${latitude}&longitude=${longitude}&models=${modelsParam}&hourly=${hourlyParams}&daily=${dailyParams}&current=${currentParams}&timezone=${encodeURIComponent(timezone)}&forecast_days=10`;

    const rawData = await fetchJson(url, options.signal ? { signal: options.signal } : undefined);
    return processMultiModelPayload(rawData, { location: { latitude, longitude, country_code: countryCode } });
  } catch (err) {
    console.error('Errore durante il recupero delle previsioni multi-modello:', err);
    throw err;
  }
}

// =========================================================================
// MOTORE AVANZATO — fetch best-effort delle fonti estese (~40 modelli reali)
// =========================================================================
// Richiesta SEPARATA e opzionale: se una fonte/il fetch falliscono, il motore
// avanzato continua con le fonti core. Variabili ridotte per contenere peso e
// stabilita' (le regionali non supportano tutte le variabili).

import { extendedModelIds } from './weather/sources/weatherSources.js';
import { eligibleModelIds } from './weather/weighting/geographicWeights.js';

const EXTENDED_HOURLY = [
  'temperature_2m',
  'relative_humidity_2m',
  'precipitation',
  'precipitation_probability',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'pressure_msl',
  'snowfall',
].join(',');

const EXTENDED_DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
].join(',');

const EXTENDED_CURRENT = [
  'temperature_2m',
  'relative_humidity_2m',
  'precipitation',
  'weather_code',
  'pressure_msl',
  'wind_speed_10m',
  'wind_gusts_10m',
  'cloud_cover',
].join(',');

/**
 * Recupera le fonti estese in un'unica richiesta Open-Meteo.
 * Best-effort: ritorna null (mai throw bloccante) se non disponibile.
 */
export async function fetchExtendedForecast(latitude, longitude, timezone = 'auto', options = {}) {
  const requested = options.models || extendedModelIds();
  const models = eligibleModelIds(latitude, longitude, requested);
  if (!models || models.length === 0) return null;
  const forecastDays = options.forecastDays ?? 3;
  const timeoutMs = options.timeoutMs ?? 9000;
  const url = `${WEATHER_BASE_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&models=${models.join(',')}&hourly=${EXTENDED_HOURLY}&daily=${EXTENDED_DAILY}` +
    `&current=${EXTENDED_CURRENT}&timezone=${encodeURIComponent(timezone)}&forecast_days=${forecastDays}`;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  try {
    const res = await Promise.race([
      fetch(url, controller ? { signal: controller.signal } : undefined),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { controller?.abort(); } catch { /* gia' annullato */ }
          reject(new Error('extended forecast timeout'));
        }, timeoutMs);
      }),
    ]);
    if (!res.ok) return null;
    return parseTolerantJson(await res.text());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const MINUTELY_VARS = ['temperature_2m', 'precipitation', 'weather_code'].join(',');

/**
 * Serie a 15 minuti per il nowcast di precisione (quando piove/nevica al minuto).
 * Nativa su ICON-D2/AROME in Europa e HRRR in Nord America, interpolata altrove.
 * Richiesta SEPARATA dal forecast principale: se fallisce (modello non supportato),
 * torna null e l'app usa la precisione oraria — mai un errore bloccante.
 */
export async function fetchMinutely15(latitude, longitude, timezone = 'auto') {
  const base = `${WEATHER_BASE_URL}?latitude=${latitude}&longitude=${longitude}` +
    `&minutely_15=${MINUTELY_VARS}&forecast_minutely_15=96&past_minutely_15=4` +
    `&timezone=${encodeURIComponent(timezone)}&forecast_days=3`;

  // 1. Tentativo multi-modello (stesse fonti del consenso, solo eleggibili
  // per questa posizione: niente modelli regionali fuori copertura)
  try {
    const models = eligibleModelIds(latitude, longitude, API_MODELS);
    const res = await fetchWithTimeout(`${base}&models=${models.join(',')}`, 8000);
    if (res.ok) return parseTolerantJson(await res.text());
  } catch (e) {
    console.warn('Minutely15 multi-modello non riuscito, provo best-match:', e?.message || e);
  }

  // 2. Fallback best-match (serie singola di consenso automatico)
  try {
    const res = await fetchWithTimeout(base, 8000);
    if (res.ok) return parseTolerantJson(await res.text());
  } catch (e) {
    console.warn('Minutely15 non disponibile:', e?.message || e);
  }
  return null;
}

/**
 * Recupera la qualità dell'aria
 */
export async function fetchAirQuality(latitude, longitude, timezone = 'auto') {
  try {
    const url = `${AIR_QUALITY_BASE_URL}?latitude=${latitude}&longitude=${longitude}&current=european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&timezone=${encodeURIComponent(timezone)}`;
    const res = await fetchWithTimeout(url, 8000);
    if (!res.ok) return null;
    const data = parseTolerantJson(await res.text());
    return data.current || null;
  } catch (err) {
    console.warn('Errore recupero qualità aria:', err);
    return null;
  }
}

// =========================================================================
// GESTIONE PERSISTENZA: Località Attiva, Zone Recenti, Preferiti e Auto-GPS
// Tutte le letture/scritture passano dal modulo centrale storage.js:
// stesse chiavi di sempre (nessuna perdita dati), validazione e default sicuri.
// =========================================================================
import { KEYS, readBool, writeBool, readJSON, writeJSON, removeKey } from './storage.js';

export function isAlertsEnabled() {
  return readBool(KEYS.ALERTS_ENABLED, false);
}

export function setAlertsEnabled(enabled) {
  writeBool(KEYS.ALERTS_ENABLED, !!enabled);
}

// NB: le allerte NON arrivano da Open-Meteo (non espone un endpoint allerte:
// il vecchio fetchWeatherAlerts con &alerts=true è stato rimosso). Sono
// calcolate dal motore locale in weatherAlerts.js, senza chiamate extra.

export function isAutoGpsEnabled() {
  return readBool(KEYS.AUTO_GPS, false);
}

export function setAutoGpsEnabled(enabled) {
  writeBool(KEYS.AUTO_GPS, !!enabled);
}

function getCurrentGpsPositionOnce(options) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const err = new Error('Geolocalizzazione non supportata dal dispositivo');
      err.code = 0;
      return reject(err);
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

// maximumAge: 0 obbligatorio: le coordinate alimentano il reverse geocoding
// BigDataCloud, la cui policy gratuita richiede la posizione corrente,
// non una posizione in cache del browser.
export async function getCurrentGpsPosition(options = { timeout: 12000, enableHighAccuracy: false, maximumAge: 0 }) {
  try {
    return await getCurrentGpsPositionOnce(options);
  } catch (err) {
    // Timeout al primo fix (classico su iOS): un solo retry più lungo prima di mollare
    if (err && err.code === 3) {
      return getCurrentGpsPositionOnce({ ...options, timeout: 25000, maximumAge: 0 });
    }
    throw err;
  }
}

let lastGpsError = null;
export function getLastGpsError() {
  return lastGpsError;
}

export async function fetchCurrentGpsLocation(silently = false) {
  lastGpsError = null;
  try {
    const pos = await getCurrentGpsPosition();
    const loc = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
    loc.isGps = true;
    setAutoGpsEnabled(true);
    saveActiveLocation(loc);
    return loc;
  } catch (err) {
    lastGpsError = err;
    if (!silently) console.warn('Impossibile ottenere la posizione GPS:', err);
    if (err.code === 1) {
      // Codice 1 = Permesso negato dall'utente
      setAutoGpsEnabled(false);
    }
    return null;
  }
}

export const isValidLocation = (v) =>
  !!v && typeof v.name === 'string'
  && Number.isFinite(v.latitude) && v.latitude >= -90 && v.latitude <= 90
  && Number.isFinite(v.longitude) && v.longitude >= -180 && v.longitude <= 180;

const isValidLocationList = (v) => Array.isArray(v) && v.every(isValidLocation);

export function getSavedActiveLocation() {
  // Ultima città visualizzata (== città principale selezionata): Roma se assente/corrotta
  const saved = readJSON(KEYS.ACTIVE_LOCATION, null, isValidLocation);
  return saved || DEFAULT_CITIES[0];
}

export function saveActiveLocation(loc) {
  if (!isValidLocation(loc)) return;
  writeJSON(KEYS.ACTIVE_LOCATION, loc);
  addRecentLocation(loc);
}

export function getRecentLocations() {
  const stored = readJSON(KEYS.RECENT_LOCATIONS, null, isValidLocationList);
  return stored || DEFAULT_CITIES.slice(0, 4);
}

/**
 * Stessa localita'? Confronto UNICO e coerente per preferiti/recenti/selezione:
 * stesso ID (se entrambi presenti) oppure coordinate entro ~1 km. Prima
 * isCurrentFavorite usava ID+coordinate ma rimozione/aggiunta solo l'ID:
 * un preferito GPS (ID diverso, stesse coordinate) risultava attivo ma non
 * si poteva rimuovere col cuore e poteva duplicarsi.
 */
export function isSameLocation(a, b) {
  if (!a || !b) return false;
  if (a.id != null && b.id != null && a.id === b.id) return true;
  return Number.isFinite(a.latitude) && Number.isFinite(b.latitude)
    && Number.isFinite(a.longitude) && Number.isFinite(b.longitude)
    && Math.abs(a.latitude - b.latitude) < 0.01
    && Math.abs(a.longitude - b.longitude) < 0.01;
}

export function addRecentLocation(loc) {
  if (!isValidLocation(loc)) return;
  const recents = getRecentLocations();
  const filtered = recents.filter((r) => !isSameLocation(r, loc));
  writeJSON(KEYS.RECENT_LOCATIONS, [loc, ...filtered].slice(0, 8));
}

export function clearRecentLocations() {
  removeKey(KEYS.RECENT_LOCATIONS);
}

export function getStoredFavorites() {
  const stored = readJSON(KEYS.FAVORITES, null, isValidLocationList);
  return stored || DEFAULT_CITIES.slice(0, 4);
}

export function saveStoredFavorites(favs) {
  if (!Array.isArray(favs)) return;
  writeJSON(KEYS.FAVORITES, favs);
}
