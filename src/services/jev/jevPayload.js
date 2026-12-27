// Costruzione del payload COMPATTO per Jev (riduzione massima dei token).
//
// Regole:
// - non si invia mai il forecast orario completo (168 ore) ne' i valori grezzi
//   dei singoli modelli;
// - si riusano i dati GIA' aggregati dal motore statistico (consensus.js,
//   statisticalEngine.js, weatherAlerts.js, sources.js): nessun ricalcolo;
// - si inviano solo i campi che servono alla decisione.

import { mean, categorizePrecip } from '../statisticalEngine.js';
import { countActiveSources } from '../sources.js';
import { deriveAlerts, currentHourIndex } from '../weatherAlerts.js';
import { JEV_DEFAULT_HORIZON_HOURS } from '../../types/jev.js';

function round1(n) {
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function numbers(list) {
  return (list || []).filter((v) => Number.isFinite(v));
}

function sumCategories(hourly, wanted) {
  if (hourly.length === 0) return 0;
  const hits = hourly.filter((h) => wanted.includes(categorizePrecip(h?.weatherCode))).length;
  return Math.round((hits / hourly.length) * 100);
}

/**
 * Trasforma il consenso multi-modello in un payload minimale per Jev.
 * @param {object} weatherData output di processMultiModelPayload
 * @param {{horizonHours?: number, timezone?: string, now?: Date|string}} [options]
 */
export function buildJevPayload(weatherData, options = {}) {
  const horizonHours = Math.max(1, Math.round(options.horizonHours ?? JEV_DEFAULT_HORIZON_HOURS));
  const hourly = Array.isArray(weatherData?.hourly) ? weatherData.hourly : [];
  const current = weatherData?.current || {};
  // Orizzonte ancorato all'ora corrente della localita', non a mezzanotte.
  const timezone = options.timezone || weatherData?.timezone || weatherData?.location?.timezone || 'auto';
  const nowIdx = currentHourIndex(hourly, timezone, options.now || new Date());
  const horizon = hourly.slice(nowIdx, nowIdx + horizonHours);

  const temps = numbers(horizon.map((h) => h?.temperature));
  if (temps.length === 0 && Number.isFinite(current.temperature)) temps.push(current.temperature);

  const probs = numbers(horizon.map((h) => h?.precipitationProbability));
  const amounts = numbers(horizon.map((h) => h?.precipitation));
  const winds = numbers(horizon.map((h) => h?.windSpeed));
  if (winds.length === 0 && Number.isFinite(current.windSpeed)) winds.push(current.windSpeed);

  const alerts = safeAlerts(weatherData, { timezone, now: options.now });
  const agreementScore = current?.confidence?.score;

  return {
    models: countActiveSources(weatherData),
    temp: {
      avg: round1(mean(temps)),
      min: temps.length ? round1(Math.min(...temps)) : null,
      max: temps.length ? round1(Math.max(...temps)) : null,
      spread: temps.length ? round1(Math.max(...temps) - Math.min(...temps)) : null,
    },
    precipitation: {
      probability_avg: probs.length ? Math.round(mean(probs)) : null,
      probability_spread: probs.length ? Math.round(Math.max(...probs) - Math.min(...probs)) : null,
      amount_avg: round2(mean(amounts)),
      amount_max: amounts.length ? round2(Math.max(...amounts)) : 0,
    },
    wind: {
      avg: round1(mean(winds)),
      max: winds.length ? round1(Math.max(...winds)) : null,
      gust_max: round1(maxGust(current, winds)),
    },
    thunderstorm_probability: sumCategories(horizon, ['storm', 'hail']),
    snow_probability: sumCategories(horizon, ['snow']),
    official_warning: alerts.some((a) => a.severity !== 'moderata'),
    forecast_horizon_hours: horizonHours,
    statistical_agreement: round2(Number.isFinite(agreementScore) ? agreementScore / 100 : null),
    outlier_count: Array.isArray(current?.outliers) ? current.outliers.length : 0,
  };
}

function maxGust(current, winds) {
  const gust = Number.isFinite(current?.windGusts) ? current.windGusts : null;
  const windMax = winds.length ? Math.max(...winds) : null;
  if (gust === null && windMax === null) return null;
  return Math.max(gust ?? 0, windMax ?? 0);
}

function safeAlerts(weatherData, options = {}) {
  try {
    return deriveAlerts(weatherData, 6, options) || [];
  } catch {
    return [];
  }
}

/**
 * Il payload e' abbastanza completo per una decisione sensata?
 * Dati incompleti NON devono bloccare l'app: si usa il fallback statistico.
 */
export function isJevPayloadUsable(payload) {
  if (!payload) return false;
  if (!Number.isFinite(payload.models) || payload.models < 2) return false;
  if (!payload.temp || !Number.isFinite(payload.temp.avg)) return false;
  if (!Number.isFinite(payload.forecast_horizon_hours) || payload.forecast_horizon_hours < 1) return false;
  return true;
}
