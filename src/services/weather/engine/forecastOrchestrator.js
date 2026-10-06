// ForecastOrchestrator: decide quale motore usare e garantisce il fallback.
//
//   if advancedEngineAvailable: advanced forecast
//   else: legacy forecast
//
// Il motore avanzato e' COMPLETAMENTE opzionale: se il flag e' spento, se i dati
// core mancano o se l'engine lancia un errore, si usa il legacy senza crash.

import { normalizeOpenMeteoPayload, normalizeMinutely15 } from '../normalization/normalizeModelData.js';
import { synthesizeDerivedItalian } from '../normalization/synthesizeItalian.js';
import { runQualityControl } from '../qualityControl/qualityControl.js';
import { runAdvancedEnsemble } from './advancedEnsembleEngine.js';
import { runLegacyEngine } from './legacyForecastEngine.js';
import { legacyFallback } from '../fallback/forecastFallback.js';
import { MODEL_SOURCES } from '../sources/weatherSources.js';

/** Provenienza delle fonti interrogate realmente (per il REAL SOURCE AUDIT). */
function requestedIdsFromRaw(raw) {
  if (!raw?.hourly) return [];
  const keys = Object.keys(raw.hourly);
  const ids = [];
  for (const s of MODEL_SOURCES) {
    if (s.providerType === 'derived') continue;
    if (keys.some((k) => k.endsWith(`_${s.openMeteoModel}`))) ids.push(s.id);
  }
  return ids;
}

function buildRequestedSources(request, { coreRaw, extendedRaw, minutelyRaw } = {}) {
  const list = [];
  if (request?.core?.ids) {
    for (const id of request.core.ids) list.push({ id, latencyMs: request.core.latencyMs ?? null, origin: 'core' });
  } else {
    for (const id of requestedIdsFromRaw(coreRaw)) list.push({ id, latencyMs: null, origin: 'core' });
  }
  if (request?.extended?.ids) {
    for (const id of request.extended.ids) list.push({ id, latencyMs: request.extended.latencyMs ?? null, origin: 'extended' });
  } else if (extendedRaw) {
    for (const id of requestedIdsFromRaw(extendedRaw)) list.push({ id, latencyMs: null, origin: 'extended' });
  }
  if (minutelyRaw) list.push({ id: 'nowcast_minutely15', latencyMs: request?.minutelyLatencyMs ?? null, origin: 'nowcast' });
  return list;
}

function datasetFromRaw(raw, horizonHours) {
  const normalized = normalizeOpenMeteoPayload(raw, { horizonHours });
  return runQualityControl(normalized);
}

function mergeDatasets(base, extra) {
  const times = base.times;
  const indexByTime = new Map(times.map((t, i) => [t, i]));
  const sources = { ...base.sources };

  for (const [id, source] of Object.entries(extra.sources || {})) {
    if (!source.hasAny) continue;
    const values = {};
    for (const [variable, series] of Object.entries(source.values || {})) {
      if (!Array.isArray(series)) {
        values[variable] = null;
        continue;
      }
      const aligned = new Array(times.length).fill(null);
      extra.times.forEach((t, i) => {
        const j = indexByTime.get(t);
        if (j !== undefined && Number.isFinite(series[i])) aligned[j] = series[i];
      });
      values[variable] = aligned.some((v) => Number.isFinite(v)) ? aligned : null;
    }
    sources[id] = { ...source, values };
  }

  const available = Object.values(sources).filter((s) => s.hasAny).length;
  return { times, sources, availableSourceCount: available, usedSourceCount: available };
}

function observationsFromRaw(raw) {
  const current = raw?.current;
  if (!current) return {};
  const map = {
    temperature: 'temperature_2m',
    apparentTemperature: 'apparent_temperature',
    relativeHumidity: 'relative_humidity_2m',
    precipitation: 'precipitation',
    pressureMsl: 'pressure_msl',
    windSpeed: 'wind_speed_10m',
    windGusts: 'wind_gusts_10m',
    cloudCover: 'cloud_cover',
  };
  const out = {};
  for (const [key, field] of Object.entries(map)) {
    if (Number.isFinite(current[field])) out[key] = current[field];
  }
  return out;
}

/**
 * @returns {Promise<{engine:'advanced'|'legacy', advanced?:object, consensus?:object, reason?:string}>}
 */
export async function runForecastOrchestrator(input = {}) {
  const {
    coreRaw,
    extendedRaw,
    minutelyRaw,
    location,
    horizonHours = 72,
    flags = {},
    skill = null,
    jevTransport,
    request = null,
    requestTime = null,
    lastCalibrationAt = null,
    now,
    includeLegacyConsensus = true,
  } = input;

  if (!flags.ENABLE_50_SOURCE_ENSEMBLE || !coreRaw) {
    return legacyFallback(coreRaw, 'advanced_disabled', { location });
  }

  try {
    let merged = datasetFromRaw(coreRaw, horizonHours);
    if (extendedRaw) {
      const extended = datasetFromRaw(extendedRaw, horizonHours);
      merged = mergeDatasets(merged, extended);
    }

    const nowcast = normalizeMinutely15(minutelyRaw, merged.times);
    if (nowcast?.hasAny) {
      const qcNowcast = runQualityControl({ times: nowcast.times, sources: { nowcast_minutely15: nowcast } });
      merged.sources.nowcast_minutely15 = qcNowcast.sources.nowcast_minutely15;
    }

    // Sintesi delle fonti italiane derivate (3B Meteo, Aeronautica) sul modello
    // reale che copre l'Italia: cosi' contribuiscono davvero al consenso avanzato.
    const derivedIds = synthesizeDerivedItalian(merged.sources);

    const requestedSources = buildRequestedSources(request, { coreRaw, extendedRaw, minutelyRaw });

    const advanced = await runAdvancedEnsemble({
      sources: merged.sources,
      times: merged.times,
      location,
      horizonHours,
      observations: observationsFromRaw(coreRaw),
      flags,
      skill,
      jevTransport,
      requestedSources,
      derivedIds,
      requestTime,
      lastCalibrationAt,
      now,
    });

    // Dati insufficienti (0 fonti o nessun valore numerico) -> legacy.
    const hasNumbers = Array.isArray(advanced?.hourly) && advanced.hourly.some((h) => Number.isFinite(h.temperature));
    if (!advanced || (advanced.diagnostics?.sourcesAvailable ?? 0) < 1 || !hasNumbers) {
      return legacyFallback(mergedRawPayload(coreRaw, extendedRaw), 'insufficient_sources', { location });
    }

    // Il consensus legacy usa TUTTE le fonti disponibili (core+estese), pesate
    // per posizione. In produzione e' ridondante: forecastClient ha gia' il
    // consensus dal fetch core e legge solo `advanced`. `includeLegacyConsensus`
    // (default true, per test/diagnostica) evita il ricalcolo nella UI reale.
    const consensus = includeLegacyConsensus
      ? runLegacyEngine(mergedRawPayload(coreRaw, extendedRaw), { location }).consensus
      : undefined;
    return { engine: 'advanced', advanced, consensus };
  } catch (err) {
    const fallback = legacyFallback(coreRaw, 'advanced_error', { location });
    return { ...fallback, error: err?.message || String(err) };
  }
}

/** Unisce i payload grezzi core+esteso per il motore legacy (chiavi distinte). */
function mergedRawPayload(coreRaw, extendedRaw) {
  if (!coreRaw) return coreRaw;
  if (!extendedRaw?.hourly) return coreRaw;
  return {
    ...coreRaw,
    hourly: { ...coreRaw.hourly, ...extendedRaw.hourly },
    daily: { ...(coreRaw.daily || {}), ...(extendedRaw.daily || {}) },
    current: { ...(extendedRaw.current || {}), ...(coreRaw.current || {}) },
  };
}
