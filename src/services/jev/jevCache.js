// Cache server-side breve per le decisioni Jev: piu' utenti sulla stessa
// localita' e sullo stesso forecast NON devono produrre una chiamata ciascuno.
//
// La chiave dipende da: coordinate arrotondate + timestamp del forecast (ora) +
// tipo di analisi + versione del payload + (lato server) hash del payload.
// Senza l'hash, chi invia per primo un payload arbitrario per una localita'
// farebbe servire la sua risposta agli altri utenti (cache poisoning):
// il server passa payloadHash = SHA-256 del payload normalizzato (apiGuard).
// TTL configurabile.

import {
  JEV_DEFAULT_CACHE_TTL_MS,
  JEV_MAX_CACHE_ENTRIES,
  JEV_PAYLOAD_VERSION,
} from '../../types/jev.js';

/** Chiave deterministica e sicura (il server la ricalcola, non si fida del client). */
export function buildJevCacheKey({
  latitude,
  longitude,
  forecastTime,
  analysisType = 'forecast',
  payloadVersion = JEV_PAYLOAD_VERSION,
  payloadHash = '',
} = {}) {
  const lat = Number.isFinite(Number(latitude)) ? Number(latitude).toFixed(2) : 'na';
  const lon = Number.isFinite(Number(longitude)) ? Number(longitude).toFixed(2) : 'na';
  // Bucket orario: il forecast raramente cambia entro la stessa ora.
  const time = typeof forecastTime === 'string' && forecastTime.length >= 13
    ? forecastTime.slice(0, 13)
    : 'na';
  const type = typeof analysisType === 'string' && analysisType ? analysisType : 'forecast';
  const hash = typeof payloadHash === 'string' && /^[a-f0-9]{16,64}$/.test(payloadHash)
    ? `:${payloadHash.slice(0, 32)}`
    : '';
  return `jev:v${payloadVersion}:${type}:${lat}_${lon}:${time}${hash}`;
}

/**
 * Cache in-memory con TTL e tetto di dimensione (evita crescita illimitata).
 * `now` iniettabile per i test.
 */
export function createJevCache({
  ttlMs = JEV_DEFAULT_CACHE_TTL_MS,
  maxSize = JEV_MAX_CACHE_ENTRIES,
  now = () => Date.now(),
} = {}) {
  const store = new Map();

  function get(key) {
    const entry = store.get(key);
    if (!entry) return null;
    if (now() >= entry.expiresAt) {
      store.delete(key);
      return null;
    }
    return entry.value;
  }

  function set(key, value, ttl = ttlMs) {
    if (store.size >= maxSize && !store.has(key)) {
      // Eviction FIFO: la voce piu' vecchia.
      const oldest = store.keys().next().value;
      if (oldest !== undefined) store.delete(oldest);
    }
    store.set(key, { value, expiresAt: now() + ttl });
    return value;
  }

  function clear() {
    store.clear();
  }

  return { get, set, clear, get size() { return store.size; } };
}
