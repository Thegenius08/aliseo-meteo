// Preferenze degli avvisi nativi iOS: persistenza e sanitizzazione.
// Usa il registry centrale di storage.js (localStorage, nessun account).

import { KEYS, readJSON, writeJSON, removeKey } from './storage.js';
import { DEFAULT_NOTIF_PREFS, NOTIF_CATEGORIES } from './weatherNotificationPlanner.js';

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Scarta valori fuori scala o corrotti, tenendo i default per i campi invalidi. */
export function sanitizeNotifPrefs(raw) {
  const base = DEFAULT_NOTIF_PREFS;
  const input = raw && typeof raw === 'object' ? raw : {};
  const categories = { ...base.categories };
  for (const c of NOTIF_CATEGORIES) {
    if (typeof input.categories?.[c] === 'boolean') categories[c] = input.categories[c];
  }
  const t = input.thresholds || {};
  const thresholds = {
    rainProb: clampNumber(t.rainProb, 0, 100, base.thresholds.rainProb),
    rainAmount: clampNumber(t.rainAmount, 0, 50, base.thresholds.rainAmount),
    heavyRainAmount: clampNumber(t.heavyRainAmount, 0.5, 100, base.thresholds.heavyRainAmount),
    windGust: clampNumber(t.windGust, 10, 200, base.thresholds.windGust),
    frostTemp: clampNumber(t.frostTemp, -30, 15, base.thresholds.frostTemp),
  };
  const quiet = input.quietHours || {};
  return {
    enabled: input.enabled === true,
    categories,
    thresholds,
    leadHours: clampNumber(input.leadHours, 1, 72, base.leadHours),
    quietHours: {
      enabled: quiet.enabled === true,
      start: clampNumber(quiet.start, 0, 23, base.quietHours.start),
      end: clampNumber(quiet.end, 0, 23, base.quietHours.end),
    },
  };
}

export function getNotifPrefs() {
  try {
    const saved = readJSON(KEYS.NATIVE_NOTIF_PREFS, null);
    if (!saved) return { ...DEFAULT_NOTIF_PREFS };
    return sanitizeNotifPrefs(saved);
  } catch {
    return { ...DEFAULT_NOTIF_PREFS };
  }
}

export function saveNotifPrefs(prefs) {
  const clean = sanitizeNotifPrefs(prefs);
  try {
    writeJSON(KEYS.NATIVE_NOTIF_PREFS, clean);
  } catch {
    // storage bloccato: l'app continua con lo stato in memoria
  }
  return clean;
}

export function resetNotifPrefs() {
  removeKey(KEYS.NATIVE_NOTIF_PREFS);
  return { ...DEFAULT_NOTIF_PREFS };
}
