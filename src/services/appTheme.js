// Tema colori — NON cambia l'icona (quella sta nella cartella app-icon/),
// ma ricolora gli effetti atmosferici a schermo (sole, cielo, particelle)
// e gli accenti dell'interfaccia. Salvato in locale, attivo subito.

const STORAGE_KEY = 'meteo_app_theme_v1';

export const APP_THEMES = [
  {
    id: 'sky',
    label: 'Cielo',
    gradient: 'from-sky-400 to-blue-600',
    shadow: 'shadow-sky-500/25',
    canvasFilter: 'none',
    description: 'Blu originale, come il cielo sereno',
  },
  {
    id: 'emerald',
    label: 'Smeraldo',
    gradient: 'from-emerald-400 to-teal-600',
    shadow: 'shadow-emerald-500/25',
    canvasFilter: 'hue-rotate(-50deg)',
    description: 'Atmosfera verde acqua tropicale',
  },
  {
    id: 'amber',
    label: 'Ambra',
    gradient: 'from-amber-400 to-orange-600',
    shadow: 'shadow-amber-500/25',
    canvasFilter: 'hue-rotate(-170deg) saturate(1.2)',
    description: 'Tramonto dorato permanente',
  },
  {
    id: 'violet',
    label: 'Viola',
    gradient: 'from-violet-400 to-purple-600',
    shadow: 'shadow-violet-500/25',
    canvasFilter: 'hue-rotate(60deg)',
    description: 'Notte elettrica al neon',
  },
  {
    id: 'rose',
    label: 'Rosa',
    gradient: 'from-rose-400 to-red-600',
    shadow: 'shadow-rose-500/25',
    canvasFilter: 'hue-rotate(140deg)',
    description: 'Aurora rosata sugli effetti',
  },
  {
    id: 'notte',
    label: 'Notte',
    gradient: 'from-slate-500 to-slate-800',
    shadow: 'shadow-slate-500/25',
    canvasFilter: 'saturate(0.5) brightness(0.85)',
    description: 'Toni spenti da cinema notturno',
  },
];

export const APP_THEME_DEFAULTS = { theme: 'sky' };

export function getAppTheme() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...APP_THEME_DEFAULTS };
    const parsed = JSON.parse(raw);
    const valid = APP_THEMES.some((t) => t.id === parsed.theme);
    return { theme: valid ? parsed.theme : APP_THEME_DEFAULTS.theme };
  } catch {
    return { ...APP_THEME_DEFAULTS };
  }
}

export function saveAppTheme(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch (e) {
    console.warn('Errore salvataggio tema:', e);
  }
}

export function resetAppTheme() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // noop
  }
  return { ...APP_THEME_DEFAULTS };
}

export function getAppThemeDef(themeId) {
  return APP_THEMES.find((t) => t.id === themeId) || APP_THEMES[0];
}
