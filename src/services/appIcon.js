import {
  CloudLightning,
  CloudSun,
  Sun,
  Moon,
  CloudRain,
  Snowflake,
  Wind,
  Droplets,
  Umbrella,
  Rainbow,
  Compass,
  Globe,
} from 'lucide-react';

const STORAGE_KEY = 'meteo_app_icon_v1';

export const APP_ICON_OPTIONS = [
  { id: 'storm', label: 'Fulmine', Icon: CloudLightning, emoji: '⛈️' },
  { id: 'sun-cloud', label: 'Sole e nuvola', Icon: CloudSun, emoji: '⛅' },
  { id: 'sun', label: 'Sole', Icon: Sun, emoji: '☀️' },
  { id: 'moon', label: 'Luna', Icon: Moon, emoji: '🌙' },
  { id: 'rain', label: 'Pioggia', Icon: CloudRain, emoji: '🌧️' },
  { id: 'snow', label: 'Neve', Icon: Snowflake, emoji: '❄️' },
  { id: 'wind', label: 'Vento', Icon: Wind, emoji: '💨' },
  { id: 'drop', label: 'Goccia', Icon: Droplets, emoji: '💧' },
  { id: 'umbrella', label: 'Ombrello', Icon: Umbrella, emoji: '☂️' },
  { id: 'rainbow', label: 'Arcobaleno', Icon: Rainbow, emoji: '🌈' },
  { id: 'compass', label: 'Bussola', Icon: Compass, emoji: '🧭' },
  { id: 'globe', label: 'Mondo', Icon: Globe, emoji: '🌍' },
];

export const APP_ICON_THEMES = [
  { id: 'sky', label: 'Cielo', gradient: 'from-sky-400 to-blue-600', shadow: 'shadow-sky-500/25', svgFrom: '#38bdf8', svgTo: '#2563eb' },
  { id: 'emerald', label: 'Smeraldo', gradient: 'from-emerald-400 to-teal-600', shadow: 'shadow-emerald-500/25', svgFrom: '#34d399', svgTo: '#0d9488' },
  { id: 'amber', label: 'Ambra', gradient: 'from-amber-400 to-orange-600', shadow: 'shadow-amber-500/25', svgFrom: '#fbbf24', svgTo: '#ea580c' },
  { id: 'violet', label: 'Viola', gradient: 'from-violet-400 to-purple-600', shadow: 'shadow-violet-500/25', svgFrom: '#a78bfa', svgTo: '#9333ea' },
  { id: 'rose', label: 'Rosa', gradient: 'from-rose-400 to-red-600', shadow: 'shadow-rose-500/25', svgFrom: '#fb7185', svgTo: '#dc2626' },
  { id: 'slate', label: 'Notte', gradient: 'from-slate-500 to-slate-800', shadow: 'shadow-slate-500/25', svgFrom: '#64748b', svgTo: '#1e293b' },
];

export const APP_ICON_DEFAULTS = { icon: 'storm', theme: 'sky' };

export function getAppIcon() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...APP_ICON_DEFAULTS };
    const parsed = JSON.parse(raw);
    const validIcon = APP_ICON_OPTIONS.some((o) => o.id === parsed.icon);
    const validTheme = APP_ICON_THEMES.some((t) => t.id === parsed.theme);
    return {
      icon: validIcon ? parsed.icon : APP_ICON_DEFAULTS.icon,
      theme: validTheme ? parsed.theme : APP_ICON_DEFAULTS.theme,
    };
  } catch {
    return { ...APP_ICON_DEFAULTS };
  }
}

export function saveAppIcon(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch (e) {
    console.warn('Errore salvataggio icona app:', e);
  }
}

export function resetAppIcon() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // noop
  }
  return { ...APP_ICON_DEFAULTS };
}

export function getAppIconDef(iconId) {
  return APP_ICON_OPTIONS.find((o) => o.id === iconId) || APP_ICON_OPTIONS[0];
}

export function getAppIconTheme(themeId) {
  return APP_ICON_THEMES.find((t) => t.id === themeId) || APP_ICON_THEMES[0];
}

/**
 * Aggiorna la favicon del browser con l'icona scelta
 * (rettangolo gradiente + emoji, così funziona senza build di asset).
 */
export function applyAppIconFavicon(value) {
  if (typeof document === 'undefined') return;
  try {
    const def = getAppIconDef(value?.icon);
    const theme = getAppIconTheme(value?.theme);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${theme.svgFrom}'/><stop offset='1' stop-color='${theme.svgTo}'/></linearGradient></defs><rect x='2' y='2' width='60' height='60' rx='14' fill='url(#g)' stroke='white' stroke-opacity='0.4' stroke-width='2'/><text x='32' y='42' font-size='30' text-anchor='middle'>${def.emoji}</text></svg>`;
    const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    let link = document.querySelector("link[rel='icon']");
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'icon');
      document.head.appendChild(link);
    }
    link.setAttribute('type', 'image/svg+xml');
    link.setAttribute('href', url);
  } catch (e) {
    console.warn('Errore aggiornamento favicon:', e);
  }
}
