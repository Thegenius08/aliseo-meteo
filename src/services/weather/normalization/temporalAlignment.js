// Allineamento TEMPORALE: distingue in modo esplicito
//   modelRunTime (run del modello, non esposto da Open-Meteo -> null)
//   forecastValidTime (l'ora valida scelta, piu' vicina ad adesso)
//   requestTime (quando e' stata fatta la richiesta)
//   currentObservationTime (istante dell'osservazione corrente)
// e seleziona l'ora corrente REALE invece della prima riga del dataset.

export function wallToAbsMinutes(iso) {
  const m = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const days = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
  return Math.round(days * 1440 + Number(m[4]) * 60 + Number(m[5]));
}

/** Ora "da parete" (wall clock) in una data timezone, come stringa locale. */
export function nowWallClock(timezone = 'auto', date = new Date()) {
  try {
    const tz = timezone && timezone !== 'auto' ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    let hour = get('hour');
    if (hour === '24') hour = '00';
    const str = `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
    return { str, abs: wallToAbsMinutes(str) };
  } catch {
    const pad = (n) => String(n).padStart(2, '0');
    const str = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return { str, abs: wallToAbsMinutes(str) };
  }
}

/**
 * Indice dell'ora del dataset piu' vicina all'istante richiesto (requestTime).
 * Non ritorna mai -1: se il dataset e' interamente passato/futuro prende l'estremo.
 */
export function nearestIndex(times, timezone = 'auto', requestTime = new Date()) {
  if (!Array.isArray(times) || times.length === 0) return 0;
  const requestDate = requestTime instanceof Date ? requestTime : new Date(requestTime);
  const now = nowWallClock(timezone, requestDate);
  if (now.abs === null) return 0;

  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const abs = wallToAbsMinutes(times[i]);
    if (abs === null) continue;
    const diff = Math.abs(abs - now.abs);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return best;
}

/**
 * Punteggio di freschezza 0..1 basato sulla distanza tra l'istante richiesto e
 * l'ora valida scelta. 1 = aggiornato, decade se il forecast e' vecchio.
 */
export function freshnessScore(validTimeIso, timezone = 'auto', requestTime = new Date()) {
  const validAbs = wallToAbsMinutes(validTimeIso);
  const req = nowWallClock(timezone, requestTime instanceof Date ? requestTime : new Date(requestTime));
  if (validAbs === null || req.abs === null) return 0.5;
  const ageMinutes = Math.abs(req.abs - validAbs);
  if (ageMinutes <= 60) return 1;
  if (ageMinutes <= 180) return 0.9;
  if (ageMinutes <= 360) return 0.75;
  if (ageMinutes <= 720) return 0.55;
  return 0.35;
}
