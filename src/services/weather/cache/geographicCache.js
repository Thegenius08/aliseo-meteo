// Cache GEOGRAFICA: chiave = geohash + timestamp + orizzonte + versione payload.
// Riusa la cache TTL gia' esistente (createJevCache) senza duplicare la logica.

import { createJevCache } from '../../jev/jevCache.js';
import { JEV_DEFAULT_CACHE_TTL_MS } from '../../../types/jev.js';

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** Geohash standard (0 = punto, lat/lon). */
export function geohash(lat, lon, precision = 5) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;
  let hash = '';
  let bits = 0;
  let bit = 0;
  let even = true;

  while (hash.length < precision) {
    if (even) {
      const mid = (lonMin + lonMax) / 2;
      if (lon >= mid) { bit = (bit << 1) | 1; lonMin = mid; } else { bit <<= 1; lonMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { bit = (bit << 1) | 1; latMin = mid; } else { bit <<= 1; latMax = mid; }
    }
    even = !even;
    bits += 1;
    if (bits === 5) {
      hash += BASE32[bit];
      bits = 0;
      bit = 0;
    }
  }
  return hash;
}

function timeBucket(forecastTime) {
  if (typeof forecastTime !== 'string' || forecastTime.length < 13) return 'na';
  return forecastTime.slice(0, 13); // YYYY-MM-DDTHH
}

export function buildGeographicKey({
  latitude,
  longitude,
  forecastTime,
  horizonHours = 24,
  payloadVersion = 1,
  precision = 4,
} = {}) {
  return `geo:${geohash(Number(latitude), Number(longitude), precision)}:${timeBucket(forecastTime)}:h${horizonHours}:v${payloadVersion}`;
}

export function createGeographicCache(options = {}) {
  return createJevCache({ ttlMs: JEV_DEFAULT_CACHE_TTL_MS, ...options });
}
