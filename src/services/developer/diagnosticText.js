// Testi diagnostici semantici per il Developer Dashboard (solo presentazione).
//
// Mappa i dati REALI esistenti (audit, diagnostica, telemetria) in stati leggibili:
// mai valori inventati, mai numeri stimati. Ogni funzione restituisce solo testo
// (o { text, tone }) derivato dall'input: null/assente non diventa mai un errore.

/** Stato semantico di una sorgente da riga di Source Audit (punto 8). */
export function auditRowState(row) {
  if (!row) return 'Non monitorata';
  if (row.used && row.valid) return 'Utilizzata';
  if (!row.requested) return 'Non richiesto';
  if (row.exclusionReason === 'failed_no_data') return 'Nessun dato';
  if (row.exclusionReason === 'invalid_data') return 'Dato non valido';
  if (row.valid && !row.used) return 'Disponibile, non utilizzata';
  if (!row.eligible) return 'Non idonea (copertura)';
  return 'Errore sorgente';
}

/** Riga Radar nel pannello Motore avanzato (punto 2). */
export function radarText(radarDiag, radarRow) {
  if (radarDiag?.available) {
    const mm = radarDiag.maxIntensityMm ?? 'nessun dato';
    return `${radarDiag.signal} · ${mm} mm/15m`;
  }
  if (radarDiag?.signal === 'disabled') return 'Non richiesto';
  return auditRowState(radarRow);
}

/** Riga Nowcast: stato corrente dry/wet oppure stato audit (punto 2). */
export function nowcastText(nowcastState, nowcastRow) {
  if (nowcastState === 'dry' || nowcastState === 'wet') return nowcastState;
  return auditRowState(nowcastRow);
}

/** Pioggia 1h/3h: MAI confondere 0 mm con dato assente (punto 5). */
export function rainText(valueMm, nowcastRow) {
  if (valueMm !== null && valueMm !== undefined) return `${valueMm} mm`;
  if (nowcastRow && !nowcastRow.requested) return 'Non richiesto';
  if (nowcastRow?.exclusionReason === 'failed_no_data') return 'Nessun dato (fonte non disponibile)';
  return 'Nessun dato';
}

/** Model run time: Open-Meteo non lo espone (sempre null reale, punto 3). */
export function modelRunTimeText(value) {
  if (typeof value === 'string' && value) return value.replace('T', ' ').slice(0, 19);
  return 'Non disponibile (non esposto da Open-Meteo)';
}

/** Current observation time: assente perche' non richiesta (punto 4). */
export function observationTimeText(value, obsRow) {
  if (typeof value === 'string' && value) return value.replace('T', ' ').slice(0, 19);
  if (obsRow && !obsRow.requested) return 'Non richiesto (observation_current non richiesta)';
  return 'Nessun dato';
}

/**
 * Sorgente dell'ultima previsione a livello forecast (punto 6): NON usa il
 * lastSource del backend (che resta 'jev' anche quando l'ultima previsione ha
 * saltato JEV). `skipped_simple_stable` => Advanced Ensemble, mai "jev".
 */
export function forecastSourceText({ diag, engineIsAdvanced } = {}) {
  if (!diag) return 'Non ancora disponibile';
  if (diag.jev?.applied) return 'JEV (calibrazione applicata)';
  if (engineIsAdvanced) return 'Advanced Ensemble (statistico)';
  return 'Legacy (fallback)';
}

/** Push server: mai "online" se non esiste nel deployment (punto 7). */
export function pushServerText(pushServer, backend) {
  if (pushServer === 'online') return { text: 'Online', tone: 'ok' };
  if (pushServer === 'offline') return { text: 'Offline (errore)', tone: 'err' };
  if (pushServer === 'unavailable') {
    return {
      text: backend === 'vercel' ? 'Non disponibile su Vercel' : 'Non disponibile',
      tone: 'neutral',
    };
  }
  return { text: 'Non configurato', tone: 'neutral' };
}

/**
 * Coerenza server/backend (diagnostica): il server e' "Online" (verde) SOLO se
 * esiste un backend push persistente realmente operativo (ready). Se il server
 * dichiara online ma il backend non e' pronto, mostrare verde sarebbe falso:
 * stato neutro, mai rosso (modalita' prevista, non errore).
 */
export function pushServerCoherent(pushServer, pushBackend, backend) {
  if (pushServer === 'online' && pushBackend === 'ready') {
    return { text: 'Online', tone: 'ok' };
  }
  if (pushServer === 'online') {
    // Su Vercel non esiste un server push persistente: non e' "in attesa",
    // la funzionalita' non e' disponibile in questa architettura. Neutro, mai errore.
    return {
      text: backend === 'vercel' ? 'Non disponibile su Vercel' : 'Non disponibile',
      tone: 'neutral',
    };
  }
  return pushServerText(pushServer, backend);
}

/** Push backend: unsupported/unconfigured sono configurazione, non errori. */
export function pushBackendText(pushBackend) {
  if (pushBackend === 'ready') return { text: 'Pronto', tone: 'ok' };
  if (pushBackend === 'unsupported') return { text: 'Non configurato (Vercel)', tone: 'neutral' };
  if (pushBackend === 'unconfigured') return { text: 'Non configurato', tone: 'neutral' };
  if (pushBackend === 'error') return { text: 'Errore backend', tone: 'err' };
  return { text: 'Non configurato', tone: 'neutral' };
}

/** Pill JEV: offline = degradato (giallo), disabled = neutro (configurazione). */
export function jevPillState(jev) {
  if (jev === 'online') return { tone: 'ok', label: 'Jev online' };
  if (jev === 'offline') return { tone: 'warn', label: 'Jev degradato (fallback statistico)' };
  if (jev === 'disabled') return { tone: 'neutral', label: 'Jev disabilitato' };
  return { tone: 'neutral', label: 'Jev non ancora disponibile' };
}
