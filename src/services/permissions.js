// Macchina a stati dei permessi — fonte di verità: SEMPRE il browser.
// Questo modulo interroga gli stati reali e decide se agire in silenzio,
// aspettare un gesto dell'utente o non disturbare affatto. Non simula mai
// un permesso con il localStorage: lì vive solo lo stato dell'APP
// (flusso completato, ultimo fix reale), mai "granted" inventato.
//
// Compatibilità: dove navigator.permissions manca (Safari/iOS) lo stato è
// 'unknown' e si agisce solo in base a scelte/esiti precedenti registrati.

import { KEYS, readJSON, writeJSON } from './storage.js';

// --- Query stato reale -------------------------------------------------------

/** 'granted' | 'prompt' | 'denied' | 'unknown' (API assente, es. Safari). */
export async function queryGeolocationState() {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return 'unknown';
    }
    const status = await navigator.permissions.query({ name: 'geolocation' });
    if (status?.state === 'granted' || status?.state === 'prompt' || status?.state === 'denied') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

/** 'granted' | 'denied' | 'default' | 'unsupported'. Mai effetti collaterali. */
export function getNotificationState() {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

// --- Record di setup (stato APP, non permessi) --------------------------------

const LOCATION_SETUP_DEFAULT = { completed: false, lastFixAt: 0 };
const NOTIF_SETUP_DEFAULT = { completed: false, enabled: false, at: 0 };

const isSetupShape = (v) => !!v && typeof v === 'object' && typeof v.completed === 'boolean';

export function getLocationSetup() {
  const saved = readJSON(KEYS.LOCATION_SETUP, null, isSetupShape);
  return saved || { ...LOCATION_SETUP_DEFAULT };
}

/** Solo su fix REALE ricevuto dal browser: mai chiamare a sproposito. */
export function recordGpsFix() {
  writeJSON(KEYS.LOCATION_SETUP, { completed: true, lastFixAt: Date.now() });
}

/** Solo su diniego REALE (code 1): il follow si ferma e non riprova da solo. */
export function recordGpsDenied() {
  writeJSON(KEYS.LOCATION_SETUP, { completed: false, lastFixAt: 0 });
}

export function getNotificationSetup() {
  const saved = readJSON(KEYS.NOTIF_SETUP, null, isSetupShape);
  return saved || { ...NOTIF_SETUP_DEFAULT };
}

/** Flusso concluso dall'utente (attivate, solo-banner o avviso di blocco). */
export function recordNotificationSetup(enabled) {
  writeJSON(KEYS.NOTIF_SETUP, { completed: true, enabled: !!enabled, at: Date.now() });
}

export function clearNotificationSetup() {
  writeJSON(KEYS.NOTIF_SETUP, { ...NOTIF_SETUP_DEFAULT });
}

// --- Decisioni ---------------------------------------------------------------

/**
 * Il GPS può partire da solo (mount / ritorno in foreground)?
 * - granted -> sì, silenzioso, nessun popup possibile.
 * - denied -> no, e mai riprovare da soli.
 * - prompt -> no: si aspetta il tap dell'utente (richiesta solo su gesto).
 * - unknown (Safari) -> sì SOLO se l'utente aveva attivato e ottenuto fix
 *   reali in passato; Safari non ripropone se aveva già concesso.
 */
export async function shouldAutoStartGps(isFollowEnabled) {
  const state = await queryGeolocationState();
  if (state === 'granted') return { start: true, state };
  if (state === 'denied' || state === 'prompt') return { start: false, state };
  if (!isFollowEnabled) return { start: false, state };
  return { start: getLocationSetup().completed === true, state };
}
