// Utilità di formattazione e conversione unità

export const UNITS = {
  TEMP_C: '°C',
  TEMP_F: '°F',
  WIND_KMH: 'km/h',
  WIND_MS: 'm/s',
  WIND_MPH: 'mph',
  WIND_KNOTS: 'kn',
  RAIN_MM: 'mm',
  RAIN_IN: 'in',
  PRESSURE_HPA: 'hPa',
  VISIBILITY_KM: 'km'
};

export function formatDecimalIt(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(digits).replace('.', ',');
}
export function formatTemp(celsius, unit = 'C') {
  if (!Number.isFinite(celsius)) return '--';
  const val = unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(val)}°${unit}`;
}

export function formatTempNumber(celsius, unit = 'C') {
  if (!Number.isFinite(celsius)) return null;
  const val = unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  return Math.round(val * 10) / 10;
}

export function formatWind(kmh, unit = 'km/h') {
  if (!Number.isFinite(kmh)) return '--';
  switch (unit) {
    case 'm/s':
      return `${formatDecimalIt(kmh / 3.6)} m/s`;
    case 'mph':
      return `${formatDecimalIt(kmh * 0.621371)} mph`;
    case 'kn':
      return `${formatDecimalIt(kmh * 0.539957)} kn`;
    case 'km/h':
    default:
      return `${Math.round(kmh)} km/h`;
  }
}

export function formatPrecipitation(mm, isImperial = false) {
  if (!Number.isFinite(mm)) return '—';
  if (isImperial) return `${formatDecimalIt(mm * 0.0393701, 2)} in`;
  return `${formatDecimalIt(mm)} mm`;
}

export function getWindDirection(deg) {
  if (!Number.isFinite(deg)) return 'N/D';
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const index = Math.round(((deg % 360) / 22.5)) % 16;
  return directions[index];
}

export function formatHour(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

export function formatDayName(isoString, index = 0) {
  if (!isoString) return '';
  if (index === 0) return 'Oggi';
  if (index === 1) return 'Domani';
  
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const dayName = date.toLocaleDateString('it-IT', { weekday: 'short' });
  const dayNum = date.getDate();
  const monthName = date.toLocaleDateString('it-IT', { month: 'short' });
  return `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} ${dayNum} ${monthName}`;
}

export function formatFullDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

export function getUVDescription(uvIndex) {
  if (!Number.isFinite(uvIndex)) return { label: 'Non Disp.', color: 'text-slate-400', badge: 'bg-slate-500/20 text-slate-300 border-slate-500/30', advice: 'Dato non disponibile' };
  if (uvIndex <= 2) return { label: 'Basso', color: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', advice: 'Nessuna protezione particolare richiesta' };
  if (uvIndex <= 5) return { label: 'Moderato', color: 'text-yellow-400', badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30', advice: 'Usa occhiali da sole e crema solare se esposto a lungo' };
  if (uvIndex <= 7) return { label: 'Alto', color: 'text-amber-500', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30', advice: 'Protezione alta necessaria: cappello, occhiali e ombra a mezzogiorno' };
  if (uvIndex <= 10) return { label: 'Molto Alto', color: 'text-red-400', badge: 'bg-red-500/20 text-red-300 border-red-500/30', advice: 'Evita l\'esposizione diretta tra le 11:00 e le 16:00' };
  return { label: 'Estremo', color: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30', advice: 'Pericoloso: resta al chiuso o in zone d\'ombra' };
}

export function getAQIDescription(aqiEuropean) {
  if (!Number.isFinite(aqiEuropean)) return { label: 'N/D', color: 'text-slate-400', badge: 'bg-slate-500/20 text-slate-300 border-slate-500/30', advice: 'Dato non disponibile' };
  if (aqiEuropean <= 20) return { label: 'Ottima', color: 'text-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300', advice: 'Qualità dell\'aria ideale per attività all\'aperto' };
  if (aqiEuropean <= 40) return { label: 'Buona', color: 'text-lime-400', badge: 'bg-lime-500/20 text-lime-300', advice: 'Condizioni favorevoli per tutti' };
  if (aqiEuropean <= 60) return { label: 'Moderata', color: 'text-yellow-400', badge: 'bg-yellow-500/20 text-yellow-300', advice: 'Soggetti sensibili potrebbero avvertire lievi fastidi' };
  if (aqiEuropean <= 80) return { label: 'Scadente', color: 'text-orange-400', badge: 'bg-orange-500/20 text-orange-300', advice: 'Riduci l\'attività fisica prolungata all\'aperto' };
  if (aqiEuropean <= 100) return { label: 'Molto Scadente', color: 'text-red-400', badge: 'bg-red-500/20 text-red-300', advice: 'Qualità dell\'aria nociva: evita sport intenso all\'aperto' };
  return { label: 'Grave', color: 'text-purple-400', badge: 'bg-purple-500/20 text-purple-300', advice: 'Allerta inquinamento: resta in ambienti chiusi' };
}
