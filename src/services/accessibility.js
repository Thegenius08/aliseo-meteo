// Servizio Accessibilità — preferenze utente persistenti (WCAG 2.2 AA oriented)
// Salva in localStorage e applica classi + font-size su <html>

const STORAGE_KEY = 'meteo_a11y_settings_v1';

export const A11Y_DEFAULTS = {
  fontScale: 100, // % — 85 .. 150
  contrast: 'normal', // 'normal' | 'high' | 'ultra'
  quality: 'auto', // qualità grafica: 'auto' | 'high' | 'medium' | 'low'
  reduceMotion: false,
  boldText: false,
  wideSpacing: false,
  readableFont: false,
  reduceTransparency: false,
  underlineLinks: false,
  highlightFocus: false,
};

const A11Y_CLASSES = [
  'a11y-high-contrast',
  'a11y-ultra-contrast',
  'a11y-reduce-motion',
  'a11y-bold-text',
  'a11y-wide-spacing',
  'a11y-readable-font',
  'a11y-reduce-transparency',
  'a11y-underline-links',
  'a11y-highlight-focus',
];

function detectSystemPreferences() {
  const prefs = {};
  try {
    if (typeof window !== 'undefined' && window.matchMedia) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        prefs.reduceMotion = true;
      }
      if (window.matchMedia('(prefers-contrast: more)').matches) {
        prefs.contrast = 'high';
      }
    }
  } catch {
    // ignora — fallback ai default
  }
  return prefs;
}

export function getA11ySettings() {
  const system = detectSystemPreferences();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...A11Y_DEFAULTS, ...system };
    const parsed = JSON.parse(raw);
    const merged = { ...A11Y_DEFAULTS, ...system, ...parsed };
    // Sanitizza
    merged.fontScale = Math.min(150, Math.max(85, Number(merged.fontScale) || 100));
    if (!['normal', 'high', 'ultra'].includes(merged.contrast)) merged.contrast = 'normal';
    if (!['auto', 'high', 'medium', 'low'].includes(merged.quality)) merged.quality = 'auto';
    return merged;
  } catch {
    return { ...A11Y_DEFAULTS, ...system };
  }
}

export function saveA11ySettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.warn('Errore salvataggio preferenze accessibilità:', e);
  }
}

export function resetA11ySettings() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // noop
  }
  return { ...A11Y_DEFAULTS };
}

export function isA11yCustomized(s) {
  if (!s) return false;
  return (
    s.fontScale !== 100 ||
    s.contrast !== 'normal' ||
    s.quality !== 'auto' ||
    s.reduceMotion ||
    s.boldText ||
    s.wideSpacing ||
    s.readableFont ||
    s.reduceTransparency ||
    s.underlineLinks ||
    s.highlightFocus
  );
}

export function countActiveA11y(s) {
  if (!s) return 0;
  let n = 0;
  if (s.fontScale !== 100) n += 1;
  if (s.contrast !== 'normal') n += 1;
  if (s.quality !== 'auto') n += 1;
  if (s.reduceMotion) n += 1;
  if (s.boldText) n += 1;
  if (s.wideSpacing) n += 1;
  if (s.readableFont) n += 1;
  if (s.reduceTransparency) n += 1;
  if (s.underlineLinks) n += 1;
  if (s.highlightFocus) n += 1;
  return n;
}

/**
 * Applica le impostazioni al DOM:
 * - font-size su <html> (scala rem di Tailwind)
 * - classi a11y-* per contrasto / movimento / leggibilità
 */
export function applyA11ySettings(settings) {
  if (typeof document === 'undefined') return;
  const s = { ...A11Y_DEFAULTS, ...settings };
  const html = document.documentElement;

  // 1. Scala testo — Tailwind usa rem, quindi basta cambiare font-size root
  const px = (16 * s.fontScale) / 100;
  html.style.fontSize = `${px}px`;
  html.style.setProperty('--a11y-font-scale', String(s.fontScale / 100));

  // 2. Pulisci classi precedenti
  A11Y_CLASSES.forEach((c) => html.classList.remove(c));

  // 3. Contrasto
  if (s.contrast === 'high') html.classList.add('a11y-high-contrast');
  if (s.contrast === 'ultra') html.classList.add('a11y-ultra-contrast');

  // 4. Altri toggle
  if (s.reduceMotion) html.classList.add('a11y-reduce-motion');
  if (s.boldText) html.classList.add('a11y-bold-text');
  if (s.wideSpacing) html.classList.add('a11y-wide-spacing');
  if (s.readableFont) html.classList.add('a11y-readable-font');
  if (s.reduceTransparency) html.classList.add('a11y-reduce-transparency');
  if (s.underlineLinks) html.classList.add('a11y-underline-links');
  if (s.highlightFocus) html.classList.add('a11y-highlight-focus');

  // 5. Attributo per CSS / testing
  html.setAttribute('data-a11y-contrast', s.contrast);
  html.setAttribute('data-a11y-font-scale', String(s.fontScale));
}
