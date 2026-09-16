// Liquid Glass — servizio centrale di stato e persistenza.
//
// - NESSUN login, solo localStorage (stesse garanzie di storage.js).
// - Chiavi versionate: non toccano le chiavi storiche dell'app.
// - Modalità utente: 'auto' (Automatico, default) | 'glass' (Liquid Glass)
//   | 'classic' (Classico). Il valore storico 'standard' viene migrato a
//   'classic' automaticamente.
// - Intensità: 'soft' (Leggera) | 'normal' (Normale) | 'intense' (Intensa).
// - La modalità EFFETTIVA resta 'glass' | 'standard' (attributo
//   data-lg-effective): tutto il CSS esistente continua a funzionare.

import { readString, writeString } from './storage.js';

export const LG_KEYS = {
  MODE: 'meteo_liquid_glass_mode_v1',
  INTENSITY: 'meteo_liquid_glass_intensity_v1',
};

export const LG_MODES = ['auto', 'glass', 'classic'];
export const LG_INTENSITIES = ['soft', 'normal', 'intense'];

export const LG_DEFAULTS = {
  mode: 'auto',
  intensity: 'normal',
};

/** Temi meteo supportati dal materiale glass (spec §18). */
export const WEATHER_THEMES = [
  'clear',
  'cloudy',
  'rain',
  'storm',
  'snow',
  'fog',
  'sunrise',
  'sunset',
  'night',
];

function sanitizeMode(v) {
  // Migrazione valore storico 'standard' (versioni precedenti) → 'classic'.
  if (v === 'standard') return 'classic';
  return LG_MODES.includes(v) ? v : LG_DEFAULTS.mode;
}

function sanitizeIntensity(v) {
  return LG_INTENSITIES.includes(v) ? v : LG_DEFAULTS.intensity;
}

export function getLiquidGlassMode() {
  try {
    return sanitizeMode(readString(LG_KEYS.MODE) ?? LG_DEFAULTS.mode);
  } catch {
    return LG_DEFAULTS.mode;
  }
}

export function getLiquidGlassIntensity() {
  try {
    return sanitizeIntensity(readString(LG_KEYS.INTENSITY) ?? LG_DEFAULTS.intensity);
  } catch {
    return LG_DEFAULTS.intensity;
  }
}

export function getLiquidGlassSettings() {
  return { mode: getLiquidGlassMode(), intensity: getLiquidGlassIntensity() };
}

export function setLiquidGlassMode(mode) {
  const clean = sanitizeMode(mode);
  try {
    writeString(LG_KEYS.MODE, clean);
  } catch {
    // storage bloccato: l'app continua con lo stato in memoria
  }
  applyLiquidGlassAttributes();
  return clean;
}

export function setLiquidGlassIntensity(intensity) {
  const clean = sanitizeIntensity(intensity);
  try {
    writeString(LG_KEYS.INTENSITY, clean);
  } catch {
    // ignora
  }
  applyLiquidGlassAttributes();
  return clean;
}

/**
 * Rileva il supporto reale a backdrop-filter (incluso -webkit- per Safari).
 * Usato dalla modalità "auto" e per il fallback solido via CSS.
 */
export function supportsBackdropFilter() {
  if (typeof window === 'undefined' || typeof CSS === 'undefined') return true;
  try {
    if (typeof CSS.supports === 'function') {
      return (
        CSS.supports('backdrop-filter', 'blur(1px)') ||
        CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
      );
    }
  } catch {
    // ignora
  }
  return true;
}

/** Euristica "dispositivo compatibile" per la modalità Automatico. */
export function shouldAutoEnable() {
  if (!supportsBackdropFilter()) return false;
  try {
    if (typeof window !== 'undefined' && window.matchMedia) {
      // Se l'utente chiede meno trasparenza o più contrasto, auto = OFF.
      if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return false;
      if (window.matchMedia('(prefers-contrast: more)').matches) return false;
    }
    // a11y-reduce-transparency impostato dall'app → auto = OFF
    if (typeof document !== 'undefined') {
      const html = document.documentElement;
      if (
        html.classList.contains('a11y-reduce-transparency') ||
        html.classList.contains('a11y-high-contrast') ||
        html.classList.contains('a11y-ultra-contrast')
      ) {
        return false;
      }
    }
  } catch {
    // ignora
  }
  return true;
}

/** Risolve la modalità effettiva ('glass' | 'standard'). */
export function resolveEffectiveMode(mode = getLiquidGlassMode()) {
  if (mode === 'glass') return 'glass';
  if (mode === 'classic' || mode === 'standard') return 'standard';
  return shouldAutoEnable() ? 'glass' : 'standard';
}

/**
 * Applica gli attributi su <html> PRIMA/durante il render (no flash):
 * - data-lg-mode: scelta utente (auto|glass|classic)
 * - data-lg-effective: stato reale (glass|standard)
 * - data-lg-intensity: soft|normal|intense
 * - data-lg-theme: weatherTheme (impostato separatamente, qui mai cancellato)
 */
export function applyLiquidGlassAttributes() {
  if (typeof document === 'undefined') return 'glass';
  const { mode, intensity } = getLiquidGlassSettings();
  const effective = resolveEffectiveMode(mode);
  const html = document.documentElement;
  html.setAttribute('data-lg-mode', mode);
  html.setAttribute('data-lg-effective', effective);
  html.setAttribute('data-lg-intensity', intensity);
  if (!html.getAttribute('data-lg-theme')) {
    html.setAttribute('data-lg-theme', 'clear');
  }
  return effective;
}

/** Imposta il tema meteo dinamico su <html> (spec §18). */
export function setWeatherTheme(theme) {
  const clean = WEATHER_THEMES.includes(theme) ? theme : 'clear';
  try {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-lg-theme', clean);
    }
  } catch {
    // ignora
  }
  return clean;
}

/**
 * Mappa tipo meteo + info giorno/notte + posizione solare → weatherTheme.
 *
 * @param {object} opts
 * @param {string} opts.type - tipo da getWeatherInfo (clear, partly-cloudy, cloudy, rain, storm, snow, fog)
 * @param {boolean} opts.isDay
 * @param {number|null} opts.nowMins - minuti del giorno nella timezone della località
 * @param {number|null} opts.riseMins - alba in minuti
 * @param {number|null} opts.setMins - tramonto in minuti
 */
export function resolveWeatherTheme({ type, isDay = true, nowMins = null, riseMins = null, setMins = null } = {}) {
  // Le condizioni "forti" vincono sempre sul momento del giorno.
  if (type === 'storm') return 'storm';
  if (type === 'rain') return 'rain';
  if (type === 'snow') return 'snow';
  if (type === 'fog') return 'fog';
  if (type === 'cloudy') return 'cloudy';

  // Cielo libero o poco nuvoloso: alba / tramonto / notte contano.
  if (typeof nowMins === 'number' && typeof riseMins === 'number' && typeof setMins === 'number') {
    if (nowMins >= riseMins - 45 && nowMins <= riseMins + 60) return 'sunrise';
    if (nowMins >= setMins - 60 && nowMins <= setMins + 45) return 'sunset';
    if (nowMins > setMins + 45 || nowMins < riseMins - 45) return 'night';
    return 'clear';
  }
  if (isDay === false) return 'night';
  return 'clear';
}
