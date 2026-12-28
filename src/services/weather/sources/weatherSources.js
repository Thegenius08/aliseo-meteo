// Registry CENTRALIZZATO delle fonti meteo di ATMO.
//
// IMPORTANTE (onesta' dei dati): qui ci sono SOLO fonti reali e verificate.
// I modelli NWP sono ID reali dell'API Open-Meteo (verificati con probe reali su
// coordinate EU/IT/US/JP). Le fonti non-modello (nowcast, osservazioni, aria,
// radar, downscaling, verifica) sono quelle realmente usate o disponibili nel
// progetto. NON vengono inventati endpoint.
//
// `reliability` e' un PRIOR iniziale basato su reputazione del provider e
// risoluzione pubblicata: NON e' una misura di accuratezza dichiarata. Viene
// raffinato dal Model Skill Scoring con dati di verifica reali.

const GLOBAL = { type: 'global' };

function bbox(name, minLat, maxLat, minLon, maxLon) {
  return {
    type: 'bbox',
    name,
    minLat,
    maxLat,
    minLon,
    maxLon,
    centerLat: (minLat + maxLat) / 2,
    centerLon: (minLon + maxLon) / 2,
  };
}

export const REGIONS = {
  global: GLOBAL,
  italy: bbox('italy', 36, 47.5, 6, 19),
  alps: bbox('alps', 43.5, 48.5, 5, 16),
  central_europe: bbox('central_europe', 43, 55, 2, 20),
  france: bbox('france', 41, 51.5, -5.5, 9.6),
  uk_ireland: bbox('uk_ireland', 49, 61, -11, 2),
  iberia: bbox('iberia', 35, 44, -10, 4),
  scandinavia: bbox('scandinavia', 54, 72, 4, 32),
  usa_conus: bbox('usa_conus', 24, 50, -125, -66),
  japan: bbox('japan', 30, 46, 129, 146),
  korea: bbox('korea', 33, 39, 124, 132),
  china: bbox('china', 18, 54, 73, 135),
  australia: bbox('australia', -45, -10, 110, 155),
};

// Variabili canoniche (nomi interni normalizzati).
export const VARIABLES = {
  TEMPERATURE: 'temperature',
  APPARENT_TEMPERATURE: 'apparentTemperature',
  HUMIDITY: 'relativeHumidity',
  DEW_POINT: 'dewPoint',
  PRECIPITATION: 'precipitation',
  PRECIPITATION_PROBABILITY: 'precipitationProbability',
  RAIN: 'rain',
  SHOWERS: 'showers',
  SNOWFALL: 'snowfall',
  WEATHER_CODE: 'weatherCode',
  PRESSURE: 'pressureMsl',
  CLOUD_COVER: 'cloudCover',
  VISIBILITY: 'visibility',
  WIND_SPEED: 'windSpeed',
  WIND_DIRECTION: 'windDirection',
  WIND_GUSTS: 'windGusts',
  UV_INDEX: 'uvIndex',
  CAPE: 'cape',
  FREEZING_LEVEL: 'freezingLevel',
  LIGHTNING: 'lightningPotential',
  AIR_QUALITY: 'europeanAqi',
  RADAR: 'precipitationRadar',
};

const NWP_VARS = [
  VARIABLES.TEMPERATURE,
  VARIABLES.APPARENT_TEMPERATURE,
  VARIABLES.HUMIDITY,
  VARIABLES.PRECIPITATION,
  VARIABLES.PRECIPITATION_PROBABILITY,
  VARIABLES.RAIN,
  VARIABLES.SHOWERS,
  VARIABLES.SNOWFALL,
  VARIABLES.WEATHER_CODE,
  VARIABLES.PRESSURE,
  VARIABLES.CLOUD_COVER,
  VARIABLES.WIND_SPEED,
  VARIABLES.WIND_DIRECTION,
  VARIABLES.WIND_GUSTS,
  VARIABLES.UV_INDEX,
  VARIABLES.CAPE,
  VARIABLES.FREEZING_LEVEL,
  VARIABLES.VISIBILITY,
];

// Modelli NWP reali (ID Open-Meteo verificati con probe su EU/IT/US/JP).
// core: gia' presenti nel motore legacy (compatibilita' + fetch principale).
const MODEL_SPECS = [
  // --- core (19) ---
  ['ecmwf_ifs025', 'ECMWF IFS 0.25', 'ECMWF', 'global', 25, '6h', 0.95, true, 15],
  ['ecmwf_aifs025', 'ECMWF AIFS 0.25', 'ECMWF', 'global', 28, '6h', 0.90, true, 15],
  ['icon_seamless', 'DWD ICON Seamless', 'DWD', 'central_europe', 7, '3h', 0.92, true, 7],
  ['icon_global', 'DWD ICON Global', 'DWD', 'global', 13, '3h', 0.87, true, 7],
  ['icon_eu', 'DWD ICON-EU', 'DWD', 'central_europe', 7, '3h', 0.91, true, 5],
  ['icon_d2', 'DWD ICON-D2', 'DWD', 'central_europe', 2, '3h', 0.90, true, 2],
  ['italia_meteo_arpae_icon_2i', 'ItaliaMeteo ARPAE ICON 2I', 'ItaliaMeteo/ARPAE', 'italy', 2, '12h', 0.90, true, 3],
  ['gfs_seamless', 'NOAA GFS Seamless', 'NOAA', 'global', 13, '1h', 0.86, true, 16],
  ['gfs_global', 'NOAA GFS Global', 'NOAA', 'global', 22, '6h', 0.83, true, 16],
  ['meteofrance_seamless', 'Meteo-France Seamless', 'Meteo-France', 'france', 10, '1h', 0.89, true, 4],
  ['meteofrance_arpege_world', 'MF ARPEGE World', 'Meteo-France', 'global', 25, '6h', 0.84, true, 4],
  ['gem_seamless', 'CMC GEM Seamless', 'CMC', 'global', 10, '6h', 0.85, true, 10],
  ['gem_global', 'CMC GEM Global', 'CMC', 'global', 25, '6h', 0.80, true, 10],
  ['cma_grapes_global', 'CMA GRAPES Global', 'CMA', 'global', 15, '6h', 0.72, true, 10],
  ['knmi_harmonie_arome_europe', 'KNMI Harmonie AROME Europe', 'KNMI', 'central_europe', 2, '1h', 0.85, true, 2.5],
  ['dmi_seamless', 'DMI Seamless', 'DMI', 'central_europe', 2, '3h', 0.82, true, 2.5],
  ['jma_seamless', 'JMA Seamless', 'JMA', 'global', 5, '3h', 0.83, true, 11],
  ['metno_seamless', 'MET Norway Nordic', 'MET Norway', 'scandinavia', 2, '1h', 0.84, true, 2.5],
  ['ukmo_seamless', 'UKMO Seamless', 'UK Met Office', 'global', 2, '1h', 0.88, true, 7],
  // --- estese verificate (19) ---
  ['gfs_hrrr', 'NOAA HRRR CONUS', 'NOAA', 'usa_conus', 3, '1h', 0.87, true, 2],
  ['ncep_nbm_conus', 'NOAA NBM CONUS', 'NOAA', 'usa_conus', 2.5, '1h', 0.85, true, 10],
  ['dmi_harmonie_arome_europe', 'DMI Harmonie AROME Europe', 'DMI', 'central_europe', 2, '3h', 0.82, true, 2.5],
  ['ukmo_global_deterministic_10km', 'UKMO Global 10km', 'UK Met Office', 'global', 10, '6h', 0.86, true, 7],
  ['ukmo_uk_deterministic_2km', 'UKMO UK 2km', 'UK Met Office', 'uk_ireland', 2, '1h', 0.86, true, 5],
  ['gem_regional', 'GEM Regional', 'CMC', 'usa_conus', 10, '6h', 0.80, true, 10],
  ['gem_hrdps_continental', 'GEM HRDPS Continental', 'CMC', 'usa_conus', 2.5, '6h', 0.83, true, 2],
  ['meteofrance_arpege_europe', 'MF ARPEGE Europe', 'Meteo-France', 'central_europe', 10, '6h', 0.84, true, 4],
  ['meteofrance_arome_france', 'MF AROME France', 'Meteo-France', 'france', 1.3, '1h', 0.88, true, 2],
  ['meteofrance_arome_france_hd', 'MF AROME France HD', 'Meteo-France', 'france', 1.3, '1h', 0.89, true, 2],
  ['jma_msm', 'JMA MSM', 'JMA', 'japan', 5, '3h', 0.84, true, 4],
  ['jma_gsm', 'JMA GSM', 'JMA', 'global', 20, '6h', 0.81, true, 11],
  ['meteoswiss_icon_seamless', 'MeteoSwiss ICON Seamless', 'MeteoSwiss', 'central_europe', 1, '3h', 0.88, true, 5],
  ['meteoswiss_icon_ch1', 'MeteoSwiss ICON CH1', 'MeteoSwiss', 'alps', 1, '3h', 0.88, true, 5],
  ['meteoswiss_icon_ch2', 'MeteoSwiss ICON CH2', 'MeteoSwiss', 'alps', 1, '3h', 0.88, true, 5],
  ['geosphere_seamless', 'GeoSphere Seamless', 'GeoSphere Austria', 'central_europe', 2.5, '3h', 0.83, true, 2.5],
  ['geosphere_arome_austria', 'GeoSphere AROME Austria', 'GeoSphere Austria', 'alps', 2.5, '3h', 0.83, true, 2.5],
  ['chmi_aladin_seamless', 'CHMI ALADIN Seamless', 'CHMI', 'central_europe', 2, '6h', 0.80, true, 3],
  ['chmi_aladin_central_europe_2km', 'CHMI ALADIN Central Europe 2km', 'CHMI', 'central_europe', 2, '6h', 0.80, true, 3],
  // --- alias/sintesi italiane (derivate, compatibilita' legacy) ---
  // Chiavi interne legacy: miscele derivate, NON enti interrogati.
  ['treb_meteo', 'Stima Italia 1 (derivata)', 'Stima Italia (derivata)', 'italy', 2.5, '6h', 0.78, false, 3, 'derived'],
  ['aeronautica_militare', 'Stima Italia 2 (derivata)', 'Stima Italia (derivata)', 'italy', 2.2, '6h', 0.79, false, 3, 'derived'],
];

const CORE_MODEL_IDS = new Set(MODEL_SPECS.slice(0, 19).map(([id]) => id));

function modelSource(spec) {
  const [id, name, provider, regionKey, resolution, updateFrequency, reliability, _coreFlag, forecastDays, kind] = spec;
  return {
    id,
    name,
    provider,
    region: regionKey,
    providerType: kind === 'derived' ? 'derived' : 'nwp',
    modelType: 'deterministic',
    resolution,
    updateFrequency,
    variables: NWP_VARS,
    reliability,
    coverage: REGIONS[regionKey] || GLOBAL,
    defaultWeight: Math.round(reliability * 100) / 100,
    apiEndpoint: `https://api.open-meteo.com/v1/forecast?models=${id}`,
    openMeteoModel: id,
    forecastDays,
    core: kind !== 'derived' && CORE_MODEL_IDS.has(id),
    enabled: true,
  };
}

const NON_MODEL_SOURCES = [
  {
    id: 'nowcast_minutely15',
    name: 'Nowcast 15 min (ICON-D2/AROME/HRRR)',
    provider: 'Open-Meteo',
    region: 'global',
    providerType: 'nowcast',
    modelType: 'nowcast',
    resolution: 2,
    updateFrequency: '15min',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.PRECIPITATION, VARIABLES.WEATHER_CODE, VARIABLES.WIND_GUSTS, VARIABLES.LIGHTNING],
    reliability: 0.74,
    coverage: GLOBAL,
    defaultWeight: 0.18,
    apiEndpoint: 'https://api.open-meteo.com/v1/forecast?minutely_15=precipitation,weather_code',
    enabled: true,
  },
  {
    id: 'observation_current',
    name: 'Osservazioni/analisi correnti (Open-Meteo current)',
    provider: 'Open-Meteo',
    region: 'global',
    providerType: 'observation',
    modelType: 'analysis',
    resolution: null,
    updateFrequency: '15min',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.HUMIDITY, VARIABLES.PRECIPITATION, VARIABLES.PRESSURE, VARIABLES.WIND_SPEED, VARIABLES.WIND_GUSTS, VARIABLES.WEATHER_CODE, VARIABLES.CLOUD_COVER],
    reliability: 0.85,
    coverage: GLOBAL,
    defaultWeight: 0.22,
    apiEndpoint: 'https://api.open-meteo.com/v1/forecast?current=',
    enabled: true,
  },
  {
    id: 'radar_rainviewer',
    name: 'Radar precipitazioni (RainViewer)',
    provider: 'RainViewer',
    region: 'global',
    providerType: 'radar',
    modelType: 'radar',
    resolution: 1,
    updateFrequency: '10min',
    variables: [VARIABLES.RADAR],
    reliability: 0.70,
    coverage: GLOBAL,
    defaultWeight: 0.15,
    apiEndpoint: 'https://api.rainviewer.com/public/weather-maps.json',
    enabled: true,
  },
  {
    id: 'air_quality_cams',
    name: 'Qualita aria CAMS (European AQI)',
    provider: 'Open-Meteo / Copernicus CAMS',
    region: 'global',
    providerType: 'air_quality',
    modelType: 'chemical',
    resolution: 11,
    updateFrequency: '1h',
    variables: [VARIABLES.AIR_QUALITY],
    reliability: 0.80,
    coverage: GLOBAL,
    defaultWeight: 0.05,
    apiEndpoint: 'https://air-quality-api.open-meteo.com/v1/air-quality',
    enabled: true,
  },
  {
    id: 'elevation_downscaling',
    name: 'Downscaling altimetrico (DEM 90 m)',
    provider: 'Open-Meteo',
    region: 'global',
    providerType: 'downscaling',
    modelType: 'statistical',
    resolution: 0.09,
    updateFrequency: 'static',
    variables: [VARIABLES.TEMPERATURE],
    reliability: 0.60,
    coverage: GLOBAL,
    defaultWeight: 0.08,
    apiEndpoint: 'https://api.open-meteo.com/v1/forecast?elevation=',
    enabled: true,
  },
  {
    id: 'historical_forecast',
    name: 'Historical Forecast API (verifica)',
    provider: 'Open-Meteo',
    region: 'global',
    providerType: 'historical',
    modelType: 'archive',
    resolution: null,
    updateFrequency: 'daily',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.PRECIPITATION, VARIABLES.WIND_SPEED],
    reliability: 0.80,
    coverage: GLOBAL,
    defaultWeight: 0,
    apiEndpoint: 'https://historical-forecast-api.open-meteo.com/v1/forecast',
    enabled: true,
  },
  {
    id: 'previous_runs',
    name: 'Previous Model Runs (validazione)',
    provider: 'Open-Meteo',
    region: 'global',
    providerType: 'validation',
    modelType: 'archive',
    resolution: null,
    updateFrequency: 'run',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.PRECIPITATION],
    reliability: 0.80,
    coverage: GLOBAL,
    defaultWeight: 0,
    apiEndpoint: 'https://previous-runs-api.open-meteo.com/v1/forecast',
    enabled: true,
  },
  {
    id: 'ensemble_mean',
    name: 'Ensemble Mean mult-modello (ECMWF/GEFS)',
    provider: 'Open-Meteo Ensemble',
    region: 'global',
    providerType: 'ensemble',
    modelType: 'ensemble',
    resolution: 25,
    updateFrequency: '6h',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.PRECIPITATION, VARIABLES.PRECIPITATION_PROBABILITY, VARIABLES.WIND_SPEED, VARIABLES.PRESSURE],
    reliability: 0.86,
    coverage: GLOBAL,
    defaultWeight: 0.16,
    apiEndpoint: 'https://ensemble-api.open-meteo.com/v1/ensemble',
    enabled: true,
  },
  {
    id: 'satellite_radiation',
    name: 'Radiazione/nubi satellitare (EUMETSAT MSG)',
    provider: 'Open-Meteo Satellite',
    region: 'global',
    providerType: 'satellite',
    modelType: 'satellite',
    resolution: 3,
    updateFrequency: '15min',
    variables: [VARIABLES.CLOUD_COVER],
    reliability: 0.72,
    coverage: GLOBAL,
    defaultWeight: 0.08,
    apiEndpoint: 'https://satellite-api.open-meteo.com/v1/archive',
    enabled: true,
  },
  {
    id: 'era5_reanalysis',
    name: 'Rianalisi ERA5 (stato di base)',
    provider: 'Open-Meteo / ECMWF ERA5',
    region: 'global',
    providerType: 'reanalysis',
    modelType: 'reanalysis',
    resolution: 25,
    updateFrequency: 'daily',
    variables: [VARIABLES.TEMPERATURE, VARIABLES.PRESSURE, VARIABLES.HUMIDITY, VARIABLES.WIND_SPEED],
    reliability: 0.82,
    coverage: GLOBAL,
    defaultWeight: 0.03,
    apiEndpoint: 'https://archive-api.open-meteo.com/v1/archive',
    enabled: true,
  },
];

export const MODEL_SOURCES = MODEL_SPECS.map(modelSource);
export const WEATHER_SOURCES = [...MODEL_SOURCES, ...NON_MODEL_SOURCES];
export const SOURCES_BY_ID = new Map(WEATHER_SOURCES.map((s) => [s.id, s]));

export function getSource(id) {
  return SOURCES_BY_ID.get(id) || null;
}

export function enabledSources() {
  return WEATHER_SOURCES.filter((s) => s.enabled);
}

/** Totale delle fonti configurate (italiane, europee e internazionali). */
export function configuredSourceCount() {
  return WEATHER_SOURCES.length;
}

/** ID dei modelli da chiedere in un'unica richiesta Open-Meteo (solo NWP reali). */
export function modelIds({ extended = false } = {}) {
  return MODEL_SOURCES
    .filter((s) => s.providerType !== 'derived')
    .filter((s) => (extended ? true : s.core))
    .map((s) => s.openMeteoModel);
}

export function isCoreModel(id) {
  return CORE_MODEL_IDS.has(id);
}

/** Modelli estesi (non-core) da chiedere in una richiesta best-effort separata. */
export function extendedModelIds() {
  return MODEL_SOURCES
    .filter((s) => s.providerType !== 'derived' && !s.core)
    .map((s) => s.openMeteoModel);
}

export function coverageContains(coverage, lat, lon) {
  if (!coverage || coverage.type === 'global') return true;
  return lat >= coverage.minLat && lat <= coverage.maxLat && lon >= coverage.minLon && lon <= coverage.maxLon;
}
