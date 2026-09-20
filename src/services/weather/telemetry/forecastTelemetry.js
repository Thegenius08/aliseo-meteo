// Telemetria LOCALE del motore (anonima, nessun dato personale).
// Registra per ogni forecast: engine usato, fonti, confidence, uso di JEV,
// latenza JEV, fallback e timestamp. Vive solo nel browser (localStorage) e non
// viene inviata da nessuna parte. Nessuna coordinata, nessun identificativo.

import { readJSON, writeJSON } from '../../storage.js';

const TELEMETRY_KEY = 'meteo_engine_telemetry_v1';
const MAX_RECORDS = 50;

/** Campi ammessi: evita di registrare per errore dati personali. */
function sanitize(record = {}) {
  return {
    engineUsed: record.engineUsed ?? null,
    sourcesAvailable: record.sourcesAvailable ?? null,
    sourcesUsed: record.sourcesUsed ?? null,
    confidence: record.confidence ?? null,
    jevUsed: record.jevUsed ?? false,
    jevLatency: record.jevLatency ?? null,
    fallbackUsed: record.fallbackUsed ?? null,
    timestamp: record.timestamp || new Date().toISOString(),
  };
}

export function recordForecastTelemetry(record) {
  try {
    const list = readJSON(TELEMETRY_KEY, [], Array.isArray) || [];
    list.push(sanitize(record));
    while (list.length > MAX_RECORDS) list.shift();
    writeJSON(TELEMETRY_KEY, list);
    return true;
  } catch {
    return false;
  }
}

export function getForecastTelemetry() {
  const list = readJSON(TELEMETRY_KEY, [], Array.isArray) || [];
  return list;
}

export function clearForecastTelemetry() {
  return writeJSON(TELEMETRY_KEY, []);
}

/** Statistiche aggregate per la Developer Dashboard. */
export function telemetrySummary() {
  const list = getForecastTelemetry();
  if (list.length === 0) {
    return { runs: 0, advanced: 0, legacy: 0, jevUsed: 0, fallbackRate: null, avgConfidence: null };
  }
  const advanced = list.filter((r) => r.engineUsed === 'advanced').length;
  const jevUsed = list.filter((r) => r.jevUsed).length;
  const confidences = list.map((r) => r.confidence).filter((c) => Number.isFinite(c));
  const avgConfidence = confidences.length
    ? Math.round(confidences.reduce((s, c) => s + c, 0) / confidences.length)
    : null;
  return {
    runs: list.length,
    advanced,
    legacy: list.length - advanced,
    jevUsed,
    fallbackRate: Math.round(((list.length - advanced) / list.length) * 1000) / 1000,
    avgConfidence,
  };
}
