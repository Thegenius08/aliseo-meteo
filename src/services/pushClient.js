// Client Web Push — allerte anche a web app chiusa.
// Richiede: service worker registrato, HTTPS (o localhost) e il push-server
// in esecuzione e raggiungibile. Se qualcosa manca, fallisce in silenzio e
// restano attivi banner in-app + notifiche ad app aperta.
// URL server persistito nel modulo centrale storage.js (stessa chiave).

import { KEYS, readString, writeString } from './storage.js';

export const VAPID_PUBLIC_KEY =
  'BEH16SjA_yod4yO1pTSiss0slkIxw_vJTLnQQtlAKIzvfsBXNM00W6NoV4Bs1v1XtTZrK8ST366FwPX78DCTcLU';

// In sviluppo il push-server gira in locale; in PRODUZIONE localhost sarebbe
// il telefono stesso (e una PWA HTTPS non può chiamare http://): quindi senza
// un server HTTPS configurato il push è dichiarato NON disponibile, invece di
// fingere che funzioni. Nessun segreto nel frontend: solo l'URL del server.
function isLocalHost() {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  } catch {
    return false;
  }
}

const DEV_SERVER_URL = 'http://localhost:4174';

export function getPushServerUrl() {
  const configured = readString(KEYS.PUSH_SERVER_URL);
  if (configured) return configured;
  return isLocalHost() ? DEV_SERVER_URL : '';
}

/**
 * Base del backend per le chiamate fetch (JEV, developer).
 * - Locale: http://localhost:4174 (push-server).
 * - Pubblicato (es. Vercel): '' = STESSA ORIGINE -> fetch('/api/...').
 *   Cosi' le funzioni serverless Vercel (/api/*) sono usate senza URL hardcoded.
 */
export function getBackendBase() {
  const url = getPushServerUrl();
  return url ? url.replace(/\/$/, '') : '';
}

export function setPushServerUrl(url) {
  if (typeof url === 'string' && url.trim()) {
    writeString(KEYS.PUSH_SERVER_URL, url.trim());
  }
}

/**
 * Il push può davvero funzionare QUI e ORA?
 * Richiede: server HTTPS configurato (non localhost in produzione), service
 * worker, PushManager, notifiche concesse e contesto sicuro.
 */
export function pushConfigured() {
  const url = getPushServerUrl();
  if (!url) return false;
  if (!pushSupported()) return false;
  try {
    if (location.protocol !== 'https:' && !isLocalHost()) return false;
  } catch {
    return false;
  }
  return true;
}

export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(base64.replace(/-/g, '+').replace(/_/g, '/') + padding);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getReadyRegistration() {
  if (!pushSupported()) return null;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getPushSubscription() {
  const reg = await getReadyRegistration();
  if (!reg?.pushManager) return null;
  try {
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * Sottoscrive il dispositivo al push e registra posizione sul server.
 * Ritorna true se la registrazione è andata a buon fine.
 */
export async function ensurePushSubscription(location) {
  const reg = await getReadyRegistration();
  if (!reg?.pushManager) return false;
  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    return await registerSubscriptionWithServer(sub, location);
  } catch (err) {
    console.warn('Push non attivabile (serve HTTPS + push-server):', err?.message || err);
    return false;
  }
}

async function registerSubscriptionWithServer(subscription, location) {
  const base = getPushServerUrl().replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/api/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription,
        latitude: location?.latitude,
        longitude: location?.longitude,
        label: location?.label || location?.name || '',
      }),
    });
    return res.ok;
  } catch (err) {
    console.warn('Push-server non raggiungibile:', err?.message || err);
    return false;
  }
}

/** Aggiorna solo la posizione legata alla sottoscrizione esistente. */
export async function updatePushLocation(location) {
  const sub = await getPushSubscription();
  if (!sub) return false;
  return registerSubscriptionWithServer(sub, location);
}

/** Disattiva: rimuove dal server e cancella la sottoscrizione locale. */
export async function disablePush() {
  try {
    const sub = await getPushSubscription();
    if (sub) {
      const base = getPushServerUrl().replace(/\/$/, '');
      try {
        await fetch(`${base}/api/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
      } catch {
        // server spento: procedi comunque con la rimozione locale
      }
      try {
        await sub.unsubscribe();
      } catch {
        // già rimossa
      }
    }
  } catch (err) {
    console.warn('Disattivazione push:', err?.message || err);
  }
}
