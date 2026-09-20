// WeatherRegimeClassifier: classifica il regime meteo corrente/finale.
// I pesi delle fonti e la calibrazione delle precipitazioni cambiano in base al
// regime, cosi' i casi semplici (CLEAR_STABLE) non vengono trattati come quelli
// convettivi.

export const WEATHER_REGIMES = [
  'CLEAR_STABLE',
  'PARTLY_CLOUDY',
  'CLOUDY_STABLE',
  'FRONTAL',
  'CONVECTIVE',
  'PRECIPITATING',
  'SNOW',
  'FOG',
  'HEAT',
  'COLD',
  'HIGH_WIND',
  'TRANSITION',
];

const SNOW_CODES = [71, 73, 75, 77, 85, 86];
const STORM_CODES = [95, 96, 99];
const FOG_CODES = [45, 48];

function n(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/**
 * @param {object} input.currentState output di estimateCurrentState
 * @param {object} input.forecast0 primo passo della previsione finale
 */
export function classifyRegime(input = {}) {
  const state = input.currentState || {};
  const f0 = input.forecast0 || {};
  const cloud = state.cloudCover ?? f0.cloudCover ?? null;
  const temp = state.temperature ?? f0.temperature ?? null;
  const precip = n(f0.precipitation, 0);
  const precipProb = n(f0.precipitationProbability, 0);
  const gust = n(state.windGusts ?? f0.windGusts, 0);
  const snowfall = n(f0.snowfall, 0);
  const visibility = f0.visibility ?? null;
  const dry = state.dryScore;
  const storm = state.stormSignal === true;
  const code = f0.weatherCode;

  if (snowfall > 0.2 || SNOW_CODES.includes(code)) return 'SNOW';
  if (STORM_CODES.includes(code) || (storm && precip > 0.2)) return 'CONVECTIVE';
  if ((visibility !== null && visibility < 1000) || FOG_CODES.includes(code)) return 'FOG';
  if ((temp ?? 0) >= 35) return 'HEAT';
  if ((temp ?? 0) <= -10) return 'COLD';
  if (gust >= 70) return 'HIGH_WIND';
  if (precip > 0.2 || precipProb >= 60) {
    return ((cloud ?? 0) >= 70 && gust >= 35) ? 'FRONTAL' : 'PRECIPITATING';
  }
  if (dry !== null && dry >= 0.8 && (cloud ?? 100) <= 20) return 'CLEAR_STABLE';
  if ((cloud ?? 0) <= 35) return 'PARTLY_CLOUDY';
  if ((cloud ?? 0) <= 80) return 'CLOUDY_STABLE';
  return 'TRANSITION';
}

/** Stabilita' 0..1 del regime: alta nei casi semplici, bassa nei convettivi. */
export function regimeStability(regime) {
  switch (regime) {
    case 'CLEAR_STABLE': return 1;
    case 'PARTLY_CLOUDY': return 0.85;
    case 'CLOUDY_STABLE': return 0.7;
    case 'HIGH_WIND':
    case 'HEAT':
    case 'COLD': return 0.7;
    case 'PRECIPITATING': return 0.6;
    case 'SNOW': return 0.55;
    case 'FRONTAL': return 0.5;
    case 'FOG': return 0.5;
    case 'CONVECTIVE': return 0.35;
    default: return 0.6;
  }
}

/**
 * Quanto la calibrazione deve "fidarsi" del segnale asciutto per l'orizzonte:
 * forte a brevissimo termine, si attenua col tempo (il nowcast non copre i giorni).
 */
export function drySignalHorizonWeight(horizonHours) {
  if (horizonHours <= 1) return 1;
  if (horizonHours <= 3) return 0.95;
  if (horizonHours <= 6) return 0.85;
  if (horizonHours <= 12) return 0.7;
  if (horizonHours <= 24) return 0.55;
  if (horizonHours <= 48) return 0.35;
  if (horizonHours <= 72) return 0.22;
  return 0.12;
}
