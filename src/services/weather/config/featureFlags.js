// Feature flags del motore avanzato.
//
// I flag arrivano da variabili d'ambiente Vite (VITE_*) o, quando il motore gira
// lato Node, da process.env. I default sono sicuri: il motore avanzato e' attivo
// ma ogni livello degrada da solo se i dati/il servizio non sono disponibili.
//
// Uso:
//   import { resolveFlags } from './featureFlags.js';
//   const flags = resolveFlags();          // lettura ambiente
//   resolveFlags({ ENABLE_JEV_MICRO_CALIBRATION: false }); // override (test)

export const DEFAULT_FLAGS = {
  ENABLE_50_SOURCE_ENSEMBLE: true,
  ENABLE_DYNAMIC_WEIGHTING: true,
  ENABLE_OBSERVATION_CORRECTION: true,
  ENABLE_AUTO_CALIBRATION: true,
  ENABLE_RADAR_CORRECTION: true,
  ENABLE_JEV: true,
  ENABLE_JEV_FALLBACK: true,
  ENABLE_JEV_MICRO_CALIBRATION: true,
};

export const DEFAULT_TUNING = {
  JEV_CALIBRATION_TIMEOUT_MS: 1500, // brevissimo: oltre si prosegue senza
  JEV_CALIBRATION_MIN_INTERVAL_MS: 10 * 60 * 1000,
  EXTENDED_FETCH_TIMEOUT_MS: 9000,
  EXTENDED_FORECAST_DAYS: 3,
};

function readEnv(name) {
  const candidates = [`VITE_${name}`, name];
  try {
    const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
    if (env) {
      for (const key of candidates) {
        if (env[key] !== undefined) return env[key];
      }
    }
  } catch {
    // import.meta non disponibile
  }
  try {
    if (typeof process !== 'undefined' && process.env) {
      for (const key of candidates) {
        if (process.env[key] !== undefined) return process.env[key];
      }
    }
  } catch {
    // process non disponibile
  }
  return undefined;
}

function parseBool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (value === true || value === 'true' || value === '1' || value === 1) return true;
  if (value === false || value === 'false' || value === '0' || value === 0) return false;
  return fallback;
}

function parseNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Legge i flag dall'ambiente, applicando eventuali override. */
export function resolveFlags(overrides = {}) {
  const flags = { ...DEFAULT_FLAGS };
  for (const key of Object.keys(DEFAULT_FLAGS)) {
    flags[key] = parseBool(overrides[key] !== undefined ? overrides[key] : readEnv(key), DEFAULT_FLAGS[key]);
  }
  return flags;
}

/** Legge i parametri di tuning (timeout/intervalli) dall'ambiente. */
export function resolveTuning(overrides = {}) {
  const tuning = { ...DEFAULT_TUNING };
  for (const key of Object.keys(DEFAULT_TUNING)) {
    const raw = overrides[key] !== undefined ? overrides[key] : readEnv(key);
    tuning[key] = parseNumber(raw, DEFAULT_TUNING[key]);
  }
  return tuning;
}
