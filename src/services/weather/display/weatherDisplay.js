// FONTE DI VERITA' UNICA per la rappresentazione meteo in UI.
//
// Pipeline obbligatoria (nessun componente decide da solo):
//
//   modelli meteo
//         ↓  (normalizzazione: weatherCode gia' unificato dall'adapter)
//   weather condition unificata (WMO_CODES)
//         ↓
//   day/night (stringhe wall-clock "THH:MM" in ora locale della localita':
//   nessun `new Date().getHours()` del dispositivo, DST-safe)
//         ↓
//   icona + testo + sfondo + effetti (tutto dallo stesso oggetto display)
//         ↓
//   UI
//
// Le icone giorno/notte, i temi e i tipi restano definiti in
// utils/weatherCodes.js e services/liquidGlass.js: qui NON si duplicano, si
// compongono in un unico oggetto coerente + validazione anti-stati-impossibili.

import { WMO_CODES, getWeatherInfo } from '../../../utils/weatherCodes.js';
import { resolveWeatherTheme } from '../../liquidGlass.js';
import { classifyWeatherCondition } from '../condition/weatherCondition.js';

// Finestre solari uniche (le stesse usate dal canvas): alba/tramonto hanno
// priorita' solo a cielo libero o poco nuvoloso (vedi resolveWeatherTheme).
export const SUN_WINDOW = { riseBefore: 45, riseAfter: 60, setBefore: 60, setAfter: 45, duskAfter: 90 };

// Icone che non devono MAI apparire di notte (hanno variante lunare dedicata).
const DAY_ONLY_ICONS = new Set(['Sun', 'SunDim', 'CloudSun']);

/** Minuti del giorno da "YYYY-MM-DDTHH:MM" (ora locale della localita'). */
export function wallMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  const mins = Number(match[1]) * 60 + Number(match[2]);
  return Number.isFinite(mins) && mins >= 0 && mins < 24 * 60 ? mins : null;
}

/**
 * Giorno/notte per un istante wall-clock rispetto ad alba/tramonto wall-clock.
 * Nessuna timezone del dispositivo coinvolta: le stringhe sono gia' locali.
 */
export function isDayAtWall(timeStr, sunriseStr, sunsetStr, fallback = true) {
  const t = wallMinutes(timeStr);
  const rise = wallMinutes(sunriseStr);
  const set = wallMinutes(sunsetStr);
  if (t === null || rise === null || set === null) return fallback;
  return t >= rise && t < set;
}

/**
 * Fallback giorno/notte dall'ora locale quando alba/tramonto NON sono
 * disponibili: 06:00-20:00 = giorno. Evita di mostrare il SOLE di notte
 * solo perche' mancava l'orario solare.
 */
export function fallbackDayFromWall(timeStr) {
  const m = wallMinutes(timeStr);
  if (m === null) return true;
  return m >= 360 && m < 1200;
}

/**
 * Ora attuale come "YYYY-MM-DDTHH:MM" nel fuso della localita' (non del device).
 */
export function getNowWallString(timezone) {
  try {
    const tz = timezone && timezone !== 'auto'
      ? timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    let hour = get('hour');
    if (hour === '24') hour = '00'; // mezzanotte esatta in alcuni browser
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  } catch {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

/** Fase solare unificata (stesse finestre del canvas). */
export function timePhaseAt(timeMins, riseMins, setMins) {
  if (![timeMins, riseMins, setMins].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return 'unknown';
  }
  if (timeMins >= riseMins - SUN_WINDOW.riseBefore && timeMins <= riseMins + SUN_WINDOW.riseAfter) return 'sunrise';
  if (timeMins > riseMins + SUN_WINDOW.riseAfter && timeMins < setMins - SUN_WINDOW.setBefore) return 'day';
  if (timeMins >= setMins - SUN_WINDOW.setBefore && timeMins <= setMins + SUN_WINDOW.setAfter) return 'sunset';
  if (timeMins > setMins + SUN_WINDOW.setAfter && timeMins <= setMins + SUN_WINDOW.duskAfter) return 'dusk';
  return 'night';
}

/** Classe di sfondo CSS dalla fase + condizione (stessa sorgente dell'icona). */
export function backgroundClassFor(display) {
  const type = display?.condition;
  if (type === 'storm') return 'bg-weather-stormy';
  if (type === 'rain') return 'bg-weather-rainy';
  if (type === 'snow') return 'bg-weather-snowy';
  if (type === 'fog') return 'bg-weather-foggy';
  if (type === 'cloudy') return 'bg-weather-cloudy';
  switch (display?.timePhase) {
    case 'sunrise': return 'bg-weather-sunrise';
    case 'day': return 'bg-weather-sunny';
    case 'sunset': return 'bg-weather-sunset';
    case 'dusk': return 'bg-weather-dusk';
    case 'night': return 'bg-weather-clear-night';
    default: return display?.isDay === false ? 'bg-weather-clear-night' : 'bg-weather-sunny';
  }
}

/**
 * Risolve la rappresentazione completa e coerente di UNA previsione.
 * @param {object} input
 * @param {number} input.code weather code WMO unificato
 * @param {string|null} input.time "YYYY-MM-DDTHH:MM" locali (null = adesso)
 * @param {string|null} input.sunrise alba locali
 * @param {string|null} input.sunset tramonto locali
 * @param {string} input.timezone fuso localita' (solo per time null = adesso)
 * @param {boolean} input.fallbackIsDay se mancano gli orari solari
 */
export function resolveWeatherDisplay({
  code = null,
  time = null,
  sunrise = null,
  sunset = null,
  timezone = 'auto',
  fallbackIsDay = null,
  // Campi fisici opzionali per la classificazione canonica (null = mancante):
  precipitation = null,
  precipitationProbability = null,
  snowfall = null,
  cloudCover = null,
  temperature = null,
  windGusts = null,
  cape = null,
  visibility = null,
} = {}) {
  const timeStr = typeof time === 'string' ? time : getNowWallString(timezone);
  // Se mancano alba/tramonto, il fallback NON e' "giorno": si deriva dall'ora
  // locale (06-20). Cosi' di notte esce la LUNA anche senza orari solari.
  const resolvedFallback = typeof fallbackIsDay === 'boolean'
    ? fallbackIsDay
    : fallbackDayFromWall(timeStr);
  const isDay = isDayAtWall(timeStr, sunrise, sunset, resolvedFallback);
  const timePhase = timePhaseAt(wallMinutes(timeStr), wallMinutes(sunrise), wallMinutes(sunset));

  // CLASSIFICAZIONE CANONICA UNICA: descrizione, icona, animazione e riepilogo
  // derivano tutti da qui (mai logiche parallele).
  const condition = classifyWeatherCondition({
    weatherCode: code,
    precipitation,
    precipitationProbability,
    snowfall,
    cloudCover,
    temperature,
    windGusts,
    cape,
    visibility,
    isDay,
  });

  const type = condition.type;
  const info = Number.isFinite(code) ? getWeatherInfo(code) : { description: 'Dato non disponibile' };
  const active = Number.isFinite(code) ? getWeatherInfo(code, isDay) : { activeTheme: 'cloudy' };
  const theme = resolveWeatherTheme({
    type,
    isDay,
    nowMins: wallMinutes(timeStr),
    riseMins: wallMinutes(sunrise),
    setMins: wallMinutes(sunset),
  });

  const display = {
    code,
    time: timeStr,
    isDay,
    isNight: !isDay,
    timePhase,
    // Condizione canonica (unica fonte).
    kind: condition.kind,
    condition: type,
    label: condition.label,
    description: info.description,
    icon: condition.icon,
    intensity: condition.intensity,
    precipType: condition.precipType,
    precipAmount: condition.precipAmount,
    precipProbability: condition.precipProbability,
    cloudCover: condition.cloudCover,
    possiblePrecip: condition.possiblePrecip,
    dataQuality: condition.dataQuality,
    conditionReason: condition.reason,
    theme: active.activeTheme,
    glassTheme: theme,
    isRain: type === 'rain',
    isSnow: type === 'snow',
    isStorm: type === 'storm',
    isFog: type === 'fog',
    isCloudy: type === 'cloudy' || type === 'partly-cloudy',
    isClear: type === 'clear' || type === 'partly-cloudy',
    effects: {
      rain: type === 'rain' || type === 'storm',
      snow: type === 'snow',
      storm: type === 'storm',
      fog: type === 'fog',
      cloud: type === 'cloudy' || type === 'partly-cloudy',
    },
  };
  display.background = backgroundClassFor(display);
  return display;
}

/**
 * Validazione anti-stati-impossibili. Ritorna la lista delle violazioni
 * (vuota = coerente). Usata dai test e come assert in sviluppo.
 */
export function validateDisplay(display) {
  const violations = [];
  if (!display || typeof display !== 'object') return ['display assente'];
  if (display.isNight && DAY_ONLY_ICONS.has(display.icon)) {
    violations.push(`isNight=true con icona diurna ${display.icon}`);
  }
  if ((display.isRain || display.isStorm) && display.condition === 'clear') {
    violations.push('pioggia/temporale con condition clear');
  }
  if (display.condition === 'clear' && (display.effects.rain || display.effects.snow || display.effects.storm)) {
    violations.push('effetti precipitazione con condition clear');
  }
  if (display.isStorm && !display.effects.storm) violations.push('storm senza effetto storm');
  if (display.isRain && !display.effects.rain) violations.push('rain senza effetto rain');
  if (display.isSnow && !display.effects.snow) violations.push('snow senza effetto snow');
  if (display.isFog && !display.effects.fog) violations.push('fog senza effetto fog');
  if (display.isNight && display.background === 'bg-weather-sunny') {
    violations.push('sfondo diurno con isNight=true');
  }
  if (!display.isNight && display.background === 'bg-weather-clear-night' && display.timePhase !== 'night' && display.timePhase !== 'unknown') {
    violations.push('sfondo notturno con isNight=false');
  }
  return violations;
}

/**
 * Badge JEV: SOLO se la calibrazione ha realmente elaborato la previsione
 * (advanced.diagnostics.jev.applied === true). Skip/fallback/cache-miss senza
 * applied NON mostrano il badge. Nessuna attribuzione oraria inventata: il
 * flag e' a livello di forecast.
 */
export function shouldShowJevBadge(advanced) {
  return advanced?.diagnostics?.jev?.applied === true;
}

export { WMO_CODES };
