// Client resiliente: timeout + retry + cache dell'ultima previsione valida.
// Strategia: mostra subito (cache fresca o rete) → completa il resto dopo.
// Mai schermata bianca: se la rete fallisce e c'è cache, si mostra la cache
// con l'età dei dati; solo senza cache si mostra l'errore.

import {
  fetchMultiModelForecast,
  fetchMinutely15,
  fetchAirQuality,
  fetchExtendedForecast,
} from './weatherApi';
import { processMinutely15Consensus } from './statisticalEngine';
import { KEYS, readJSON, writeJSON } from './storage.js';
import { resolveFlags, resolveTuning } from './weather/config/featureFlags.js';
import { runForecastOrchestrator } from './weather/engine/forecastOrchestrator.js';
import { adaptForecast } from './weather/adapter/forecastAdapter.js';
import { recordForecastTelemetry } from './weather/telemetry/forecastTelemetry.js';
import { modelIds, extendedModelIds } from './weather/sources/weatherSources.js';

const CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 ore: oltre è troppo vecchia

function locKey(loc) {
  if (!loc) return '';
  return `${Number(loc.latitude).toFixed(2)}_${Number(loc.longitude).toFixed(2)}`;
}

/**
 * Timeout + retry con AbortController REALE: al timeout la richiesta in volo
 * viene abortita (prima la Promise.race la lasciava correre e il retry ne
 * lanciava una seconda in parallelo). Ogni tentativo riceve un signal fresco.
 * La factory deve accettare il signal e passarlo a fetch.
 */
export async function resilient(promiseFactory, { timeoutMs = 20000, retries = 1 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { controller?.abort(); } catch { /* gia' annullato */ }
          const err = new Error(`Timeout dopo ${timeoutMs}ms`);
          err.code = 'TIMEOUT';
          reject(err);
        }, timeoutMs);
      });
      return await Promise.race([promiseFactory(controller?.signal), timeout]);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

const isValidCache = (v) =>
  !!v && typeof v.ts === 'number' && typeof v.locKey === 'string' && !!v.payload?.hourly;

export function readForecastCache(loc) {
  const parsed = readJSON(KEYS.LAST_FORECAST, null, isValidCache);
  if (!parsed || parsed.locKey !== locKey(loc)) return null;
  if (Date.now() - parsed.ts > CACHE_TTL_MS) return null;
  return parsed;
}

function writeForecastCache(loc, payload) {
  // storage pieno o privato: la cache è un extra, non un requisito
  writeJSON(KEYS.LAST_FORECAST, { ts: Date.now(), locKey: locKey(loc), payload });
}

/**
 * Carica previsione + aria + nowcast. Ritorna { forecast, aqi, updatedAt, stale }.
 * - forecast principale: timeout 20s + 1 retry, poi cache valida, poi errore.
 * - aria e nowcast: best-effort, mai bloccanti.
 */
export async function loadForecastData(loc) {
  const tz = loc.timezone || 'auto';
  const requestTime = new Date().toISOString();
  let forecast;
  let stale = false;
  const coreStartedAt = Date.now();
  try {
    forecast = await resilient(
      (signal) => fetchMultiModelForecast(loc.latitude, loc.longitude, tz, { signal, country_code: loc.country_code || null }),
      { timeoutMs: 20000, retries: 1 }
    );
  } catch (err) {
    const cached = readForecastCache(loc);
    if (cached) {
      return { forecast: cached.payload, aqi: null, updatedAt: cached.ts, stale: true };
    }
    throw err;
  }
  const coreLatencyMs = Date.now() - coreStartedAt;

  // Arricchimenti non bloccanti in parallelo
  const flags = resolveFlags();
  const tuning = resolveTuning();
  const settled = await Promise.allSettled([
    fetchMinutely15(loc.latitude, loc.longitude, tz),
    fetchAirQuality(loc.latitude, loc.longitude, tz),
    flags.ENABLE_50_SOURCE_ENSEMBLE
      ? (async () => {
        const started = Date.now();
        const raw = await fetchExtendedForecast(loc.latitude, loc.longitude, tz, {
          forecastDays: tuning.EXTENDED_FORECAST_DAYS,
          timeoutMs: tuning.EXTENDED_FETCH_TIMEOUT_MS,
        });
        return { raw, latencyMs: Date.now() - started };
      })()
      : Promise.resolve(null),
  ]);
  const settledValue = (r) => (r && r.status === 'fulfilled' ? r.value : null);
  const minutelyRaw = settledValue(settled[0]);
  const aqi = settledValue(settled[1]);
  const extendedPayload = settledValue(settled[2]);
  const extendedRaw = extendedPayload?.raw ?? null;
  const extendedLatencyMs = extendedPayload?.latencyMs ?? null;
  const minutely15 = processMinutely15Consensus(minutelyRaw);

  // ForecastOrchestrator: decide tra Advanced Ensemble e Legacy.
  // La UI riceve SEMPRE un unico formato; il motore usato resta nascosto.
  let advanced = null;
  let advancedFallback = null;
  if (flags.ENABLE_50_SOURCE_ENSEMBLE) {
    try {
      const result = await runForecastOrchestrator({
        coreRaw: forecast.raw,
        extendedRaw,
        minutelyRaw,
        location: loc,
        horizonHours: 72,
        flags,
        requestTime,
        includeLegacyConsensus: false,
        request: {
          core: { ids: modelIds(), latencyMs: coreLatencyMs },
          extended: extendedRaw ? { ids: extendedModelIds(), latencyMs: extendedLatencyMs } : null,
          minutelyLatencyMs: null,
        },
      });
      if (result.engine === 'advanced' && result.advanced) {
        advanced = result.advanced;
      } else {
        advancedFallback = result.reason || 'legacy';
      }
    } catch {
      advancedFallback = 'error';
    }
  } else {
    advancedFallback = 'advanced_disabled';
  }

  const unified = adaptForecast({
    consensus: forecast,
    advanced,
    raw: forecast.raw,
    minutely15,
    advancedFallback,
  });
  // Fuso della localita' sul payload: allerte/Jev/nowcast ancorano le finestre
  // "prossime ore" all'ora corrente locale, non a mezzanotte ne' al fuso device.
  unified.timezone = tz;

  try {
    recordForecastTelemetry({
      engineUsed: unified.engine,
      sourcesAvailable: advanced?.diagnostics?.sourcesAvailable ?? null,
      sourcesUsed: advanced?.diagnostics?.sourcesUsed ?? null,
      confidence: unified.current?.confidence?.score ?? null,
      jevUsed: Boolean(advanced?.diagnostics?.jev?.applied),
      jevLatency: advanced?.diagnostics?.jev?.latencyMs ?? null,
      fallbackUsed: unified.engine !== 'advanced',
    });
  } catch {
    // telemetria best-effort: non deve mai rompere il caricamento
  }

  const updatedAt = Date.now();
  writeForecastCache(loc, unified);
  return { forecast: unified, aqi, updatedAt, stale };
}

export function formatDataAge(updatedAt) {
  if (!updatedAt) return '';
  const min = Math.max(0, Math.round((Date.now() - updatedAt) / 60000));
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  return `${h}h ${min % 60 ? `${min % 60}m ` : ''}fa`;
}
