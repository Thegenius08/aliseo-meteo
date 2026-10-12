// Planner PURO degli avvisi meteo (nessun effetto collaterale).
//
// Trasforma i dati di MeteoConsensus (già calcolati dal motore previsionale) in
// una lista di eventi notificabili. La parte nativa (Swift) si limita a
// programmarli: qui vive TUTTA la logica meteo, così è testabile e non
// duplicata. Se i dati non bastano per un evento, l'evento NON viene creato.

/** Categorie di avviso supportate. */
export const NOTIF_CATEGORIES = ['rain', 'heavyRain', 'storm', 'wind', 'frost'];

export const DEFAULT_NOTIF_PREFS = {
  enabled: false,
  categories: { rain: true, heavyRain: true, storm: true, wind: true, frost: true },
  thresholds: {
    rainProb: 50, // % probabilità pioggia per "pioggia in arrivo"
    rainAmount: 0.5, // mm/h per "pioggia in arrivo"
    heavyRainAmount: 5, // mm/h per "pioggia intensa"
    windGust: 60, // km/h raffiche per "vento forte"
    frostTemp: 0, // °C soglia gelo
  },
  leadHours: 24, // finestra di pianificazione (ore da adesso)
  quietHours: { enabled: false, start: 22, end: 7 },
};

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Offset (minuti a est di UTC) del fuso `timezone` in un dato istante. */
function tzOffsetMinutes(timezone, date) {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const parts = dtf.formatToParts(date);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const asUTC = Date.UTC(
      Number(map.year), Number(map.month) - 1, Number(map.day),
      Number(map.hour) % 24, Number(map.minute), Number(map.second),
    );
    return (asUTC - date.getTime()) / 60000;
  } catch {
    return 0;
  }
}

/**
 * Converte una stringa "wall clock" locale della località (es. "2026-09-20T13:00")
 * nell'istante assoluto ISO-8601. Gestisce l'offset del fuso e (riprova) l'ora legale.
 */
export function wallToAbsoluteIso(wallStr, timezone = 'auto') {
  if (typeof wallStr !== 'string') return null;
  const m = wallStr.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const guessUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0);
  const tz = timezone && timezone !== 'auto' ? timezone : undefined;
  if (!tz) return new Date(guessUtc).toISOString();
  let offset = tzOffsetMinutes(tz, new Date(guessUtc));
  let abs = guessUtc - offset * 60000;
  offset = tzOffsetMinutes(tz, new Date(abs));
  abs = guessUtc - offset * 60000;
  return new Date(abs).toISOString();
}

function localHour(wallStr) {
  const m = typeof wallStr === 'string' ? wallStr.match(/T(\d{2}):/) : null;
  return m ? Number(m[1]) : null;
}

function stampId(wallStr) {
  const m = wallStr.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2})/);
  return m ? `${m[1]}${m[2]}${m[3]}${m[4]}` : 'x';
}

function inQuietHours(hour, quiet) {
  if (!quiet || !quiet.enabled || hour === null) return false;
  const { start, end } = quiet;
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end; // finestra che scavalca la mezzanotte
}

function labelHour(wallStr) {
  const m = wallStr.match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : '';
}

/**
 * @param {object} input
 * @param {object} input.weatherData dati unificati ({ hourly: [...] })
 * @param {object} input.prefs preferenze (DEFAULT_NOTIF_PREFS)
 * @param {number} input.nowMs istante corrente (ms)
 * @param {string} input.timezone IANA tz della località
 * @param {string} input.locationKey chiave stabile della località (per l'id)
 * @returns {Array<{id,category,title,body,triggerAt,url}>} ordinati per orario
 */
export function planWeatherNotifications({
  weatherData,
  prefs = DEFAULT_NOTIF_PREFS,
  nowMs = Date.now(),
  timezone = 'auto',
  locationKey = 'loc',
} = {}) {
  const hourly = Array.isArray(weatherData?.hourly) ? weatherData.hourly : [];
  if (hourly.length === 0 || !prefs || prefs.enabled !== true) return [];

  const cats = { ...DEFAULT_NOTIF_PREFS.categories, ...(prefs.categories || {}) };
  const th = { ...DEFAULT_NOTIF_PREFS.thresholds, ...(prefs.thresholds || {}) };
  const leadHours = Number(prefs.leadHours) > 0 ? Number(prefs.leadHours) : DEFAULT_NOTIF_PREFS.leadHours;
  const quiet = { ...DEFAULT_NOTIF_PREFS.quietHours, ...(prefs.quietHours || {}) };
  const horizonMs = nowMs + leadHours * 3600 * 1000;
  const minLeadMs = nowMs + 5 * 60 * 1000;

  const events = [];
  const fired = new Set();

  for (const h of hourly) {
    const wall = h?.time;
    if (typeof wall !== 'string') continue;
    const iso = wallToAbsoluteIso(wall, timezone);
    if (!iso) continue;
    const absMs = Date.parse(iso);
    if (!Number.isFinite(absMs) || absMs < minLeadMs || absMs > horizonMs) continue;
    const hour = localHour(wall);
    const time = labelHour(wall);
    const stamp = stampId(wall);

    const pushOnce = (category, title, body) => {
      if (fired.has(category)) return;
      if (!cats[category]) return;
      if (inQuietHours(hour, quiet)) return;
      fired.add(category);
      events.push({
        id: `aliseo.${category}.${locationKey}.${stamp}`,
        category,
        title,
        body,
        triggerAt: iso,
        url: `#avvisi-${category}`,
      });
    };

    const precip = num(h.precipitation);
    const prob = num(h.precipitationProbability);
    const gust = num(h.windGusts);
    const temp = num(h.temperature);
    const code = num(h.weatherCode);

    if (precip !== null && precip >= th.heavyRainAmount) {
      pushOnce('heavyRain', 'Pioggia intensa prevista', `Accumuli fino a ${precip} mm/h alle ${time}.`);
    }
    if ((prob !== null && prob >= th.rainProb) || (precip !== null && precip >= th.rainAmount)) {
      const detail = prob !== null ? `probabilità ${Math.round(prob)}%` : `${precip} mm/h`;
      pushOnce('rain', 'Pioggia in arrivo', `Verso le ${time} (${detail}).`);
    }
    if (code !== null && code >= 95) {
      pushOnce('storm', 'Temporale previsto', `Possibili tuoni e fulmini verso le ${time}.`);
    }
    if (gust !== null && gust >= th.windGust) {
      pushOnce('wind', 'Raffiche forti', `Raffiche fino a ${Math.round(gust)} km/h verso le ${time}.`);
    }
    if (temp !== null && temp <= th.frostTemp) {
      pushOnce('frost', 'Possibile gelo', `Temperatura fino a ${temp}°C verso le ${time}.`);
    }
  }

  events.sort((a, b) => Date.parse(a.triggerAt) - Date.parse(b.triggerAt));
  return events;
}
