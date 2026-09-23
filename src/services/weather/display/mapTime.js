// Cursore temporale unificato della mappa (unica timeline per tutti i layer).
//
// Finestra: -30 min (osservato recente) → +12 h (forecast) rispetto a NOW.
// - NOW iniziale: il cursore parte sull'ora attuale (live-follow), non a -30m.
// - Passato (-30m→NOW): solo dati osservati realmente disponibili.
// - Futuro (NOW→+12h): solo dati previsionali realmente disponibili.
// - Mai timestamp inventati: ogni layer mostra il frame reale piu' vicino
//   (snap all'indietro) e l'etichetta riporta gli orari EFFETTIVI per layer.
// - Ora locale dell'utente per l'UI (niente timezone hardcoded); con data
//   breve quando si supera la mezzanotte.
// - Finestra ricalcolata sull'ora attuale (non quella di apertura app).

export const CURSOR_PAST_MIN = 30;
export const CURSOR_FUTURE_HOURS = 12;
export const CURSOR_STEP_MS = 5 * 60 * 1000;

/** {startMs, endMs} della finestra a partire da un NOW. */
export function buildTimeWindow(nowMs = Date.now()) {
  return {
    startMs: nowMs - CURSOR_PAST_MIN * 60 * 1000,
    endMs: nowMs + CURSOR_FUTURE_HOURS * 60 * 60 * 1000,
  };
}

/** HH:MM locali utente, con data breve se giorno diverso da oggi. */
export function formatCursorTime(timeMs, nowMs = Date.now(), timezone) {
  try {
    const tz = timezone && timezone !== 'auto' ? timezone : undefined;
    const dayFmt = new Intl.DateTimeFormat('it-IT', {
      ...(tz ? { timeZone: tz } : {}), weekday: 'short', day: 'numeric', month: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat('it-IT', {
      ...(tz ? { timeZone: tz } : {}), hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const hhmm = timeFmt.format(new Date(timeMs));
    if (dayFmt.format(new Date(timeMs)) !== dayFmt.format(new Date(nowMs))) {
      return `${dayFmt.format(new Date(timeMs))} ${hhmm}`;
    }
    return hhmm;
  } catch {
    const d = new Date(timeMs);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

function formatOffset(diffMs) {
  const abs = Math.abs(diffMs);
  if (abs < 60 * 1000) return 'Ora attuale';
  const h = Math.floor(abs / 3600000);
  const m = Math.round((abs % 3600000) / 60000);
  const sign = diffMs < 0 ? '-' : '+';
  if (h === 0) return `${sign}${m}m`;
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
}

/** Etichetta completa: "15:00 · Ora attuale" | "16:30 · +1h 30m" | "14:30 · -30m". */
export function formatCursorLabel(selectedMs, nowMs = Date.now(), timezone) {
  return `${formatCursorTime(selectedMs, nowMs, timezone)} · ${formatOffset(selectedMs - nowMs)}`;
}

/**
 * Indice del frame reale piu' vicino SENZA superare l'istante (mai futuro
 * inventato). frames: [{time}] con time ISO o ms. Ritorna -1 se vuoto.
 */
export function snapFrameIndex(frames, selectedMs) {
  if (!Array.isArray(frames) || frames.length === 0) return -1;
  const toMs = (t) => (typeof t === 'number' ? t : new Date(t).getTime());
  let best = -1;
  let bestMs = -Infinity;
  frames.forEach((f, i) => {
    const ms = toMs(f.time ?? f);
    if (!Number.isFinite(ms)) return;
    if (ms <= selectedMs && ms > bestMs) {
      best = i;
      bestMs = ms;
    }
  });
  // Selezionato prima del primo frame: mostra il primo (dichiarato in UI).
  if (best === -1) {
    let first = -1;
    let firstMs = Infinity;
    frames.forEach((f, i) => {
      const ms = toMs(f.time ?? f);
      if (Number.isFinite(ms) && ms < firstMs) {
        first = i;
        firstMs = ms;
      }
    });
    return first;
  }
  return best;
}

/** Istante effettivo mostrato da un layer (null se nessun frame). */
export function effectiveFrameTime(frames, selectedMs) {
  const i = snapFrameIndex(frames, selectedMs);
  if (i < 0) return null;
  const t = frames[i].time ?? frames[i];
  const ms = typeof t === 'number' ? t : new Date(t).getTime();
  return Number.isFinite(ms) ? ms : null;
}
