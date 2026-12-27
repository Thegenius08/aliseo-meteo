// Guardie condivise per le API Jev pubbliche (Vercel + push-server locale).
//
// Le API /api/jev/* sono anonime per necessita' (le chiama il frontend) ma
// consumano quota Jev a pagamento con la chiave del proprietario: senza
// limiti chiunque puo' bruciarla. Qui: rate limit per IP (in-memory,
// best-effort su serverless: ogni istanza ha il suo contatore, quindi il
// tetto reale e' limit x istanze attive; per un tetto duro serve uno store
// condiviso o il limite di spesa lato provider), allowlist CORS e
// validazione stretta di body/payload (solo i campi che l'app invia davvero).

export const JEV_MAX_BODY_BYTES = 32 * 1024;
export const JEV_MAX_PAYLOAD_BYTES = 16 * 1024;

const ANALYZE_PAYLOAD_KEYS = new Set([
  'models', 'temp', 'precipitation', 'wind', 'thunderstorm_probability',
  'snow_probability', 'official_warning', 'forecast_horizon_hours',
  'statistical_agreement', 'outlier_count',
]);
const CALIBRATE_PAYLOAD_KEYS = new Set([
  'location', 'leadHours', 'ensemble', 'topSignals', 'confidence', 'observationBias',
]);
const META_KEYS = new Set(['latitude', 'longitude', 'forecastTime', 'analysisType', 'payloadVersion']);

// Origini proprie note. La stessa origine della richiesta (Host) e' sempre
// consentita: copre dominio principale, duplicati Vercel e preview senza
// aprire a siti terzi. ATOMS e i duplicati chiamano la propria /api
// same-origin, quindi non serve CORS cross-origin per loro.
const KNOWN_ORIGINS = new Set([
  'https://meteo-consensus-app-1.vercel.app',
  'https://meteo-consensus-app-mp1d.vercel.app',
]);

function isPrivateIpv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return false;
  const [a, b] = parts.map(Number);
  return a === 10 || a === 127 || (a === 192 && b === 168)
    || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

export function isLocalHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1') return true;
  if (host.endsWith('.local')) return true;
  return isPrivateIpv4(host);
}

/**
 * true se l'Origin puo' chiamare le API da browser.
 * Origin assente = same-origin o client non-browser: consentita
 * (la protezione economica e' il rate limit, non il CORS).
 */
export function isAllowedApiOrigin(origin, host) {
  if (!origin) return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (KNOWN_ORIGINS.has(url.origin)) return true;
  if (host && url.host.toLowerCase() === String(host).toLowerCase()) return true;
  return isLocalHostname(url.hostname);
}

export function clientIpFromRequest(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim().slice(0, 64);
  return String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'unknown').slice(0, 64);
}

/** Rate limiter a finestra fissa, in-memory. now iniettabile per i test. */
export function createRateLimiter({ limit = 20, windowMs = 60 * 1000, now = () => Date.now(), maxKeys = 10000 } = {}) {
  const buckets = new Map();
  return {
    check(key) {
      const t = now();
      const bucketKey = String(key || 'unknown');
      let bucket = buckets.get(bucketKey);
      if (!bucket || t >= bucket.resetAt) {
        if (buckets.size >= maxKeys) {
          for (const [k, v] of buckets) if (t >= v.resetAt) buckets.delete(k);
          if (buckets.size >= maxKeys) buckets.clear();
        }
        bucket = { count: 0, resetAt: t + windowMs };
        buckets.set(bucketKey, bucket);
      }
      bucket.count += 1;
      const allowed = bucket.count <= limit;
      return {
        allowed,
        remaining: Math.max(0, limit - bucket.count),
        retryAfterMs: allowed ? 0 : Math.max(0, bucket.resetAt - t),
      };
    },
  };
}

function serializedBytes(value) {
  try {
    return Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
  } catch {
    return Infinity;
  }
}

function validateValue(value, depth, state) {
  if (depth > 6) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= 256;
  if (Array.isArray(value)) {
    if (value.length > 32) return false;
    return value.every((v) => validateValue(v, depth + 1, state));
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    state.keys += keys.length;
    if (state.keys > 200) return false;
    return keys.every((k) => k.length <= 64 && validateValue(value[k], depth + 1, state));
  }
  return false;
}

/**
 * Valida { payload, meta } delle richieste Jev: solo campi noti, dimensioni
 * e profondita' limitate. Il payload reale dell'app e' compatto (<1 KB).
 * Ritorna { ok: true } oppure { ok: false, status, reason }.
 */
export function validateJevRequestBody(data, kind) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (serializedBytes(data) > JEV_MAX_BODY_BYTES) {
    return { ok: false, status: 413, reason: 'payload_too_large' };
  }
  const { payload, meta } = data;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || !meta || typeof meta !== 'object' || Array.isArray(meta)) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  const allowedKeys = kind === 'calibrate' ? CALIBRATE_PAYLOAD_KEYS : ANALYZE_PAYLOAD_KEYS;
  if (Object.keys(payload).some((k) => !allowedKeys.has(k))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (Object.keys(meta).some((k) => !META_KEYS.has(k))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (serializedBytes(payload) > JEV_MAX_PAYLOAD_BYTES) {
    return { ok: false, status: 413, reason: 'payload_too_large' };
  }
  const lat = meta.latitude;
  const lon = meta.longitude;
  if (!(lat === null || lat === undefined || (Number.isFinite(lat) && lat >= -90 && lat <= 90))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!(lon === null || lon === undefined || (Number.isFinite(lon) && lon >= -180 && lon <= 180))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!(meta.forecastTime === null || meta.forecastTime === undefined
    || (typeof meta.forecastTime === 'string' && meta.forecastTime.length <= 40))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!(meta.analysisType === undefined || ['forecast', 'calibration'].includes(meta.analysisType))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!(meta.payloadVersion === undefined || Number.isFinite(meta.payloadVersion))) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  // Campi minimi reali: analyze senza models / calibrate senza ensemble
  // non sono richieste dell'app e non devono consumare quota.
  if (kind !== 'calibrate' && !Number.isFinite(payload.models)) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (kind === 'calibrate' && (!payload.ensemble || typeof payload.ensemble !== 'object')) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!validateValue(payload, 0, { keys: 0 }) || !validateValue(meta, 0, { keys: 0 })) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  return { ok: true };
}
