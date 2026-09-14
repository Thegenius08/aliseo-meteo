// Client resiliente: timeout + retry + cache dell'ultima previsione valida.
// Strategia: mostra subito (cache fresca o rete) → completa il resto dopo.
// Mai schermata bianca: se la rete fallisce e c'è cache, si mostra la cache
// con l'età dei dati; solo senza cache si mostra l'errore.

import {
  fetchMultiModelForecast,
  fetchMinutely15,
  fetchAirQuality,
} from './weatherApi';
import { processMinutely15Consensus } from './statisticalEngine';

const CACHE_KEY = 'meteo_last_forecast_v1';
const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 ore: oltre è troppo vecchia

function locKey(loc) {
  if (!loc) return '';
  return `${Number(loc.latitude).toFixed(2)}_${Number(loc.longitude).toFixed(2)}`;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Timeout dopo ${ms}ms`);
      err.code = 'TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function resilient(promiseFactory, { timeoutMs = 20000, retries = 1 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await withTimeout(promiseFactory(), timeoutMs);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export function readForecastCache(loc) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.payload || parsed.locKey !== locKey(loc)) return null;
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeForecastCache(loc, payload) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), locKey: locKey(loc), payload }));
  } catch {
    // storage pieno o privato: la cache è un extra, non un requisito
  }
}

/**
 * Carica previsione + aria + nowcast. Ritorna { forecast, aqi, updatedAt, stale }.
 * - forecast principale: timeout 20s + 1 retry, poi cache valida, poi errore.
 * - aria e nowcast: best-effort, mai bloccanti.
 */
export async function loadForecastData(loc) {
  const tz = loc.timezone || 'auto';
  let forecast;
  let stale = false;
  try {
    forecast = await resilient(
      () => fetchMultiModelForecast(loc.latitude, loc.longitude, tz),
      { timeoutMs: 20000, retries: 1 }
    );
  } catch (err) {
    const cached = readForecastCache(loc);
    if (cached) {
      return { forecast: cached.payload, aqi: null, updatedAt: cached.ts, stale: true };
    }
    throw err;
  }

  // Arricchimenti non bloccanti in parallelo
  const [minutelyRaw, aqi] = await Promise.all([
    fetchMinutely15(loc.latitude, loc.longitude, tz).catch(() => null),
    fetchAirQuality(loc.latitude, loc.longitude, tz).catch(() => null),
  ]);
  forecast.minutely15 = processMinutely15Consensus(minutelyRaw);

  const updatedAt = Date.now();
  writeForecastCache(loc, forecast);
  return { forecast, aqi, updatedAt, stale };
}

export function formatDataAge(updatedAt) {
  if (!updatedAt) return '';
  const min = Math.max(0, Math.round((Date.now() - updatedAt) / 60000));
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  return `${h}h ${min % 60 ? `${min % 60}m ` : ''}fa`;
}
