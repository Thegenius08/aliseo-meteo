// Motore allerte meteo locali — derivato dal consenso multi-modello già scaricato.
// Open-Meteo non espone un endpoint allerte, quindi gli avvisi vengono calcolati
// dai dati di consenso (posizione attuale dell'utente, GPS incluso): funzionano
// anche offline e seguono sempre la posizione, senza API aggiuntive.

import { nearestIndex, nowWallClock } from './weather/normalization/temporalAlignment.js';

const STORM_CODES = [95, 96, 99];
const FOG_CODES = [45, 48];
const SNOW_CODES = [71, 73, 75, 77, 85, 86];

export const SEVERITY_RANK = { moderata: 1, alta: 2, estrema: 3 };

function dayKey(iso) {
  return typeof iso === 'string' ? iso.slice(0, 10) : '';
}

function hourLabel(iso) {
  if (typeof iso !== 'string') return '';
  const m = iso.match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : '';
}

function dayLabel(iso, timezone = 'auto', now = new Date()) {
  if (typeof iso !== 'string') return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // "Oggi/domani" nel fuso della LOCALITA', non in quello del dispositivo:
  // gli orari hourly sono wall-clock della localita'.
  const todayKey = nowWallClock(timezone, now instanceof Date ? now : new Date(now)).str.slice(0, 10);
  const diff = Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 86400000);
  if (!Number.isFinite(diff) || diff <= 0) return 'oggi';
  if (diff === 1) return 'domani';
  return d.toLocaleDateString('it-IT', { weekday: 'long', timeZone: 'UTC' });
}

/**
 * Indice dell'ora corrente nella serie hourly (wall-clock della localita').
 * Esportata per riuso/test: le finestre "prossime 12/24h" partono da qui,
 * non da mezzanotte (indice 0).
 */
export function currentHourIndex(hourly, timezone = 'auto', now = new Date()) {
  if (!Array.isArray(hourly) || hourly.length === 0) return 0;
  return nearestIndex(hourly.map((h) => h?.time), timezone, now);
}

/**
 * Calcola le allerte attive dai dati di consenso.
 * @param {object} weatherData {current, hourly[], daily[]}
 * @param {number} [maxAlerts]
 * @param {{timezone?: string, now?: Date|string}} [options] fuso della
 *   localita' e istante di riferimento (default: weatherData.timezone / adesso)
 * @returns {Array} allerte ordinate per gravità poi per tempo
 */
export function deriveAlerts(weatherData, maxAlerts = 6, options = {}) {
  if (!weatherData) return [];
  const { current = {}, hourly = [], daily = [] } = weatherData;
  const alerts = [];
  const timezone = options.timezone || weatherData.timezone || weatherData.location?.timezone || 'auto';
  const now = options.now || options.requestTime || new Date();
  const day = (iso) => dayLabel(iso, timezone, now);
  // Finestre ancorate all'ORA CORRENTE della localita', non a mezzanotte:
  // alle 18:00 le "prossime 12h" sono 18:00-06:00, non 00:00-12:00 gia' passate.
  const nowIdx = currentHourIndex(hourly, timezone, now);
  const next12 = hourly.slice(nowIdx, nowIdx + 12);
  const next24 = hourly.slice(nowIdx, nowIdx + 24);
  const nextDays = daily.slice(0, 3);

  // 1. Temporali (12h)
  const storm = next12.find((h) => STORM_CODES.includes(h.weatherCode));
  if (storm) {
    const violent = storm.weatherCode === 96 || storm.weatherCode === 99;
    alerts.push({
      id: `storm_${dayKey(storm.time)}`,
      type: 'storm',
      severity: violent ? 'estrema' : 'alta',
      title: violent ? 'Temporale violento con grandine' : 'Temporale in arrivo',
      description: `${violent ? 'Rovesci violenti e grandine' : 'Tuoni e fulmini'} attesi verso le ${hourLabel(storm.time)} (${day(storm.time)}). Evita spostamenti non necessari.`,
      code: storm.weatherCode,
      when: `${day(storm.time)} ${hourLabel(storm.time)}`.trim(),
    });
  }

  // 2. Pioggia intensa (24h orarie + accumuli giornalieri)
  const wettestHour = next24.reduce(
    (best, h) => ((h.precipitation || 0) > (best?.precipitation || 0) ? h : best),
    null
  );
  const wetDay = nextDays.find((d) => (d.precipitationSum || 0) >= 15);
  if ((wettestHour?.precipitation || 0) >= 4 || (wetDay?.precipitationSum || 0) >= 15) {
    const mm = wetDay ? wetDay.precipitationSum : wettestHour.precipitation;
    const intensa = (wettestHour?.precipitation || 0) >= 10 || (wetDay?.precipitationSum || 0) >= 30;
    const ref = wetDay || wettestHour;
    alerts.push({
      id: `rain_${dayKey(ref.time)}`,
      type: 'rain',
      severity: intensa ? 'alta' : 'moderata',
      title: intensa ? 'Pioggia intensa' : 'Pioggia in arrivo',
      description: `Accumuli fino a ${Math.round(mm)} mm ${day(ref.time)}${wettestHour && !wetDay ? ` verso le ${hourLabel(ref.time)}` : ''}. Guida con prudenza.`,
      code: ref.weatherCode ?? 61,
      when: day(ref.time),
    });
  }

  // 3. Vento / raffiche
  const gusts = current.windGusts || 0;
  const windyDay = nextDays.find((d) => (d.windSpeedMax || 0) >= 40);
  const windyHour = next12.reduce((best, h) => ((h.windSpeed || 0) > (best?.windSpeed || 0) ? h : best), null);
  if (gusts >= 50 || (windyDay?.windSpeedMax || 0) >= 50 || (windyHour?.windSpeed || 0) >= 50) {
    const kmh = Math.round(Math.max(gusts, windyDay?.windSpeedMax || 0, windyHour?.windSpeed || 0));
    alerts.push({
      id: `wind_${dayKey((windyDay || windyHour || {}).time)}`,
      type: 'wind',
      severity: kmh >= 70 ? 'estrema' : 'alta',
      title: kmh >= 70 ? 'Raffiche pericolose' : 'Vento forte',
      description: `Raffiche fino a ${kmh} km/h. Fissa oggetti su balconi e giardini.`,
      code: null,
      when: day((windyDay || windyHour || {}).time) || 'oggi',
    });
  } else if ((windyDay?.windSpeedMax || 0) >= 40 || (windyHour?.windSpeed || 0) >= 40) {
    alerts.push({
      id: `wind_${dayKey((windyDay || windyHour || {}).time)}`,
      type: 'wind',
      severity: 'moderata',
      title: 'Vento sostenuto',
      description: `Vento fino a ${Math.round(Math.max(windyDay?.windSpeedMax || 0, windyHour?.windSpeed || 0))} km/h. Attenzione in bici e moto.`,
      code: null,
      when: day((windyDay || windyHour || {}).time) || 'oggi',
    });
  }

  // 4. Caldo estremo (3 giorni)
  const hotDay = nextDays.find((d) => (d.tempMax ?? -99) >= 35);
  if (hotDay) {
    const extreme = hotDay.tempMax >= 38;
    alerts.push({
      id: `heat_${dayKey(hotDay.time)}`,
      type: 'heat',
      severity: extreme ? 'estrema' : 'alta',
      title: extreme ? 'Caldo estremo' : 'Ondata di calore',
      description: `Fino a ${Math.round(hotDay.tempMax)}°C ${day(hotDay.time)}. Bevi molto e evita il sole nelle ore centrali.`,
      code: 0,
      when: day(hotDay.time),
    });
  }

  // 5. Gelo (3 giorni)
  const frostDay = nextDays.find((d) => (d.tempMin ?? 99) <= 0);
  if (frostDay) {
    const hard = frostDay.tempMin <= -5;
    alerts.push({
      id: `frost_${dayKey(frostDay.time)}`,
      type: 'frost',
      severity: hard ? 'alta' : 'moderata',
      title: hard ? 'Gelo intenso' : 'Gelate notturne',
      description: `Minime fino a ${Math.round(frostDay.tempMin)}°C ${day(frostDay.time)}. Possibile ghiaccio su strade e marciapiedi.`,
      code: 0,
      when: day(frostDay.time),
    });
  }

  // 6. Nebbia (12h): da codici oppure da visibilità misurata < 1000 m
  const fog = next12.find((h) => FOG_CODES.includes(h.weatherCode));
  if (fog) {
    alerts.push({
      id: `fog_${dayKey(fog.time)}`,
      type: 'fog',
      severity: 'moderata',
      title: 'Nebbia fitta',
      description: `Visibilità ridotta verso le ${hourLabel(fog.time)} (${day(fog.time)}). Usa i fendinebbia.`,
      code: fog.weatherCode,
      when: `${day(fog.time)} ${hourLabel(fog.time)}`.trim(),
    });
  } else if (current.visibility !== null && current.visibility !== undefined && current.visibility < 1000) {
    alerts.push({
      id: `fog_vis_${new Date().toISOString().slice(0, 10)}`,
      type: 'fog',
      severity: 'moderata',
      title: 'Banchi di nebbia',
      description: `Visibilità di ${Math.round(current.visibility)} m in questo momento. Guida con prudenza.`,
      code: 45,
      when: 'ora',
    });
  }

  // 7. Neve (24h)
  const snow = next24.find((h) => SNOW_CODES.includes(h.weatherCode));
  if (snow) {
    const blizzard = snow.weatherCode === 75 || snow.weatherCode === 86;
    alerts.push({
      id: `snow_${dayKey(snow.time)}`,
      type: 'snow',
      severity: blizzard ? 'estrema' : 'alta',
      title: blizzard ? 'Bufera di neve' : 'Nevicate in arrivo',
      description: `${blizzard ? 'Forti accumuli e visibilità scarsa' : 'Fiocchi in arrivo'} ${day(snow.time)} verso le ${hourLabel(snow.time)}. Monta le gomme invernali.`,
      code: snow.weatherCode,
      when: `${day(snow.time)} ${hourLabel(snow.time)}`.trim(),
    });
  }

  alerts.sort(
    (a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || a.when.localeCompare(b.when)
  );
  return alerts.slice(0, maxAlerts);
}

// --- Permessi notifiche di sistema -------------------------------------------

export function notificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!notificationSupported()) return 'denied';
  return Notification.permission;
}

/** Chiede il permesso (solo su gesto utente). Ritorna 'granted' | 'denied' | 'default'. */
export async function requestNotificationPermission() {
  if (!notificationSupported()) return 'denied';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Chiave di dedup per zona: stessa allerta in zona diversa deve rinotificare. */
export function alertNotifyKey(alert, location) {
  const lat = location ? Number(location.latitude).toFixed(1) : 'x';
  const lon = location ? Number(location.longitude).toFixed(1) : 'x';
  return `${lat}_${lon}_${alert.id}`;
}
