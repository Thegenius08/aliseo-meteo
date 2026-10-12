// Storage centralizzato — UNICO punto di accesso alla persistenza locale.
// Nessun account, nessun database online, nessun backend: tutto vive nel
// localStorage del dispositivo (Safari iPhone, Chrome, Edge, PWA inclusi).
//
// Regole:
// - le chiavi storiche NON si rinominano mai (altrimenti gli utenti esistenti
//   perderebbero preferiti e posizioni alla prima apertura dopo l'update);
// - ogni lettura è blindata: dato mancante o corrotto -> default sicuro e
//   la voce corrotta viene rimossa per non avvelenare le prossime letture;
// - ogni scrittura è immediata (setItem sincrono) e ignora gli errori
//   (es. navigazione privata con storage bloccato: l'app continua a funzionare).

// --- Chiavi note (non rinominare: compatibilità con le versioni precedenti) ---
export const KEYS = {
  UNIT: 'meteo_unit', // 'C' | 'F'
  ACTIVE_LOCATION: 'meteo_active_location_v3', // ultima zona + città principale
  RECENT_LOCATIONS: 'meteo_recent_locations_v3', // ultime 8 zone
  FAVORITES: 'meteo_consensus_favorites_v3', // città preferite
  ALERTS_ENABLED: 'meteo_alerts_enabled_v3', // 'true' | 'false'
  AUTO_GPS: 'meteo_auto_gps_enabled_v3', // 'true' | 'false'
  A11Y_SETTINGS: 'meteo_a11y_settings_v1', // JSON preferenze interfaccia
  LAST_FORECAST: 'meteo_last_forecast_v1', // JSON { ts, locKey, payload }
  PUSH_SERVER_URL: 'meteo_push_server_url', // URL push-server personale
  // Record di setup (solo stato APP, mai permessi simulati: la fonte di verità
  // resta sempre il browser; servono a non disturbare dopo reinstallazioni
  // e a non richiedere nulla a chi ha già completato il flusso).
  LOCATION_SETUP: 'meteo_location_setup_v1', // JSON { completed, lastFixAt }
  NOTIF_SETUP: 'meteo_notification_setup_v1', // JSON { completed, enabled, at }
  // Preferenze degli avvisi nativi iOS (categorie, soglie, finestra).
  NATIVE_NOTIF_PREFS: 'meteo_native_notif_prefs_v1', // JSON
};

function backend() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // accesso negato (raro): si opera a vuoto senza rompere l'app
  }
  return null;
}

/** Lettura stringa grezza: null se assente o illeggibile. */
export function readString(key) {
  try {
    const store = backend();
    if (!store) return null;
    return store.getItem(key);
  } catch {
    return null;
  }
}

/** Scrittura stringa immediata: ignora gli errori (es. storage bloccato). */
export function writeString(key, value) {
  try {
    const store = backend();
    if (!store) return false;
    store.setItem(key, String(value));
    return true;
  } catch (e) {
    console.warn(`Storage: impossibile salvare ${key}:`, e);
    return false;
  }
}

/** Rimozione voce (es. reset o dato corrotto). */
export function removeKey(key) {
  try {
    backend()?.removeItem(key);
  } catch {
    // ignora
  }
}

/**
 * Lettura JSON sicura: se manca, non è JSON valido o non passa `validate`,
 * rimuove la voce corrotta e ritorna una copia fresca di `fallback`.
 */
export function readJSON(key, fallback, validate) {
  const raw = readString(key);
  if (raw === null || raw === undefined) {
    return structuredCloneSafe(fallback);
  }
  try {
    const parsed = JSON.parse(raw);
    if (typeof validate === 'function' && !validate(parsed)) {
      throw new Error('validazione fallita');
    }
    return parsed;
  } catch (e) {
    console.warn(`Storage: voce corrotta ${key}, uso default:`, e);
    removeKey(key);
    return structuredCloneSafe(fallback);
  }
}

/** Scrittura JSON immediata (oggetti e array). */
export function writeJSON(key, value) {
  try {
    return writeString(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`Storage: impossibile serializzare ${key}:`, e);
    return false;
  }
}

/** Booleani salvati come 'true'/'false': solo 'true' esatto vale true. */
export function readBool(key, fallback = false) {
  const raw = readString(key);
  if (raw === null) return fallback;
  return raw === 'true';
}

export function writeBool(key, value) {
  return writeString(key, value ? 'true' : 'false');
}

function structuredCloneSafe(value) {
  try {
    if (typeof structuredClone === 'function') return structuredClone(value);
  } catch {
    // fallback sotto
  }
  return JSON.parse(JSON.stringify(value));
}

// --- Registro preferenze future -------------------------------------------
// Per aggiungere una NUOVA impostazione non serve toccare l'architettura:
//   definePreference('mia_chiave', default, validate?)
//   getPreference('mia_chiave') / setPreference('mia_chiave', valore)
const registry = new Map();

export function definePreference(key, defaultValue, validate) {
  if (!registry.has(key)) {
    registry.set(key, { defaultValue, validate });
  }
  return key;
}

export function getPreference(key) {
  const entry = registry.get(key);
  const fallback = entry ? entry.defaultValue : null;
  const validate = entry ? entry.validate : undefined;
  const raw = readString(key);
  if (raw === null || raw === undefined) return structuredCloneSafe(fallback);
  // Prova JSON, altrimenti stringa grezza (es. 'C'/'F'): in entrambi i casi
  // il validatore ha l'ultima parola, e i valori rifiutati vengono puliti.
  try {
    const parsed = JSON.parse(raw);
    if (validate && !validate(parsed)) throw new Error('validazione fallita');
    return parsed;
  } catch {
    if (typeof fallback === 'string' && (!validate || validate(raw))) return raw;
    console.warn(`Storage: valore non valido per ${key}, uso default.`);
    removeKey(key);
    return structuredCloneSafe(fallback);
  }
}

export function setPreference(key, value) {
  if (value !== null && typeof value === 'object') return writeJSON(key, value);
  const entry = registry.get(key);
  if (entry?.validate && !entry.validate(value)) {
    console.warn(`Storage: valore non valido per ${key}, ignorato.`);
    return false;
  }
  return writeString(key, value);
}

// Preferenza di esempio già registrata: unità di misura temperatura.
definePreference(KEYS.UNIT, 'C', (v) => v === 'C' || v === 'F');
