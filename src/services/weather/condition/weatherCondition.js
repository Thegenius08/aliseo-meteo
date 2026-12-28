// CLASSIFICATORE METEO CANONICO — unica fonte di verità per condizione,
// descrizione, icona, animazione e riepilogo.
//
// Problema risolto: prima `weatherCode` (mode dei modelli) guidava icona/testo/
// animazione, mentre quantità di precipitazione, probabilità e copertura
// nuvolosa aggregate restavano separate. Da qui le contraddizioni
// ("pioggia intensa" con icona sole e animazione serena).
//
// Regola: la condizione si deriva dai FENOMENI FISICI aggregati, riconciliando
// il codice meteo del provider. Tutti gli elementi visivi derivano da qui.
//
// NON inventa dati: se un campo manca resta `null` e non viene trattato come 0.
// Soglie di intensità: classi operative (pioggia: WMO; neve: stima operativa),
// non "scientificamente validate".

import { getWeatherInfo } from '../../../utils/weatherCodes.js';

// Tipi "canvas" accettati dalle animazioni (WeatherCanvas).
export const CANVAS_TYPES = ['clear', 'partly-cloudy', 'cloudy', 'rain', 'snow', 'storm', 'fog'];

// Soglie accumulate (mm/h pioggia, cm/h neve).
export const RAIN_INTENSITY = { drizzle: 0.5, light: 2.5, moderate: 7.6 };
export const SNOW_INTENSITY = { light: 1, moderate: 4 };

// Copertura nuvolosa (%) → stato del cielo (solo secco).
const CLOUD_BUCKETS = [
  { max: 12, kind: 'clear' },
  { max: 37, kind: 'mostly-clear' },
  { max: 62, kind: 'partly-cloudy' },
  { max: 87, kind: 'mostly-cloudy' },
  { max: 100, kind: 'overcast' },
];

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Codici WMO temporaleschi. */
export function isThunderCode(code) {
  return Number.isFinite(code) && code >= 95;
}

/** Codici neve/pioggia congelantesi (per il fallback quando mancano i campi fisici). */
function codePrecipType(code) {
  if (!Number.isFinite(code)) return null;
  if (code >= 71 && code <= 77) return 'snow';
  if (code === 85 || code === 86) return 'snow';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'mixed';
  if (code >= 51 && code <= 69) return 'rain';
  if (code >= 80 && code <= 82) return 'rain';
  return null;
}

function cloudKindFromCover(cover) {
  for (const b of CLOUD_BUCKETS) {
    if (cover <= b.max) return b.kind;
  }
  return 'overcast';
}

function rainIntensityFromAmount(mm) {
  if (mm < RAIN_INTENSITY.drizzle) return 'drizzle';
  if (mm < RAIN_INTENSITY.light) return 'light';
  if (mm < RAIN_INTENSITY.moderate) return 'moderate';
  return 'heavy';
}

function snowIntensityFromAmount(cm) {
  if (cm < SNOW_INTENSITY.light) return 'light';
  if (cm < SNOW_INTENSITY.moderate) return 'moderate';
  return 'heavy';
}

function intensityFromCode(code) {
  if (!Number.isFinite(code)) return null;
  if (code === 51 || code === 53 || code === 55) return code === 55 ? 'moderate' : 'drizzle';
  if (code === 61) return 'light';
  if (code === 63) return 'moderate';
  if (code === 65) return 'heavy';
  if (code === 80) return 'light';
  if (code === 81) return 'moderate';
  if (code === 82) return 'heavy';
  if (code === 71) return 'light';
  if (code === 73) return 'moderate';
  if (code === 75 || code === 77) return 'heavy';
  if (code === 85) return 'moderate';
  if (code === 86) return 'heavy';
  return null;
}

const LABELS = {
  'rain.drizzle': 'Pioviggine',
  'rain.light': 'Pioggia debole',
  'rain.moderate': 'Pioggia moderata',
  'rain.heavy': 'Pioggia intensa',
  'snow.light': 'Neve debole',
  'snow.moderate': 'Nevicata moderata',
  'snow.heavy': 'Forte nevicata',
  'mixed.default': 'Pioggia e neve',
  'storm.default': 'Temporale',
  'storm.hail': 'Temporale con grandine',
  'fog.default': 'Nebbia',
  'clear.default': 'Cielo Sereno',
  'mostly-clear.default': 'Prevalentemente Sereno',
  'partly-cloudy.default': 'Parzialmente Nuvoloso',
  'mostly-cloudy.default': 'Nuvoloso',
  'overcast.default': 'Coperto',
};

function pickIcon(type, kind, intensity, isDay, code) {
  if (type === 'storm') {
    if (code === 96 || code === 99) return 'CloudHail';
    return 'CloudLightning';
  }
  if (type === 'rain') {
    if (kind === 'drizzle' || intensity === 'drizzle') return 'CloudDrizzle';
    if (intensity === 'heavy') return 'CloudRainWind';
    return 'CloudRain';
  }
  if (type === 'snow') {
    if (intensity === 'heavy') return 'Snowflake';
    return 'CloudSnow';
  }
  if (type === 'fog') return 'CloudFog';
  if (type === 'cloudy' || kind === 'unknown') return 'Cloud';
  if (type === 'partly-cloudy') return isDay ? 'CloudSun' : 'CloudMoon';
  // clear / mostly-clear
  if (kind === 'mostly-clear') return isDay ? 'SunDim' : 'CloudMoon';
  return isDay ? 'Sun' : 'Moon';
}

/** Mappa la condizione canonica al tipo "canvas" (animazione). */
function canvasTypeFor({ thunder, precipType, hasPrecip, fog, cloudKind }) {
  if (thunder) return 'storm';
  if (hasPrecip) {
    if (precipType === 'snow') return 'snow';
    return 'rain'; // rain + mixed
  }
  if (fog) return 'fog';
  if (cloudKind === 'partly-cloudy') return 'partly-cloudy';
  if (cloudKind === 'mostly-cloudy' || cloudKind === 'overcast' || cloudKind === 'unknown') return 'cloudy';
  return 'clear';
}

/**
 * Classifica una previsione (ora/giorno/attuale) in una condizione canonica.
 *
 * @param {object} r record normalizzato. Campi opzionali (null = mancante):
 *   weatherCode, precipitation, precipitationProbability, snowfall,
 *   cloudCover, temperature, windGusts, cape, visibility
 * @param {boolean} r.isDay
 * @returns {object} condizione canonica
 */
export function classifyWeatherCondition(r = {}) {
  const code = num(r.weatherCode);
  const isDay = r.isDay !== false;
  const info = code === null
    ? { label: 'Dato non disponibile', icon: 'Cloud', nightIcon: 'Cloud', theme: 'cloudy', nightTheme: 'cloudy', description: 'Dato non disponibile', type: 'unknown' }
    : getWeatherInfo(code, isDay);

  const precipAmount = num(r.precipitation);
  const snowAmount = num(r.snowfall);
  const prob = num(r.precipitationProbability);
  const cloud = num(r.cloudCover);
  const temp = num(r.temperature);
  const cape = num(r.cape);

  const hasPhysical =
    precipAmount !== null || snowAmount !== null || cloud !== null;
  if (code === null && !hasPhysical) {
    return { source: 'none', type: 'unknown', kind: 'unknown', label: 'Dato non disponibile', icon: 'Cloud', intensity: null, precipType: null, precipAmount: null, precipProbability: prob, cloudCover: null, possiblePrecip: false, dataQuality: 'none', reason: 'no code, no physical data' };
  }

  // --- Caso "solo codice": riproduce la classificazione WMO del provider ---
  if (!hasPhysical) {
    const type = info.type;
    const intensity = intensityFromCode(code);
    return {
      source: 'code',
      type,
      kind: type,
      label: info.label,
      icon: info.activeIcon,
      intensity,
      precipType: type === 'snow' ? 'snow' : type === 'rain' ? 'rain' : null,
      precipAmount: null,
      precipProbability: prob,
      cloudCover: null,
      possiblePrecip: false,
      dataQuality: prob !== null ? 'partial' : 'code-only',
      reason: `code ${code} -> ${type}`,
    };
  }

  // --- Evidenza fisica di precipitazione ---
  const hasSnow = snowAmount !== null && snowAmount >= 0.1;
  const hasRain = precipAmount !== null && precipAmount >= 0.1;
  const hasMeasuredPrecip = hasSnow || hasRain;
  const amountMissing = precipAmount === null && snowAmount === null;

  // Tipo di precipitazione (neve > mista > pioggia), guidato da neve/temperatura.
  let precipType = null;
  if (hasSnow) precipType = 'snow';
  else if (hasRain) {
    if (temp !== null && temp <= 0.5) precipType = 'snow';
    else if (temp !== null && temp <= 2.5) precipType = 'mixed';
    else precipType = 'rain';
  } else if (amountMissing) {
    precipType = codePrecipType(code);
  }

  // Temporale: codice WMO prioritario; CAPE come rinforzo solo con pioggia misurata.
  const thunder =
    isThunderCode(code) ||
    (cape !== null && cape >= 1500 && hasMeasuredPrecip && (prob === null || prob >= 50));

  // Presenza effettiva di precipitazione.
  let hasPrecip = hasMeasuredPrecip;
  let possiblePrecip = false;
  if (!hasMeasuredPrecip) {
    if (amountMissing) {
      // Nessuna misura: ci si fida del codice del provider (non è "invenzione").
      hasPrecip = precipType !== null;
    } else {
      // Misura presente ma trascurabile: NON dichiara pioggia.
      // Se la probabilità è ELEVATA, segnala "possibile" (incertezza, non certezza).
      possiblePrecip = prob !== null && prob >= 60;
      hasPrecip = false;
    }
  }
  if (thunder) hasPrecip = true;

  // Nebbia: solo se non piove/nevica e il codice lo indica.
  const fog = !hasPrecip && (code === 45 || code === 48);

  // Stato del cielo (solo se asciutto).
  let cloudKind = fog ? 'fog' : (cloud !== null ? cloudKindFromCover(cloud) : (info.type === 'cloudy' ? 'overcast' : info.type === 'partly-cloudy' ? 'partly-cloudy' : info.type === 'unknown' ? 'unknown' : 'clear'));
  // Se il provider indica precipitazione probabile ma la stima di nuvolosità è
  // bassa/assente, non si mostra un cielo sereno con "possibili piogge":
  // si passa a nuvoloso (evita icona sole + testo piovoso).
  if (possiblePrecip && (cloud === null || cloudKind === 'clear' || cloudKind === 'mostly-clear')) {
    cloudKind = 'mostly-cloudy';
  }

  const type = canvasTypeFor({ thunder, precipType, hasPrecip, fog, cloudKind });

  // Intensità.
  let intensity = null;
  if (hasPrecip) {
    if (precipType === 'snow') intensity = snowAmount !== null ? snowIntensityFromAmount(snowAmount) : intensityFromCode(code) || 'moderate';
    else if (precipType === 'mixed') intensity = intensityFromCode(code) || (precipAmount !== null ? rainIntensityFromAmount(precipAmount) : 'moderate');
    else intensity = precipAmount !== null ? rainIntensityFromAmount(precipAmount) : (intensityFromCode(code) || 'moderate');
  }

  // Etichetta.
  let label;
  if (type === 'storm') label = (code === 96 || code === 99) ? LABELS['storm.hail'] : LABELS['storm.default'];
  else if (hasPrecip && precipType === 'snow') label = LABELS[`snow.${intensity}`] || LABELS['snow.moderate'];
  else if (hasPrecip && precipType === 'mixed') label = LABELS['mixed.default'];
  else if (hasPrecip) label = LABELS[`rain.${intensity}`] || LABELS['rain.moderate'];
  else if (possiblePrecip) label = `${LABELS[`${cloudKind}.default`] || info.label}, possibili piogge`;
  else label = cloudKind === 'unknown' ? 'Dato non disponibile' : (LABELS[`${cloudKind}.default`] || info.label);

  const icon = pickIcon(type, cloudKind, intensity, isDay, code);

  const dataQuality =
    (precipAmount !== null || snowAmount !== null) && cloud !== null && temp !== null
      ? 'full'
      : 'partial';

  return {
    source: 'physical',
    type,
    kind: hasPrecip ? type : cloudKind,
    label,
    icon,
    intensity,
    precipType,
    precipAmount,
    precipProbability: prob,
    cloudCover: cloud,
    possiblePrecip,
    dataQuality,
    reason: `precip=${precipAmount}mm snow=${snowAmount}cm prob=${prob}% cloud=${cloud}% temp=${temp} code=${code} -> ${type}${intensity ? '/' + intensity : ''}${possiblePrecip ? ' (possible)' : ''}`,
  };
}
