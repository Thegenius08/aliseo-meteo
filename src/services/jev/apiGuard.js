// Guardie condivise per le API Jev pubbliche (Vercel + push-server locale).
//
// Le API /api/jev/* sono anonime per necessita' (le chiama il frontend) ma
// consumano quota Jev a pagamento con la chiave del proprietario: senza
// limiti chiunque puo' bruciarla. Qui: rate limit per IP (in-memory,
// best-effort su serverless: ogni istanza ha il suo contatore, quindi il
// tetto reale e' limit x istanze attive; per un tetto duro serve uno store
// condiviso o il limite di spesa lato provider), allowlist CORS e
// validazione stretta di body/payload (solo i campi che l'app invia davvero).
// createSharedRateLimiter usa lo stesso Redis REST (Upstash/Vercel KV) gia'
// previsto per le metriche quando le env sono configurate: contatore unico
// tra istanze serverless. Senza env (o se Redis non risponde) ripiega sul
// limiter in-memory: mai illimitato, mai bloccante per un guasto Redis.

import { createHash } from 'node:crypto';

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
  'https://aliseo-meteo.vercel.app',
  // Vecchio dominio, rimasto attivo come alias dopo la rinomina.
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

function hostnameFromHostHeader(host) {
  const raw = String(host || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    return end > 0 ? raw.slice(1, end) : raw;
  }
  return raw.split(':')[0];
}

/**
 * Le origini localhost/LAN sono consentite solo fuori dai deploy pubblici:
 * in produzione (VERCEL_ENV=production/preview, o Host pubblico) una pagina
 * servita da un server locale sul PC del visitatore non deve poter chiamare
 * le API a pagamento. In dev locale (Host locale/assente) restano consentite.
 * ALLOW_LOCAL_ORIGINS=1 le riabilita esplicitamente (es. test su preview),
 * =0 le vieta sempre.
 */
function localOriginsAllowed(host, env) {
  const explicit = String(env?.ALLOW_LOCAL_ORIGINS ?? '').trim().toLowerCase();
  if (explicit === '1' || explicit === 'true') return true;
  if (explicit === '0' || explicit === 'false') return false;
  const vercelEnv = String(env?.VERCEL_ENV ?? '').trim().toLowerCase();
  if (vercelEnv === 'production' || vercelEnv === 'preview') return false;
  const hostname = hostnameFromHostHeader(host);
  if (hostname && !isLocalHostname(hostname)) return false;
  return true;
}

/**
 * true se l'Origin puo' chiamare le API da browser.
 * Origin assente = same-origin o client non-browser: consentita
 * (la protezione economica e' il rate limit, non il CORS).
 * capacitor:/ionic: consentite solo con host localhost (origin reale della
 * WebView nativa): un sito web normale non puo' inviare quell'Origin.
 */
export function isAllowedApiOrigin(origin, host, env = (typeof process !== 'undefined' ? process.env : {})) {
  if (!origin) return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') return url.hostname === 'localhost';
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (isLocalHostname(url.hostname)) return localOriginsAllowed(host, env);
  if (KNOWN_ORIGINS.has(url.origin)) return true;
  if (host && url.host.toLowerCase() === String(host).toLowerCase()) return true;
  return false;
}

export function clientIpFromRequest(req) {
  // x-real-ip su Vercel e' impostato dalla piattaforma: preferito perche'
  // x-forwarded-for puo' contenere valori prepended dal client su altri
  // proxy. In locale entrambi sono assenti e si usa l'indirizzo del socket.
  const realIp = req?.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim().slice(0, 64);
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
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
    return keys.every((k) => k.length <= 64
      && k !== '__proto__' && k !== 'constructor' && k !== 'prototype'
      && validateValue(value[k], depth + 1, state));
  }
  return false;
}

// --- Validazione semantica -------------------------------------------------
// L'allowlist da sola non basta: un campo noto con tipo/range assurdi
// (temp come oggetto, temperatura 9999) arrivava upstream e poteva anche
// avvelenare la cache condivisa. Qui ogni campo noto ha tipo e range fisico
// ragionevole, modellato sul payload reale del client (jevPayload.js /
// jevCalibrationPayload.js: valori gia' arrotondati, null ammesso dove il
// client lo produce). Campi assenti = ok (payload parziali di test/fallback),
// campi presenti ma sbagliati = 400 prima di qualsiasi chiamata a pagamento.

const isNumOrNull = (v, min, max) => v === null
  || (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max);
const isIntOrNull = (v, min, max) => v === null
  || (Number.isInteger(v) && v >= min && v <= max);

/** Oggetto con sole chiavi note, ognuna validata dal suo checker. */
function checkObject(value, spec) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([k, v]) => Object.hasOwn(spec, k) && typeof spec[k] === 'function' && spec[k](v));
}

const tempC = (v) => isNumOrNull(v, -90, 65); // record terrestri con margine
const spreadC = (v) => isNumOrNull(v, 0, 80);
const pct = (v) => isNumOrNull(v, 0, 100);
const ratio = (v) => isNumOrNull(v, 0, 1);

function validateAnalyzePayload(p) {
  if (!isIntOrNull(p.models, 0, 128)) return false;
  if (p.temp !== undefined && !checkObject(p.temp, {
    avg: tempC, min: tempC, max: tempC, spread: spreadC,
  })) return false;
  if (p.precipitation !== undefined && !checkObject(p.precipitation, {
    probability_avg: pct,
    probability_spread: pct,
    amount_avg: (v) => isNumOrNull(v, 0, 500),
    amount_max: (v) => isNumOrNull(v, 0, 1000),
  })) return false;
  if (p.wind !== undefined && !checkObject(p.wind, {
    avg: (v) => isNumOrNull(v, 0, 400),
    max: (v) => isNumOrNull(v, 0, 500),
    gust_max: (v) => isNumOrNull(v, 0, 600),
  })) return false;
  if (p.thunderstorm_probability !== undefined && !pct(p.thunderstorm_probability)) return false;
  if (p.snow_probability !== undefined && !pct(p.snow_probability)) return false;
  if (p.official_warning !== undefined && typeof p.official_warning !== 'boolean') return false;
  if (p.forecast_horizon_hours !== undefined
    && !isIntOrNull(p.forecast_horizon_hours, 1, 24 * 16)) return false;
  if (p.statistical_agreement !== undefined && !ratio(p.statistical_agreement)) return false;
  if (p.outlier_count !== undefined && !isIntOrNull(p.outlier_count, 0, 128)) return false;
  return true;
}

function validateCalibratePayload(p) {
  if (p.location !== undefined && !checkObject(p.location, {
    lat: (v) => isNumOrNull(v, -90, 90),
    lon: (v) => isNumOrNull(v, -180, 180),
  })) return false;
  if (p.leadHours !== undefined && !isIntOrNull(p.leadHours, 0, 24 * 16)) return false;
  if (!checkObject(p.ensemble, {
    temperature: (v) => checkObject(v, {
      p10: tempC, p50: tempC, p90: tempC, spread: spreadC,
      // Il client puo' inviare l'intero oggetto statistica temperatura:
      // accettiamo le chiavi extra note con gli stessi range.
      mean: tempC, median: tempC, min: tempC, max: tempC, std: spreadC,
      count: (n) => isIntOrNull(n, 0, 512),
    }),
    precipitationProbability: (v) => isNumOrNull(v, 0, 100),
    precipitation: (v) => isNumOrNull(v, 0, 1000),
    wind: (v) => isNumOrNull(v, 0, 500),
    windGusts: (v) => isNumOrNull(v, 0, 600),
  })) return false;
  if (p.topSignals !== undefined) {
    if (!Array.isArray(p.topSignals) || p.topSignals.length > 5) return false;
    const okSignal = (s) => checkObject(s, {
      type: (v) => typeof v === 'string' && v.length >= 1 && v.length <= 64,
      signal: (v) => (typeof v === 'string' && v.length <= 64)
        || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1000),
    });
    if (!p.topSignals.every(okSignal)) return false;
  }
  if (p.confidence !== undefined && !ratio(p.confidence)) return false;
  if (p.observationBias !== undefined && !checkObject(p.observationBias, {
    temperature: (v) => isNumOrNull(v, -30, 30),
    precipitation: (v) => isNumOrNull(v, -500, 500),
    wind: (v) => isNumOrNull(v, -200, 200),
  })) return false;
  return true;
}

/**
 * JSON canonico stabile del payload per la chiave cache: chiavi ordinate,
 * numeri normalizzati a 2 decimali (il client invia gia' temp a 0.1,
 * precipitazioni a 0.01, probabilita' intere: utenti con gli stessi dati
 * producono lo stesso hash e condividono la cache; payload diversi anche di
 * poco producono chiavi diverse e non si avvelenano a vicenda).
 */
export function canonicalJevPayload(value) {
  if (value === null || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'null';
    const rounded = Math.round(value * 100) / 100;
    return JSON.stringify(Object.is(rounded, -0) ? 0 : rounded);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJevPayload).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.keys(value).sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJevPayload(value[k])}`);
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

/** SHA-256 (hex) del payload normalizzato: suffisso anti-poisoning della cache. */
export function jevPayloadHash(payload) {
  return createHash('sha256').update(canonicalJevPayload(payload), 'utf8').digest('hex');
}

// --- Rate limiter condiviso (Redis REST) -----------------------------------

function redisRestConfig(env = {}) {
  const clean = (v) => (typeof v === 'string' ? v.trim() : '');
  const kvUrl = clean(env.KV_REST_API_URL);
  const kvToken = clean(env.KV_REST_API_TOKEN);
  if (kvUrl && kvToken) return { url: kvUrl.replace(/\/+$/, ''), token: kvToken };
  const upUrl = clean(env.UPSTASH_REDIS_REST_URL);
  const upToken = clean(env.UPSTASH_REDIS_REST_TOKEN);
  if (upUrl && upToken) return { url: upUrl.replace(/\/+$/, ''), token: upToken };
  return null;
}

// INCR + PEXPIRE atomici via Lua: la finestra parte dalla prima richiesta.
const RATE_LIMIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}`;

/**
 * Rate limiter a finestra fissa con contatore CONDIVISO tra istanze
 * serverless quando Redis REST e' configurato (stesse env delle metriche:
 * KV_REST_API_URL/TOKEN oppure UPSTASH_REDIS_REST_URL/TOKEN). Senza env, o
 * se Redis non risponde entro timeoutMs, ripiega sul limiter in-memory
 * locale: il tetto torna best-effort ma non sparisce mai.
 * check() e' async; la chiave IP viene hashata (niente IP in chiaro in Redis).
 */
export function createSharedRateLimiter({
  limit = 20,
  windowMs = 60 * 1000,
  namespace = 'jev',
  env = (typeof process !== 'undefined' ? process.env : {}),
  fetchImpl = (typeof fetch !== 'undefined' ? fetch : null),
  now = () => Date.now(),
  timeoutMs = 800,
} = {}) {
  const local = createRateLimiter({ limit, windowMs, now });
  const redis = redisRestConfig(env);
  return {
    shared: Boolean(redis && fetchImpl),
    async check(key) {
      if (!redis || !fetchImpl) return local.check(key);
      const bucket = Math.floor(now() / windowMs);
      const idHash = createHash('sha256').update(String(key || 'unknown')).digest('hex').slice(0, 24);
      const redisKey = `atmo:rl:${namespace}:${bucket}:${idHash}`;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => { try { controller?.abort(); } catch { /* */ } }, timeoutMs);
      try {
        const res = await fetchImpl(`${redis.url}/pipeline`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${redis.token}` },
          body: JSON.stringify([['EVAL', RATE_LIMIT_SCRIPT, '1', redisKey, String(windowMs)]]),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!res.ok) throw new Error(`redis HTTP ${res.status}`);
        const body = await res.json();
        const entry = Array.isArray(body) ? body[0] : body;
        if (!entry || entry.error || !Array.isArray(entry.result)) throw new Error('redis bad response');
        const [count, ttl] = entry.result.map(Number);
        if (!Number.isFinite(count)) throw new Error('redis bad count');
        const allowed = count <= limit;
        return {
          allowed,
          remaining: Math.max(0, limit - count),
          retryAfterMs: allowed ? 0 : Math.max(0, Number.isFinite(ttl) ? ttl : windowMs),
        };
      } catch {
        // Redis irraggiungibile: limite locale best-effort, mai illimitato.
        return local.check(key);
      } finally {
        clearTimeout(timer);
      }
    },
  };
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
  const semanticOk = kind === 'calibrate'
    ? validateCalibratePayload(payload)
    : validateAnalyzePayload(payload);
  if (!semanticOk) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  if (!validateValue(payload, 0, { keys: 0 }) || !validateValue(meta, 0, { keys: 0 })) {
    return { ok: false, status: 400, reason: 'invalid_request' };
  }
  // Privacy: arrotonda le coordinate a 2 decimali (~1 km) anche lato
  // server, non fidarti del client: un client non ufficiale non deve poter
  // far arrivare coordinate precise a TypeSafe. Mutazione intenzionale di
  // data: i chiamanti (Vercel + push-server) usano payload/meta DOPO la
  // validazione, quindi cache key e upstream vedono solo valori arrotondati.
  const round2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
  if (Number.isFinite(meta.latitude)) meta.latitude = round2(meta.latitude);
  if (Number.isFinite(meta.longitude)) meta.longitude = round2(meta.longitude);
  if (payload.location && typeof payload.location === 'object') {
    if (Number.isFinite(payload.location.lat)) payload.location.lat = round2(payload.location.lat);
    if (Number.isFinite(payload.location.lon)) payload.location.lon = round2(payload.location.lon);
  }
  return { ok: true };
}
