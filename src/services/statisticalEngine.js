// Motore Statistico di Aggregazione e Consenso Meteorologico Avanzato (multi-fonte)
// Pesi calibrati: somma totale = 1.00
// Fonti italiane, europee e internazionali; i modelli reali arrivano dal registry
// condiviso (weather/sources/weatherSources.js) e i loro pesi vengono adattati
// alla POSIZIONE dell'utente tramite una funzione geografica continua.

import {
  MODEL_SOURCES as ADVANCED_MODEL_SOURCES,
  getSource,
} from './weather/sources/weatherSources.js';
import { geographicWeight, territorialWeight } from './weather/weighting/geographicWeights.js';

// Visual per i provider (bandiera/colore/paese) usati dalle nuove fonti aggiunte.
const PROVIDER_VISUALS = {
  ECMWF: { flag: '🇪🇺', country: 'Europa', color: '#3B82F6' },
  DWD: { flag: '🇩🇪', country: 'Germania', color: '#10B981' },
  NOAA: { flag: '🇺🇸', country: 'Stati Uniti', color: '#F59E0B' },
  'Meteo-France': { flag: '🇫🇷', country: 'Francia', color: '#8B5CF6' },
  CMC: { flag: '🇨🇦', country: 'Canada', color: '#EC4899' },
  JMA: { flag: '🇯🇵', country: 'Giappone', color: '#EF4444' },
  'UK Met Office': { flag: '🇬🇧', country: 'Regno Unito', color: '#6366F1' },
  KNMI: { flag: '🇳🇱', country: 'Paesi Bassi', color: '#F97316' },
  DMI: { flag: '🇩🇰', country: 'Danimarca', color: '#14B8A6' },
  'MET Norway': { flag: '🇳🇴', country: 'Norvegia', color: '#06B6D4' },
  MeteoSwiss: { flag: '🇨🇭', country: 'Svizzera', color: '#EF4444' },
  'GeoSphere Austria': { flag: '🇦🇹', country: 'Austria', color: '#DC2626' },
  CHMI: { flag: '🇨🇿', country: 'Rep. Ceca', color: '#0EA5E9' },
  'ItaliaMeteo/ARPAE': { flag: '🇮🇹', country: 'Italia', color: '#A3E635' },
  CMA: { flag: '🇨🇳', country: 'Cina', color: '#F43F5E' },
};

function providerVisual(provider) {
  return PROVIDER_VISUALS[provider] || { flag: '🌍', country: 'Internazionale', color: '#64748B' };
}

export const MODEL_METADATA = {
  // Chiavi interne legacy (alias non esposti in UI): NON sono enti interrogati,
  // sono miscele derivate di modelli reali gia' presenti nel consenso.
  treb_meteo: {
    id: 'treb_meteo',
    key: 'treb_meteo',
    name: 'Stima Italia 1 (derivata)',
    shortName: 'Stima IT 1',
    agency: 'Miscela derivata interna (nessun ente interrogato)',
    country: 'Italia (stima derivata)',
    flag: '',
    derived: true,
    weight: 0.09,
    color: '#0284C7',
    description: 'Stima derivata calcolata in app da ItaliaMeteo ARPAE 2km, ICON-EU, ECMWF e Météo-France: non e\' un servizio esterno interrogato.',
    resolution: 'Derivata (nessuna risoluzione propria)'
  },
  aeronautica_militare: {
    id: 'aeronautica_militare',
    key: 'aeronautica_militare',
    name: 'Stima Italia 2 (derivata)',
    shortName: 'Stima IT 2',
    agency: 'Miscela derivata interna (nessun ente interrogato)',
    country: 'Italia (stima derivata)',
    flag: '',
    derived: true,
    weight: 0.08,
    color: '#0EA5E9',
    description: 'Seconda stima derivata calcolata in app da ItaliaMeteo ARPAE 2km, ICON-EU ed ECMWF con pesi diversi: non e\' un servizio esterno interrogato.',
    resolution: 'Derivata (nessuna risoluzione propria)'
  },
  ecmwf_ifs025: {
    id: 'ecmwf_ifs025',
    key: 'ecmwf_ifs025',
    name: 'ECMWF IFS 0.25°',
    agency: 'Centro Europeo Previsioni (ECMWF)',
    country: 'Europa',
    flag: '🇪🇺',
    weight: 0.09,
    color: '#3B82F6',
    description: 'Gold standard globale della meteorologia, massima accuratezza sui flussi sinottici mondiali.',
    resolution: '~25 km'
  },
  ecmwf_aifs025: {
    id: 'ecmwf_aifs025',
    key: 'ecmwf_aifs025',
    name: 'ECMWF AIFS',
    agency: 'ECMWF Artificial Intelligence Forecasting System',
    country: 'Europa',
    flag: '🇪🇺',
    weight: 0.05,
    color: '#60A5FA',
    description: 'Modello AI/ML di nuova generazione ECMWF, addestrato su decenni di rianalisi ERA5.',
    resolution: '~28 km (AI)'
  },
  icon_eu: {
    id: 'icon_eu',
    key: 'icon_eu',
    name: 'DWD ICON-EU',
    agency: 'Deutscher Wetterdienst (DWD Europa)',
    country: 'Germania / UE',
    flag: '🇩🇪',
    weight: 0.08,
    color: '#10B981',
    description: 'Modello europeo ad alta risoluzione non-idrostatico, eccezionale per l\'arco alpino e Pianura Padana.',
    resolution: '~7 km'
  },
  icon_d2: {
    id: 'icon_d2',
    key: 'icon_d2',
    name: 'DWD ICON-D2',
    agency: 'Deutscher Wetterdienst (DWD Convective Scale)',
    country: 'Germania / UE',
    flag: '🇩🇪',
    weight: 0.05,
    color: '#34D399',
    description: 'Scala convettiva ad altissima risoluzione per temporali, grandine e venti locali.',
    resolution: '~2.1 km'
  },
  italia_meteo_arpae_icon_2i: {
    id: 'italia_meteo_arpae_icon_2i',
    key: 'italia_meteo_arpae_icon_2i',
    name: 'ItaliaMeteo ARPAE 2I',
    agency: 'ItaliaMeteo / ARPAE Emilia-Romagna',
    country: 'Italia',
    flag: '🇮🇹',
    weight: 0.07,
    color: '#A3E635',
    description: 'Modello operativo italiano a 2 km (solo Italia, 3 giorni): il più preciso su temporali e orografia nazionale.',
    resolution: '~2 km (solo Italia)'
  },
  icon_global: {
    id: 'icon_global',
    key: 'icon_global',
    name: 'DWD ICON Global',
    agency: 'Deutscher Wetterdienst (DWD Globale)',
    country: 'Germania',
    flag: '🇩🇪',
    weight: 0.04,
    color: '#059669',
    description: 'Configurazione globale del DWD con copertura planetaria continua.',
    resolution: '~13 km'
  },
  icon_seamless: {
    id: 'icon_seamless',
    key: 'icon_seamless',
    name: 'DWD ICON Seamless',
    agency: 'Deutscher Wetterdienst (Seamless EU+Global)',
    country: 'Germania',
    flag: '🇩🇪',
    weight: 0.05,
    color: '#047857',
    description: 'Combinazione best-available ICON-EU + ICON Global senza salti ai bordi dominio.',
    resolution: '~7-13 km'
  },
  gfs_seamless: {
    id: 'gfs_seamless',
    key: 'gfs_seamless',
    name: 'NOAA GFS Seamless',
    agency: 'National Oceanic and Atmospheric Adm. (NOAA)',
    country: 'Stati Uniti',
    flag: '🇺🇸',
    weight: 0.04,
    color: '#F59E0B',
    description: 'Modello globale americano seamless con 4 run al giorno (00, 06, 12, 18 UTC).',
    resolution: '~22 km'
  },
  gfs_global: {
    id: 'gfs_global',
    key: 'gfs_global',
    name: 'NOAA GFS Global',
    agency: 'NOAA Global Forecast System',
    country: 'Stati Uniti',
    flag: '🇺🇸',
    weight: 0.05,
    color: '#D97706',
    description: 'Riferimento globale USA per getto polare, uragani e teleconnessioni.',
    resolution: '~28 km'
  },
  meteofrance_seamless: {
    id: 'meteofrance_seamless',
    key: 'meteofrance_seamless',
    name: 'Météo-France Seamless',
    agency: 'Météo-France (AROME / ARPEGE)',
    country: 'Francia',
    flag: '🇫🇷',
    weight: 0.04,
    color: '#8B5CF6',
    description: 'Specializzato nella fisica della convezione e forzanti orografiche del Mediterraneo occidentale.',
    resolution: '~10 km / ~1.5 km'
  },
  meteofrance_arpege_world: {
    id: 'meteofrance_arpege_world',
    key: 'meteofrance_arpege_world',
    name: 'MF ARPEGE World',
    agency: 'Météo-France ARPEGE Globale',
    country: 'Francia',
    flag: '🇫🇷',
    weight: 0.04,
    color: '#A78BFA',
    description: 'Modello globale francese a stretching variabile, alta risoluzione su Europa.',
    resolution: '~10-25 km'
  },
  gem_seamless: {
    id: 'gem_seamless',
    key: 'gem_seamless',
    name: 'CMC GEM Seamless',
    agency: 'Canadian Meteorological Centre (CMC)',
    country: 'Canada',
    flag: '🇨🇦',
    weight: 0.03,
    color: '#EC4899',
    description: 'Modello canadese ad alta precisione per correnti a getto e masse d\'aria polari marittime.',
    resolution: '~25 km'
  },
  gem_global: {
    id: 'gem_global',
    key: 'gem_global',
    name: 'CMC GEM Global',
    agency: 'CMC Global Environmental Multiscale',
    country: 'Canada',
    flag: '🇨🇦',
    weight: 0.03,
    color: '#DB2777',
    description: 'Versione globale GEM per flussi artici e depressioni nord-atlantiche.',
    resolution: '~25 km'
  },
  ukmo_seamless: {
    id: 'ukmo_seamless',
    key: 'ukmo_seamless',
    name: 'UKMO UKV/MOGREPS',
    agency: 'UK Met Office',
    country: 'Regno Unito',
    flag: '🇬🇧',
    weight: 0.03,
    color: '#6366F1',
    description: 'Modello britannico, eccellente per perturbazioni atlantiche in ingresso da ovest.',
    resolution: '~10 km'
  },
  knmi_harmonie_arome_europe: {
    id: 'knmi_harmonie_arome_europe',
    key: 'knmi_harmonie_arome_europe',
    name: 'KNMI Harmonie-AROME',
    agency: 'Royal Netherlands Meteorological Institute',
    country: 'Paesi Bassi',
    flag: '🇳🇱',
    weight: 0.03,
    color: '#F97316',
    description: 'Consorzio europeo nord-occidentale per dinamica di nubi e fronti atlantici.',
    resolution: '~2.5 km'
  },
  dmi_seamless: {
    id: 'dmi_seamless',
    key: 'dmi_seamless',
    name: 'DMI Harmonie',
    agency: 'Danish Meteorological Institute',
    country: 'Danimarca / Nordics',
    flag: '🇩🇰',
    weight: 0.03,
    color: '#14B8A6',
    description: 'Modello scandinavo specializzato in depressioni atlantiche e fronti freddi.',
    resolution: '~15 km'
  },
  metno_seamless: {
    id: 'metno_seamless',
    key: 'metno_seamless',
    name: 'MET Norway Nordic',
    agency: 'Norwegian Meteorological Institute',
    country: 'Norvegia',
    flag: '🇳🇴',
    weight: 0.03,
    color: '#06B6D4',
    description: 'Modello nordico ad alta risoluzione per aria artica e venti costieri.',
    resolution: '~2.5 km'
  },
  jma_seamless: {
    id: 'jma_seamless',
    key: 'jma_seamless',
    name: 'JMA GSM/MSM',
    agency: 'Japan Meteorological Agency',
    country: 'Giappone',
    flag: '🇯🇵',
    weight: 0.03,
    color: '#EF4444',
    description: 'Agenzia giapponese, riferimento per dinamica pacifica e tifoni.',
    resolution: '~13 km'
  },
  cma_grapes_global: {
    id: 'cma_grapes_global',
    key: 'cma_grapes_global',
    name: 'CMA GRAPES',
    agency: 'China Meteorological Administration',
    country: 'Cina',
    flag: '🇨🇳',
    weight: 0.02,
    color: '#F43F5E',
    description: 'Modello globale cinese GRAPES, contributo indipendente euro-asiatico.',
    resolution: '~30 km'
  }
};

// --- Estensione automatica dal registry condiviso (single source of truth) ---
// Aggiunge i modelli reali (italiani/europei/internazionali) non ancora presenti,
// cosi' il motore statistico usa tutto il pool modelli senza duplicare i dati.
for (const source of ADVANCED_MODEL_SOURCES) {
  if (source.providerType === 'derived' || MODEL_METADATA[source.id]) continue;
  const visual = providerVisual(source.provider);
  MODEL_METADATA[source.id] = {
    id: source.id,
    key: source.id,
    name: source.name,
    agency: source.provider,
    country: visual.country,
    flag: visual.flag,
    weight: source.defaultWeight,
    color: visual.color,
    description: `${source.name} di ${source.provider} (${source.resolution} km).`,
    resolution: `${source.resolution} km`,
    region: source.region,
    openMeteoModel: source.openMeteoModel,
  };
}

// Normalizza i pesi affinche' la somma sia esattamente 1.
const _totalBaseWeight = Object.values(MODEL_METADATA).reduce((sum, m) => sum + m.weight, 0);
if (_totalBaseWeight > 0) {
  for (const meta of Object.values(MODEL_METADATA)) {
    meta.weight = Math.round((meta.weight / _totalBaseWeight) * 100000) / 100000;
  }
}

export const MODEL_KEYS = Object.keys(MODEL_METADATA);

// Skill per variabile: non tutti i modelli sono bravi in tutto.
// I convettivi ad alta risoluzione dominano le precipitazioni,
// ECMWF la temperatura sinottica, i nordici il vento.
// weightedMean normalizza da solo: contano solo i rapporti relativi.
const TEMP_SKILL = {
  ecmwf_ifs025: 1.3, ecmwf_aifs025: 1.2, icon_d2: 1.1, italia_meteo_arpae_icon_2i: 1.1,
};
const PRECIP_SKILL = {
  icon_d2: 1.7, italia_meteo_arpae_icon_2i: 1.6, knmi_harmonie_arome_europe: 1.6,
  metno_seamless: 1.4, icon_eu: 1.3, meteofrance_seamless: 1.2,
  icon_seamless: 1.1, dmi_seamless: 1.1, ecmwf_aifs025: 0.9,
  gfs_global: 0.8, gem_global: 0.7, jma_seamless: 0.7, cma_grapes_global: 0.5,
};
const WIND_SKILL = {
  icon_d2: 1.5, knmi_harmonie_arome_europe: 1.3, metno_seamless: 1.3,
  icon_eu: 1.2, ukmo_seamless: 1.1, italia_meteo_arpae_icon_2i: 1.2,
};
const CLOUD_SKILL = {
  icon_d2: 1.3, meteofrance_seamless: 1.2, italia_meteo_arpae_icon_2i: 1.2,
};
const SKILL_TABLES = { temp: TEMP_SKILL, precip: PRECIP_SKILL, wind: WIND_SKILL, cloud: CLOUD_SKILL };

// Peso geografico corrente (impostato all'inizio di processMultiModelPayload).
let _currentLocation = null;
let _geoCache = new Map();

/** Fattore geografico continuo per una fonte, in base alla posizione utente. */
function geoFactorFor(modelKey) {
  if (!_currentLocation) return 1;
  if (!_geoCache.has(modelKey)) {
    let factor = 1;
    try {
      const source = getSource(modelKey);
      if (source && Number.isFinite(_currentLocation.latitude) && Number.isFinite(_currentLocation.longitude)) {
        // Distanza continua * priorità territoriale (nazione > continente > globale).
        factor = geographicWeight(source, _currentLocation.latitude, _currentLocation.longitude)
          * territorialWeight(source, _currentLocation);
      }
    } catch {
      factor = 1; // posizione non valida: nessuna pesatura geografica, mai un crash
    }
    _geoCache.set(modelKey, factor);
  }
  return _geoCache.get(modelKey);
}

export function weightFor(modelKey, group = 'temp') {
  const base = MODEL_METADATA[modelKey]?.weight ?? 0;
  const table = SKILL_TABLES[group] || {};
  return base * (table[modelKey] ?? 1) * geoFactorFor(modelKey);
}

// --- Valori mancanti nelle sintesi derivate ---
// Open-Meteo usa null (non undefined) oltre l'orizzonte del modello: un null
// NON deve passare i controlli (null * peso = 0 inventerebbe freddo/pioggia 0/
// sereno) ne' diventare un fallback numerico. Solo valori finiti contano; se
// nessun ingrediente e' presente la fonte derivata e' esclusa (undefined).
const fin = (v) => (Number.isFinite(v) ? v : undefined);

/** Media pesata dei soli ingredienti presenti (pesi rinormalizzati). */
function blendPresent(pairs) {
  let sum = 0;
  let total = 0;
  for (const [value, weight] of pairs) {
    if (Number.isFinite(value)) {
      sum += value * weight;
      total += weight;
    }
  }
  return total > 0 ? sum / total : undefined;
}

/** Primo valore finito tra i candidati, altrimenti undefined. */
function pickPresent(...values) {
  for (const v of values) if (Number.isFinite(v)) return v;
  return undefined;
}

const round1OrUndef = (v) => (v === undefined ? undefined : Math.round(v * 10) / 10);

// Calcolo media aritmetica semplice
export function mean(arr) {
  if (!arr || arr.length === 0) return 0;
  const valid = arr.filter(v => Number.isFinite(v));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

// Calcolo mediana
export function median(arr) {
  if (!arr || arr.length === 0) return 0;
  const valid = arr.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 !== 0 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

// Calcolo media ponderata
export function weightedMean(items) {
  const valid = (items || []).filter(it => Number.isFinite(it?.value) && Number.isFinite(it?.weight) && it.weight > 0);
  if (valid.length === 0) return 0;
  const totalWeight = valid.reduce((sum, it) => sum + it.weight, 0);
  if (!(totalWeight > 0)) return 0;
  const weightedSum = valid.reduce((sum, it) => sum + it.value * it.weight, 0);
  return weightedSum / totalWeight;
}
const clampPct = (v) => Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : v;
const nonNeg = (v) => Number.isFinite(v) ? Math.max(0, v) : v;

// Calcolo deviazione standard
export function standardDeviation(arr) {
  const valid = arr.filter(v => Number.isFinite(v));
  if (valid.length <= 1) return 0;
  const avg = mean(valid);
  const squareDiffs = valid.map(v => Math.pow(v - avg, 2));
  const avgSquareDiff = squareDiffs.reduce((s, v) => s + v, 0) / valid.length;
  return Math.sqrt(avgSquareDiff);
}

// Calcolo Indice di Confidenza Statistica (0 - 100%)
export function computeConfidenceScore(tempStdDev, rainStdDev, count) {
  const n = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
  if (n === 0) return { score: 0, label: 'Dato non disponibile', description: 'Nessuna fonte con dati: accordo non calcolabile.', color: 'text-slate-400', badgeBg: 'bg-slate-500/20 border-slate-500/30 text-slate-300', level: 'unknown' };
  if (n < 2) return { score: 70, label: 'Dati limitati', color: 'text-amber-400', level: 'medium' };
  const tSd = Number.isFinite(tempStdDev) ? Math.max(0, tempStdDev) : 2.5;
  const rSd = Number.isFinite(rainStdDev) ? Math.max(0, rainStdDev) : 0;
  let tempPenalty = Math.min(50, Math.max(0, (tSd - 0.35) * 16));
  let rainPenalty = Math.min(30, rSd * 7);

  let rawScore = Math.round(100 - tempPenalty - rainPenalty);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, rawScore)) : 0;

  if (score >= 90) {
    return {
      score,
      label: 'Accordo Eccezionale',
      description: `Tutte le ${n} fonti meteorologiche mondiali ed italiane convergono con precisione.`,
      color: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300',
      level: 'high'
    };
  } else if (score >= 80) {
    return {
      score,
      label: 'Accordo Elevato',
      description: `Forte concordanza tra i ${n} modelli con variazioni termiche minime.`,
      color: 'text-sky-400',
      badgeBg: 'bg-sky-500/20 border-sky-500/30 text-sky-300',
      level: 'high-medium'
    };
  } else if (score >= 65) {
    return {
      score,
      label: 'Incertezza Moderata',
      description: 'Piccole divergenze su orari o millimetri di precipitazione tra i centri.',
      color: 'text-amber-400',
      badgeBg: 'bg-amber-500/20 border-amber-500/30 text-amber-300',
      level: 'medium'
    };
  } else {
    return {
      score,
      label: 'Divergenza tra i Modelli',
      description: 'Situazione atmosferica complessa; i modelli prevedono traiettorie differenti.',
      color: 'text-rose-400',
      badgeBg: 'bg-rose-500/20 border-rose-500/30 text-rose-300',
      level: 'low'
    };
  }
}

// Consenso ponderato per il codice meteo WMO
export function computeWeatherCodeConsensus(modelCodes) {
  const votes = {};
  (modelCodes || []).forEach(({ code, weight } = {}) => {
    if (Number.isFinite(code) && Number.isFinite(weight) && weight > 0) {
      votes[code] = (votes[code] || 0) + weight;
    }
  });

  let bestCode = null;
  let maxWeight = -1;
  for (const [codeStr, weight] of Object.entries(votes)) {
    if (weight > maxWeight) {
      maxWeight = weight;
      bestCode = parseInt(codeStr, 10);
    }
  }
  return bestCode;
}

// Rilevamento Outliers / Modelli Anomali
export function detectOutliers(modelValues, paramName = 'temperatura') {
  const valid = modelValues.filter(m => Number.isFinite(m.value));
  if (valid.length < 3) return [];

  const rawValues = valid.map(m => m.value);
  const med = median(rawValues);
  const std = standardDeviation(rawValues);

  const outliers = [];

  valid.forEach(m => {
    const diff = m.value - med;
    const absDiff = Math.abs(diff);

    if (absDiff > 1.8 && absDiff > 1.4 * std) {
      outliers.push({
        modelKey: m.modelKey,
        modelName: MODEL_METADATA[m.modelKey]?.name || m.modelKey,
        value: m.value,
        diff: diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1),
        direction: diff > 0 ? 'sopra la media' : 'sotto la media',
        param: paramName
      });
    }
  });

  return outliers;
}

// Funzione principale di elaborazione dati Multi-Modello
// `options.location` ({latitude, longitude}) attiva la pesatura geografica continua.
export function processMultiModelPayload(apiData, options = {}) {
  if (!apiData) return null;

  _currentLocation = options.location || null;
  _geoCache = new Map();

  const { hourly, daily, current } = apiData;

  // Elaborazione Dati Orari
  const hourlyConsensus = [];
  const hourlyCount = hourly?.time?.length || 0;

  for (let i = 0; i < hourlyCount; i++) {
    const time = hourly.time[i];

    const tempItems = [];
    const rainItems = [];
    const rainProbItems = [];
    const windItems = [];
    const weatherCodeItems = [];
    const cloudCoverItems = [];
    const rainMmItems = [];
    const showerItems = [];
    const snowfallItems = [];
    const capeItems = [];
    const freezingItems = [];
    const visibilityItems = [];
    const modelDetails = {};

    MODEL_KEYS.forEach(key => {
      const meta = MODEL_METADATA[key];

      // Estrazione dal payload API o sintesi derivata Stima Italia (chiavi interne legacy)
      let temp = hourly[`temperature_2m_${key}`]?.[i];
      let rain = hourly[`precipitation_${key}`]?.[i];
      let rainProb = hourly[`precipitation_probability_${key}`]?.[i];
      let wind = hourly[`wind_speed_10m_${key}`]?.[i];
      let code = hourly[`weather_code_${key}`]?.[i];
      let cloud = fin(hourly[`cloud_cover_${key}`]?.[i]) ?? fin(hourly.cloud_cover?.[i]);
      let rainMm = hourly[`rain_${key}`]?.[i];
      let showers = hourly[`showers_${key}`]?.[i];
      let snowfall = hourly[`snowfall_${key}`]?.[i];
      let cape = hourly[`cape_${key}`]?.[i];
      let freezing = hourly[`freezing_level_height_${key}`]?.[i];
      let visibility = hourly[`visibility_${key}`]?.[i];

      // Sintesi derivata "Stima Italia 1": miscela di modelli reali gia'
      // presenti (NON un ente interrogato). Solo ingredienti finiti: se
      // mancano tutti, il campo resta undefined e la fonte e' esclusa.
      if (key === 'treb_meteo') {
        const itT = hourly.temperature_2m_italia_meteo_arpae_icon_2i?.[i];
        temp = round1OrUndef(blendPresent([
          [blendPresent([
            [hourly.temperature_2m_icon_eu?.[i] ?? hourly.temperature_2m_icon_seamless?.[i], 0.45],
            [hourly.temperature_2m_ecmwf_ifs025?.[i], 0.40],
            [hourly.temperature_2m_meteofrance_seamless?.[i], 0.15],
          ]), 0.8],
          [itT, 0.2],
        ]));
        const baseRain = pickPresent(hourly.precipitation_icon_eu?.[i], hourly.precipitation_ecmwf_ifs025?.[i]);
        rain = round1OrUndef(blendPresent([
          [baseRain, 0.6],
          [hourly.precipitation_italia_meteo_arpae_icon_2i?.[i], 0.4],
        ]));
        rainProb = pickPresent(hourly.precipitation_probability_icon_eu?.[i], hourly.precipitation_probability_ecmwf_ifs025?.[i]);
        wind = pickPresent(hourly.wind_speed_10m_icon_eu?.[i], hourly.wind_speed_10m_ecmwf_ifs025?.[i]);
        code = pickPresent(hourly.weather_code_icon_eu?.[i], hourly.weather_code_ecmwf_ifs025?.[i]);
        rainMm = pickPresent(hourly.rain_italia_meteo_arpae_icon_2i?.[i], hourly.rain_icon_eu?.[i], hourly.rain_ecmwf_ifs025?.[i]);
        showers = pickPresent(hourly.showers_italia_meteo_arpae_icon_2i?.[i], hourly.showers_icon_eu?.[i]);
        snowfall = pickPresent(hourly.snowfall_italia_meteo_arpae_icon_2i?.[i], hourly.snowfall_icon_eu?.[i]);
        cape = pickPresent(hourly.cape_icon_eu?.[i], hourly.cape_ecmwf_ifs025?.[i]);
        freezing = pickPresent(hourly.freezing_level_height_icon_eu?.[i], hourly.freezing_level_height_ecmwf_ifs025?.[i]) ?? null;
        visibility = fin(hourly.visibility_icon_eu?.[i]) ?? null;
      }

      // Sintesi derivata "Stima Italia 2": altra miscela degli stessi modelli
      // reali, pesi diversi. Stesse regole sui valori mancanti.
      if (key === 'aeronautica_militare') {
        const itT = hourly.temperature_2m_italia_meteo_arpae_icon_2i?.[i];
        temp = round1OrUndef(blendPresent([
          [blendPresent([
            [hourly.temperature_2m_icon_eu?.[i] ?? hourly.temperature_2m_icon_seamless?.[i], 0.6],
            [hourly.temperature_2m_ecmwf_ifs025?.[i], 0.4],
          ]), 0.75],
          [itT, 0.25],
        ]));
        rain = round1OrUndef(blendPresent([
          [hourly.precipitation_icon_eu?.[i], 0.5],
          [hourly.precipitation_italia_meteo_arpae_icon_2i?.[i], 0.5],
        ]));
        rainProb = fin(hourly.precipitation_probability_icon_eu?.[i]);
        wind = fin(hourly.wind_speed_10m_icon_eu?.[i]);
        code = fin(hourly.weather_code_icon_eu?.[i]);
        rainMm = pickPresent(hourly.rain_italia_meteo_arpae_icon_2i?.[i], hourly.rain_icon_eu?.[i]);
        showers = pickPresent(hourly.showers_italia_meteo_arpae_icon_2i?.[i], hourly.showers_icon_eu?.[i]);
        snowfall = pickPresent(hourly.snowfall_italia_meteo_arpae_icon_2i?.[i], hourly.snowfall_icon_eu?.[i]);
        cape = fin(hourly.cape_icon_eu?.[i]);
        freezing = fin(hourly.freezing_level_height_icon_eu?.[i]) ?? null;
        visibility = fin(hourly.visibility_icon_eu?.[i]) ?? null;
      }

      rain = nonNeg(rain); rainProb = clampPct(rainProb); wind = nonNeg(wind); cloud = clampPct(cloud);
      rainMm = nonNeg(rainMm); showers = nonNeg(showers); snowfall = nonNeg(snowfall);
      if (Number.isFinite(temp) && temp !== null) tempItems.push({ value: temp, weight: weightFor(key, 'temp'), modelKey: key });
      if (Number.isFinite(rain)) rainItems.push({ value: rain, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(rainProb)) rainProbItems.push({ value: rainProb, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(wind)) windItems.push({ value: wind, weight: weightFor(key, 'wind'), modelKey: key });
      if (Number.isFinite(code)) weatherCodeItems.push({ code, weight: meta.weight * geoFactorFor(key), modelKey: key });
      if (Number.isFinite(cloud)) cloudCoverItems.push({ value: cloud, weight: weightFor(key, 'cloud'), modelKey: key });
      if (Number.isFinite(rainMm)) rainMmItems.push({ value: rainMm, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(showers)) showerItems.push({ value: showers, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(snowfall)) snowfallItems.push({ value: snowfall, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(cape)) capeItems.push({ value: cape, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(freezing)) freezingItems.push({ value: freezing, weight: meta.weight * geoFactorFor(key), modelKey: key });
      if (Number.isFinite(visibility)) visibilityItems.push({ value: visibility, weight: weightFor(key, 'cloud'), modelKey: key });

      modelDetails[key] = {
        temperature: temp,
        precipitation: rain,
        precipitationProbability: rainProb,
        windSpeed: wind,
        weatherCode: code,
        cloudCover: cloud
      };
    });

    const tempValues = tempItems.map(t => t.value);
    const rainValues = rainItems.map(r => r.value);
    // Nessuna fonte con dati (oltre orizzonte): consenso null, mai 0 inventato.
    const consensusTemp = tempItems.length ? Math.round(weightedMean(tempItems) * 10) / 10 : null;
    const tempStdDev = Math.round(standardDeviation(tempValues) * 100) / 100;
    const minTemp = tempValues.length > 0 ? Math.min(...tempValues) : null;
    const maxTemp = tempValues.length > 0 ? Math.max(...tempValues) : null;

    const consensusRain = rainItems.length ? Math.round(weightedMean(rainItems) * 10) / 10 : null;
    const rainStdDev = Math.round(standardDeviation(rainValues) * 100) / 100;
    const maxRain = rainValues.length > 0 ? Math.max(...rainValues) : null;

    // Probabilità calibrata ensemble: 60% media ponderata delle probabilità
    // dichiarate + 40% frequenza di modelli "bagnati" (stimatore più robusto)
    const meanProb = weightedMean(rainProbItems);
    const detailVals = Object.values(modelDetails);
    const modelsWithData = detailVals.filter(
      (md) => md && (Number.isFinite(md.precipitationProbability) || Number.isFinite(md.precipitation))
    );
    const wetModels = modelsWithData.filter(
      (md) => (md.precipitationProbability || 0) >= 40 || (md.precipitation || 0) >= 0.2
    ).length;
    const wetFrac = modelsWithData.length ? wetModels / modelsWithData.length : 0;
    const consensusRainProb = (rainProbItems.length || modelsWithData.length)
      ? Math.round(clampPct(meanProb * 0.6 + wetFrac * 100 * 0.4))
      : null;
    const consensusWind = windItems.length ? Math.round(weightedMean(windItems) * 10) / 10 : null;
    const consensusCloud = cloudCoverItems.length ? Math.round(clampPct(weightedMean(cloudCoverItems))) : null;
    const consensusWeatherCode = computeWeatherCodeConsensus(weatherCodeItems);
    const consensusRainMm = rainMmItems.length ? Math.round(weightedMean(rainMmItems) * 10) / 10 : null;
    const consensusShowers = showerItems.length ? Math.round(weightedMean(showerItems) * 10) / 10 : null;
    const consensusSnowfall = snowfallItems.length ? Math.round(weightedMean(snowfallItems) * 100) / 100 : null;
    const consensusCape = capeItems.length ? Math.round(weightedMean(capeItems)) : null;
    const consensusFreezing = freezingItems.length ? Math.round(weightedMean(freezingItems)) : null;
    const consensusVisibility = visibilityItems.length ? Math.round(weightedMean(visibilityItems)) : null;
    const confidence = computeConfidenceScore(tempStdDev, rainStdDev, tempItems.length);
    const outliers = detectOutliers(tempItems, 'temperatura');

    hourlyConsensus.push({
      time,
      hourIndex: i,
      temperature: consensusTemp,
      tempMin: minTemp,
      tempMax: maxTemp,
      tempStdDev,
      precipitation: consensusRain,
      precipitationMax: maxRain,
      precipitationProbability: consensusRainProb,
      windSpeed: consensusWind,
      cloudCover: consensusCloud,
      weatherCode: consensusWeatherCode,
      rain: consensusRainMm,
      showers: consensusShowers,
      snowfall: consensusSnowfall,
      cape: consensusCape,
      freezingLevel: consensusFreezing,
      visibility: consensusVisibility,
      confidence,
      outliers,
      models: modelDetails
    });
  }

  // 2. Elaborazione Dati Giornalieri (7-10 giorni)
  const dailyConsensus = [];
  const dailyCount = daily?.time?.length || 0;

  for (let d = 0; d < dailyCount; d++) {
    const time = daily.time[d];

    const maxTempItems = [];
    const minTempItems = [];
    const rainSumItems = [];
    const rainProbMaxItems = [];
    const windMaxItems = [];
    const weatherCodeItems = [];
    const rainSumMmItems = [];
    const showerSumItems = [];
    const snowfallSumItems = [];
    const dailyModelDetails = {};

    MODEL_KEYS.forEach(key => {
      const meta = MODEL_METADATA[key];
      let maxT = daily[`temperature_2m_max_${key}`]?.[d];
      let minT = daily[`temperature_2m_min_${key}`]?.[d];
      let rainSum = daily[`precipitation_sum_${key}`]?.[d];
      let rainProb = daily[`precipitation_probability_max_${key}`]?.[d];
      let windMax = daily[`wind_speed_10m_max_${key}`]?.[d];
      let code = daily[`weather_code_${key}`]?.[d];
      let rainMmSum = daily[`rain_sum_${key}`]?.[d];
      let showerSum = daily[`showers_sum_${key}`]?.[d];
      let snowfallSum = daily[`snowfall_sum_${key}`]?.[d];

      // Sintesi derivata giornaliera "Stima Italia 1" (miscela, non un ente):
      // max/min calcolati indipendentemente dai soli ingredienti finiti.
      if (key === 'treb_meteo') {
        maxT = round1OrUndef(blendPresent([
          [daily.temperature_2m_max_icon_eu?.[d] ?? daily.temperature_2m_max_icon_seamless?.[d], 0.5],
          [daily.temperature_2m_max_ecmwf_ifs025?.[d], 0.5],
        ]));
        minT = round1OrUndef(blendPresent([
          [daily.temperature_2m_min_icon_eu?.[d] ?? daily.temperature_2m_min_icon_seamless?.[d], 0.5],
          [daily.temperature_2m_min_ecmwf_ifs025?.[d], 0.5],
        ]));
        rainSum = pickPresent(daily.precipitation_sum_icon_eu?.[d], daily.precipitation_sum_ecmwf_ifs025?.[d]);
        rainProb = pickPresent(daily.precipitation_probability_max_icon_eu?.[d], daily.precipitation_probability_max_ecmwf_ifs025?.[d]);
        windMax = pickPresent(daily.wind_speed_10m_max_icon_eu?.[d], daily.wind_speed_10m_max_ecmwf_ifs025?.[d]);
        code = pickPresent(daily.weather_code_icon_eu?.[d], daily.weather_code_ecmwf_ifs025?.[d]);
        rainMmSum = pickPresent(daily.rain_sum_italia_meteo_arpae_icon_2i?.[d], daily.rain_sum_icon_eu?.[d]);
        showerSum = pickPresent(daily.showers_sum_italia_meteo_arpae_icon_2i?.[d], daily.showers_sum_icon_eu?.[d]);
        snowfallSum = pickPresent(daily.snowfall_sum_italia_meteo_arpae_icon_2i?.[d], daily.snowfall_sum_icon_eu?.[d]);
      }

      // Sintesi derivata giornaliera "Stima Italia 2".
      if (key === 'aeronautica_militare') {
        maxT = round1OrUndef(blendPresent([
          [daily.temperature_2m_max_icon_eu?.[d] ?? daily.temperature_2m_max_icon_seamless?.[d], 0.65],
          [daily.temperature_2m_max_ecmwf_ifs025?.[d], 0.35],
        ]));
        minT = round1OrUndef(blendPresent([
          [daily.temperature_2m_min_icon_eu?.[d] ?? daily.temperature_2m_min_icon_seamless?.[d], 0.65],
          [daily.temperature_2m_min_ecmwf_ifs025?.[d], 0.35],
        ]));
        rainSum = fin(daily.precipitation_sum_icon_eu?.[d]);
        rainProb = fin(daily.precipitation_probability_max_icon_eu?.[d]);
        windMax = fin(daily.wind_speed_10m_max_icon_eu?.[d]);
        code = fin(daily.weather_code_icon_eu?.[d]);
        rainMmSum = fin(daily.rain_sum_icon_eu?.[d]);
        showerSum = fin(daily.showers_sum_icon_eu?.[d]);
        snowfallSum = fin(daily.snowfall_sum_icon_eu?.[d]);
      }

      rainSum = nonNeg(rainSum); rainProb = clampPct(rainProb); windMax = nonNeg(windMax);
      rainMmSum = nonNeg(rainMmSum); showerSum = nonNeg(showerSum); snowfallSum = nonNeg(snowfallSum);
      if (Number.isFinite(maxT) && Number.isFinite(minT) && maxT < minT) { const t = maxT; maxT = minT; minT = t; }
      if (Number.isFinite(maxT) && maxT !== null) maxTempItems.push({ value: maxT, weight: weightFor(key, 'temp'), modelKey: key });
      if (Number.isFinite(minT)) minTempItems.push({ value: minT, weight: weightFor(key, 'temp'), modelKey: key });
      if (Number.isFinite(rainSum)) rainSumItems.push({ value: rainSum, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(rainProb)) rainProbMaxItems.push({ value: rainProb, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(windMax)) windMaxItems.push({ value: windMax, weight: weightFor(key, 'wind'), modelKey: key });
      if (Number.isFinite(code)) weatherCodeItems.push({ code, weight: meta.weight * geoFactorFor(key), modelKey: key });
      if (Number.isFinite(rainMmSum)) rainSumMmItems.push({ value: rainMmSum, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(showerSum)) showerSumItems.push({ value: showerSum, weight: weightFor(key, 'precip'), modelKey: key });
      if (Number.isFinite(snowfallSum)) snowfallSumItems.push({ value: snowfallSum, weight: weightFor(key, 'precip'), modelKey: key });

      dailyModelDetails[key] = {
        tempMax: maxT,
        tempMin: minT,
        precipitationSum: rainSum,
        precipitationProbabilityMax: rainProb,
        windSpeedMax: windMax,
        weatherCode: code
      };
    });

    const maxTempValues = maxTempItems.map(t => t.value);
    const minTempValues = minTempItems.map(t => t.value);

    let consensusMaxTemp = maxTempItems.length ? Math.round(weightedMean(maxTempItems) * 10) / 10 : null;
    let consensusMinTemp = minTempItems.length ? Math.round(weightedMean(minTempItems) * 10) / 10 : null;
    if (Number.isFinite(consensusMaxTemp) && Number.isFinite(consensusMinTemp) && consensusMaxTemp < consensusMinTemp) { const t = consensusMaxTemp; consensusMaxTemp = consensusMinTemp; consensusMinTemp = t; }
    const maxTempStdDev = Math.round(standardDeviation(maxTempValues) * 100) / 100;
    const minTempStdDev = Math.round(standardDeviation(minTempValues) * 100) / 100;

    const consensusRainSum = rainSumItems.length ? Math.round(weightedMean(rainSumItems) * 10) / 10 : null;
    const consensusRainProbMax = rainProbMaxItems.length ? Math.round(clampPct(weightedMean(rainProbMaxItems))) : null;
    const consensusWindMax = windMaxItems.length ? Math.round(weightedMean(windMaxItems) * 10) / 10 : null;
    const consensusRainSumMm = rainSumMmItems.length ? Math.round(weightedMean(rainSumMmItems) * 10) / 10 : null;
    const consensusShowerSum = showerSumItems.length ? Math.round(weightedMean(showerSumItems) * 10) / 10 : null;
    const consensusSnowfallSum = snowfallSumItems.length ? Math.round(weightedMean(snowfallSumItems) * 100) / 100 : null;
    const consensusWeatherCode = computeWeatherCodeConsensus(weatherCodeItems);
    const confidence = computeConfidenceScore((maxTempStdDev + minTempStdDev) / 2, standardDeviation(rainSumItems.map(r => r.value)), maxTempItems.length);
    const outliers = detectOutliers(maxTempItems, 'temperatura massima');

    // Alba/tramonto: con `models=` espliciti Open-Meteo restituisce SOLO le
    // chiavi per-modello (`sunrise_<modello>`), mai `daily.sunrise` semplice.
    // Senza questo fallback l'intera UI giorno/notte collassa su "giorno"
    // (sole di notte). L'orario solare e' un fatto astronomico, non una
    // media tra modelli: basta il primo valore valido disponibile.
    const pickSeries = (prefix) => {
      const direct = daily[prefix]?.[d];
      if (direct !== undefined && direct !== null) return direct;
      for (const key of Object.keys(daily)) {
        if (key === prefix || key.startsWith(`${prefix}_`)) {
          const v = daily[key]?.[d];
          if (v !== undefined && v !== null) return v;
        }
      }
      return undefined;
    };

    dailyConsensus.push({
      time,
      dayIndex: d,
      tempMax: consensusMaxTemp,
      tempMin: consensusMinTemp,
      tempMaxBound: maxTempValues.length > 0 ? Math.max(...maxTempValues) : null,
      tempMinBound: minTempValues.length > 0 ? Math.min(...minTempValues) : null,
      maxTempStdDev,
      minTempStdDev,
      precipitationSum: consensusRainSum,
      precipitationProbabilityMax: consensusRainProbMax,
      windSpeedMax: consensusWindMax,
      rainSum: consensusRainSumMm,
      showersSum: consensusShowerSum,
      snowfallSum: consensusSnowfallSum,
      weatherCode: consensusWeatherCode,
      sunrise: pickSeries('sunrise'),
      sunset: pickSeries('sunset'),
      uvIndexMax: pickSeries('uv_index_max'),
      confidence,
      outliers,
      models: dailyModelDetails
    });
  }

  // 3. Situazione Attuale di Consenso
  // Slot orario di "adesso" (floor su current.time), NON mezzanotte e NON il
  // current Open-Meteo grezzo: quello e' un modello singolo best-match e puo'
  // stare >2C dal consenso orario della stessa ora (audit 28 dic, 5/38 casi),
  // facendo sembrare home e striscia oraria in contraddizione. Il valore
  // grezzo resta in observedTemperature per diagnosi.
  const currentTime = typeof current?.time === 'string' ? current.time : null;
  const currentHour = (currentTime
    ? [...hourlyConsensus].reverse().find((h) => typeof h.time === 'string' && h.time <= currentTime)
    : null) || {};
  const currentVisibility = currentHour.visibility ?? null;
  const observedTemp = Number.isFinite(current?.temperature_2m) ? current.temperature_2m : null;
  const consensusTemp = Number.isFinite(currentHour.temperature) ? currentHour.temperature : observedTemp;
  const apparentOffset = Number.isFinite(current?.apparent_temperature) && observedTemp !== null
    ? current.apparent_temperature - observedTemp
    : null;
  const currentConsensus = {
    temperature: consensusTemp,
    observedTemperature: observedTemp,
    time: currentHour.time ?? currentTime,
    apparentTemperature: Number.isFinite(consensusTemp) && apparentOffset !== null
      ? consensusTemp + apparentOffset
      : (Number.isFinite(current?.apparent_temperature) ? current.apparent_temperature : null),
    humidity: Number.isFinite(current?.relative_humidity_2m) ? clampPct(current.relative_humidity_2m) : null,
    precipitation: Number.isFinite(current?.precipitation) ? nonNeg(current.precipitation) : (currentHour.precipitation ?? null),
    precipitationProbability: currentHour.precipitationProbability ?? null,
    cloudCover: Number.isFinite(currentHour.cloudCover) ? clampPct(currentHour.cloudCover) : null,
    weatherCode: current?.weather_code ?? currentHour.weatherCode ?? null,
    windSpeed: Number.isFinite(current?.wind_speed_10m) ? nonNeg(current.wind_speed_10m) : (currentHour.windSpeed ?? null),
    windDirection: Number.isFinite(current?.wind_direction_10m) ? current.wind_direction_10m : null,
    windGusts: Number.isFinite(current?.wind_gusts_10m) ? nonNeg(current.wind_gusts_10m) : null,
    surfacePressure: Number.isFinite(current?.surface_pressure) ? current.surface_pressure : null,
    pressureMsl: Number.isFinite(current?.pressure_msl) ? current.pressure_msl : null,
    visibility: currentVisibility,
    cape: currentHour.cape ?? null,
    freezingLevel: currentHour.freezingLevel ?? null,
    isDay: current?.is_day !== undefined && current?.is_day !== null ? current.is_day === 1 : null,
    tempStdDev: Number.isFinite(currentHour.tempStdDev) && currentHour.models && Object.values(currentHour.models).some((m) => Number.isFinite(m?.temperature)) ? currentHour.tempStdDev : null,
    tempMin: currentHour.tempMin ?? null,
    tempMax: currentHour.tempMax ?? null,
    confidence: currentHour.confidence || computeConfidenceScore(null, null, 0),
    outliers: currentHour.outliers || [],
    models: currentHour.models || {}
  };

  return {
    current: currentConsensus,
    hourly: hourlyConsensus,
    daily: dailyConsensus,
    raw: apiData
  };
}

// =========================================================================
// NOWCAST DI PRECISIONE — quando piove / grandina / nevica al quarto d'ora
// =========================================================================

const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82];
const SNOW_CODES = [71, 73, 75, 77, 85, 86];
const HAIL_CODES = [96, 99];
const STORM_CODES = [95];
const PRECIP_CODES = new Set([...RAIN_CODES, ...SNOW_CODES, ...HAIL_CODES, ...STORM_CODES]);

export function categorizePrecip(code) {
  if (HAIL_CODES.includes(code)) return 'hail';
  if (SNOW_CODES.includes(code)) return 'snow';
  if (STORM_CODES.includes(code)) return 'storm';
  if (RAIN_CODES.includes(code)) return 'rain';
  return 'none';
}

/**
 * Consenso ponderato sulla serie a 15 minuti (quando disponibile).
 * Ritorna null se il payload non contiene minutely_15.
 */
export function processMinutely15Consensus(raw) {
  if (!raw || !raw.minutely_15) return null;
  // Il nowcast non usa la pesatura geografica: azzera lo stato condiviso.
  _currentLocation = null;
  _geoCache = new Map();
  const m = raw.minutely_15;
  const times = m.time || [];
  if (times.length === 0) return null;

  const out = [];
  for (let i = 0; i < times.length; i++) {
    const pItems = [];
    const tItems = [];
    const codeVotes = {};
    let sources = 0;

    MODEL_KEYS.forEach(key => {
      if (key === 'treb_meteo' || key === 'aeronautica_militare') return; // sintesi solo oraria
      const meta = MODEL_METADATA[key];
      const p = m[`precipitation_${key}`]?.[i];
      const t = m[`temperature_2m_${key}`]?.[i];
      const c = m[`weather_code_${key}`]?.[i];
      if (Number.isFinite(p)) {
        pItems.push({ value: p, weight: weightFor(key, 'precip') });
        sources++;
      }
      if (Number.isFinite(t)) tItems.push({ value: t, weight: weightFor(key, 'temp') });
      if (Number.isFinite(c)) codeVotes[c] = (codeVotes[c] || 0) + meta.weight;
    });

    // Fallback best-match: serie singola senza suffisso modello
    if (pItems.length === 0 && Number.isFinite(m.precipitation?.[i])) {
      pItems.push({ value: m.precipitation[i], weight: 1 });
      sources = 1;
    }
    if (tItems.length === 0 && Number.isFinite(m.temperature_2m?.[i])) {
      tItems.push({ value: m.temperature_2m[i], weight: 1 });
    }

    let code = fin(m.weather_code?.[i]) ?? null;
    let bestW = -1;
    for (const [cs, w] of Object.entries(codeVotes)) {
      if (w > bestW) {
        bestW = w;
        code = Number(cs);
      }
    }

    out.push({
      time: times[i],
      precipitation: pItems.length ? Math.round(weightedMean(pItems) * 100) / 100 : null,
      temperature: tItems.length ? Math.round(weightedMean(tItems) * 10) / 10 : null,
      weatherCode: code,
      modelCount: sources,
    });
  }
  return out;
}

// "YYYY-MM-DDTHH:MM" (ora locale della zona) -> minuti assoluti per i confronti
function wallToAbsMinutes(iso) {
  const m = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const days = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
  return Math.round(days * 1440 + Number(m[4]) * 60 + Number(m[5]));
}

function nowWallParts(timezone = 'auto') {
  try {
    const tz = timezone && timezone !== 'auto'
      ? timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    let hour = get('hour');
    if (hour === '24') hour = '00';
    const str = `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
    return { str, abs: wallToAbsMinutes(str), date: str.slice(0, 10) };
  } catch {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const str = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return { str, abs: wallToAbsMinutes(str), date: str.slice(0, 10) };
  }
}

function slotAgreement(slot) {
  const models = slot?.models ? Object.values(slot.models) : [];
  const withData = models.filter(
    (md) => md && (Number.isFinite(md.precipitationProbability) || Number.isFinite(md.precipitation))
  );
  if (withData.length === 0) return null;
  const wet = withData.filter(
    (md) => (md.precipitationProbability || 0) >= 40 || (md.precipitation || 0) >= 0.2
  ).length;
  return Math.round((wet / withData.length) * 100);
}

/**
 * Rileva gli eventi di precipitazione (pioggia / grandine / neve / temporale)
 * nelle prossime `horizonHours` ore, con inizio/fine raffinati al quarto d'ora.
 */
export function detectPrecipitationEvents(hourly = [], minutely15 = null, timezone = 'auto', horizonHours = 48) {
  if (!hourly || hourly.length === 0) return [];
  const now = nowWallParts(timezone);
  if (now.abs === null) return [];
  const horizonAbs = now.abs + horizonHours * 60;

  const isWetHour = (h) =>
    (h.precipitationProbability || 0) >= 40 ||
    (h.precipitation || 0) >= 0.2 ||
    PRECIP_CODES.has(h.weatherCode);

  // Raggruppa slot umidi contigui in eventi
  const groups = [];
  let cur = [];
  for (const h of hourly) {
    const abs = wallToAbsMinutes(h.time);
    if (abs === null || abs < now.abs - 60 || abs > horizonAbs) continue;
    if (isWetHour(h)) {
      const prevAbs = cur.length ? wallToAbsMinutes(cur[cur.length - 1].time) : null;
      if (cur.length && prevAbs !== null && abs - prevAbs > 61) {
        groups.push(cur);
        cur = [];
      }
      cur.push(h);
    } else if (cur.length) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);

  const qSlots = (minutely15 || [])
    .map((q) => ({ ...q, abs: wallToAbsMinutes(q.time) }))
    .filter((q) => q.abs !== null)
    .sort((a, b) => a.abs - b.abs);

  const events = [];
  for (const slots of groups) {
    const startAbs = wallToAbsMinutes(slots[0].time);
    const endAbs = wallToAbsMinutes(slots[slots.length - 1].time) + 60;
    if (endAbs <= now.abs) continue; // già finito

    const cats = slots.map((s) => categorizePrecip(s.weatherCode));
    const type = cats.includes('hail') ? 'hail'
      : cats.includes('snow') ? 'snow'
        : cats.includes('storm') ? 'storm' : 'rain';

    const agreements = slots.map(slotAgreement).filter((a) => a !== null);
    const agreement = agreements.length
      ? Math.round(agreements.reduce((a, b) => a + b, 0) / agreements.length)
      : null;

    const totalMm = Math.round(slots.reduce((s, h) => s + (h.precipitation || 0), 0) * 10) / 10;
    const peakHour = slots.reduce((b, h) => ((h.precipitation || 0) > (b.precipitation || 0) ? h : b), slots[0]);
    // Fisica dell'evento dallo slot d'inizio: energia convettiva, quota neve, cm attesi
    const startSlot = slots[0];
    const eventCape = startSlot.cape ?? null;
    const eventSnowLine = startSlot.freezingLevel ?? null;
    const snowCm = Math.round(slots.reduce((s, h) => s + (h.snowfall || 0), 0) * 100) / 100;

    // Raffina inizio/fine al quarto d'ora con la serie 15-min
    let rStart = startAbs;
    let rEnd = endAbs;
    let peakRate = (peakHour.precipitation || 0) / 4; // mm per 15 min equivalenti
    let precise = false;
    if (qSlots.length) {
      const wetQ = qSlots.filter(
        (q) => q.abs >= startAbs - 60 && q.abs <= endAbs + 60 && (q.precipitation || 0) > 0.05
      );
      if (wetQ.length) {
        rStart = wetQ[0].abs;
        rEnd = wetQ[wetQ.length - 1].abs + 15;
        peakRate = Math.max(...wetQ.map((q) => q.precipitation || 0));
        precise = true;
      }
    }

    const status = rStart <= now.abs ? 'ongoing' : 'upcoming';
    events.push({
      id: `${type}_${String(slots[0].time).slice(0, 10)}_${String(slots[0].time).slice(11, 13)}`,
      type,
      status,
      startAbs: rStart,
      endAbs: Math.max(rEnd, now.abs + 15),
      startTime: String(slots[0].time).slice(11, 16),
      startDate: String(slots[0].time).slice(0, 10),
      countdownMin: Math.max(0, Math.round(rStart - now.abs)),
      endsInMin: Math.max(0, Math.round(Math.max(rEnd, now.abs) - now.abs)),
      agreement,
      totalMm,
      peakRate: Math.round(peakRate * 100) / 100,
      precise,
      cape: eventCape,
      snowLine: eventSnowLine,
      snowCm,
      isToday: String(slots[0].time).slice(0, 10) === now.date,
    });
  }

  events.sort((a, b) =>
    (a.status === 'ongoing' ? 0 : 1) - (b.status === 'ongoing' ? 0 : 1) || a.startAbs - b.startAbs
  );
  return events.slice(0, 4);
}

export function intensityLabel(mmPer15) {
  if (mmPer15 < 0.3) return 'debole';
  if (mmPer15 < 1) return 'moderata';
  if (mmPer15 < 2.5) return 'forte';
  return 'violenta';
}
