// Client Web Push — allerte anche a web app chiusa.
// Richiede: service worker registrato, HTTPS (o localhost) e il push-server
// in esecuzione e raggiungibile. Se qualcosa manca, fallisce in silenzio e
// restano attivi banner in-app + notifiche ad app aperta.
// URL server persistito nel modulo centrale storage.js (stessa chiave).
//
// Chiave VAPID: la pubblica si chiede al push-server (GET
// /api/vapid-public-key), così chi self-hosta con la PROPRIA coppia di chiavi
// (npm run gen-vapid) funziona senza ricompilare il frontend. Se la chiave
// del server cambia rispetto a quella dell'iscrizione esistente, la vecchia
// iscrizione viene cancellata e rifatta con la nuova chiave.

import { KEYS, readString, writeString } from './storage.js';

/**
 * Chiave pubblica storica, SOLO fallback di compatibilità per push-server
 * vecchi senza GET /api/vapid-public-key (404): quelle installazioni la
 * usavano già e la loro coppia server la corrisponde. Con un server nuovo
 * vince sempre la chiave servita dal server; se il server dichiara push non
 * configurato (503) o è irraggiungibile, niente fallback: iscriversi con una
 * chiave che il server non possiede creerebbe solo un'iscrizione orfana.
 * In produzione Vercel senza URL push-server configurato il push resta
 * dichiarato non disponibile (pushConfigured() === false): le funzioni
 * Vercel servono Jev/Developer same-origin, non il push persistente.
 */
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

/** Chiave VAPID pubblica valida: punto P-256 non compresso (65 byte, 0x04). */
export function isValidVapidPublicKey(key) {
  if (typeof key !== 'string' || key.length < 80 || key.length > 120) return false;
  try {
    const bytes = urlBase64ToUint8Array(key);
    return bytes.length === 65 && bytes[0] === 0x04;
  } catch {
    return false;
  }
}

/**
 * Token di registrazione opzionale (PUSH_REGISTRATION_TOKEN sul server).
 * Se il server lo richiede, il client lo passa da VITE_PUSH_REGISTRATION_TOKEN
 * (build-time). NB: le VITE_* finiscono nel bundle, quindi è un cancello
 * anti-flood per deploy privati/self-hosted, non un segreto forte se il
 * frontend è pubblico. Senza variabile: nessun header, default invariato.
 */
function registrationToken() {
  try {
    const value = import.meta?.env?.VITE_PUSH_REGISTRATION_TOKEN;
    return typeof value === 'string' && value.trim() ? value.trim() : '';
  } catch {
    return '';
  }
}

function pushHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const token = registrationToken();
  if (token) headers['X-Push-Registration-Token'] = token;
  return headers;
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
 * Chiave VAPID pubblica dal push-server configurato.
 * Ritorna la chiave, oppure null se il push non va tentato (server senza
 * chiavi VAPID, irraggiungibile o chiave malformata). Solo un 404 (server
 * vecchio senza l'endpoint) ricade sulla chiave storica di compatibilità.
 */
export async function fetchVapidPublicKey(fetchImpl = fetch) {
  const base = getPushServerUrl().replace(/\/$/, '');
  let res;
  try {
    res = await fetchImpl(`${base}/api/vapid-public-key`, { method: 'GET' });
  } catch (err) {
    console.warn('Push-server non raggiungibile (chiave VAPID):', err?.message || err);
    return null;
  }
  if (res.status === 404) return VAPID_PUBLIC_KEY; // push-server pre-endpoint
  if (!res.ok) return null; // es. 503 push_not_configured
  try {
    const data = await res.json();
    return isValidVapidPublicKey(data?.publicKey) ? data.publicKey : null;
  } catch {
    return null;
  }
}

function applicationServerKeyBytes(subscription) {
  const key = subscription?.options?.applicationServerKey;
  if (!key) return null;
  try {
    return new Uint8Array(key);
  } catch {
    return null;
  }
}

/**
 * true se l'iscrizione esistente usa una chiave diversa da quella del
 * server (rotazione VAPID): va cancellata e rifatta, altrimenti il push
 * service rifiuta gli invii firmati con la nuova coppia. Se il browser non
 * espone la chiave dell'iscrizione non si può verificare: si tiene quella
 * esistente invece di ricrearla a ogni avvio.
 */
export function subscriptionKeyMismatch(subscription, publicKey) {
  const existing = applicationServerKeyBytes(subscription);
  if (!existing) return false;
  let wanted;
  try {
    wanted = urlBase64ToUint8Array(publicKey);
  } catch {
    return false;
  }
  if (existing.length !== wanted.length) return true;
  return existing.some((byte, i) => byte !== wanted[i]);
}

/**
 * Sottoscrive il dispositivo al push e registra posizione sul server.
 * Ritorna true se la registrazione è andata a buon fine.
 */
export async function ensurePushSubscription(location) {
  const reg = await getReadyRegistration();
  if (!reg?.pushManager) return false;
  try {
    const publicKey = await fetchVapidPublicKey();
    if (!publicKey) return false;
    let sub = await reg.pushManager.getSubscription();
    if (sub && subscriptionKeyMismatch(sub, publicKey)) {
      // Chiave ruotata sul server: via la vecchia iscrizione (anche lato
      // server, best-effort) e nuova iscrizione con la chiave corrente.
      const oldEndpoint = sub.endpoint;
      try {
        await sub.unsubscribe();
      } catch {
        // già rimossa dal browser
      }
      await unregisterFromServer(oldEndpoint);
      sub = null;
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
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
      headers: pushHeaders(),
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

async function unregisterFromServer(endpoint) {
  if (!endpoint) return;
  const base = getPushServerUrl().replace(/\/$/, '');
  try {
    await fetch(`${base}/api/unsubscribe`, {
      method: 'POST',
      headers: pushHeaders(),
      body: JSON.stringify({ endpoint }),
    });
  } catch {
    // server spento: l'iscrizione stale verrà potata (410/età)
  }
}

/**
 * Aggiorna la posizione legata all'iscrizione. Passa da
 * ensurePushSubscription così una rotazione della chiave VAPID viene
 * rilevata anche al cambio zona, non solo alla riapertura dell'app.
 */
export async function updatePushLocation(location) {
  return ensurePushSubscription(location);
}

/** Disattiva: rimuove dal server e cancella la sottoscrizione locale. */
export async function disablePush() {
  try {
    const sub = await getPushSubscription();
    if (sub) {
      await unregisterFromServer(sub.endpoint);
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
