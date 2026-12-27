// Autenticazione Developer: verifica password con hash sicuro + token di
// sessione firmati HMAC (stateless).
//
// Perche' stateless: su Vercel login e richieste successive possono cadere su
// Function/istanze diverse; una sessione solo in-memory dava 401 intermittenti
// appena cambiava istanza. Il token e' `v1.<payload base64url>.<firma
// base64url>`, payload {sub, iat, exp, jti} in millisecondi, firma
// HMAC-SHA256 con chiave derivata da DEVELOPER_PASSWORD_HASH e, se impostato,
// DEVELOPER_SESSION_SECRET (sessionSecret): cambiare password o secret
// invalida tutti i token. Senza hash niente login e niente token validi
// (fail-closed). Il logout aggiunge il jti a una denylist in-memory fino a
// scadenza: efficace sull'istanza che lo riceve; su altre istanze il token
// resta valido fino a exp (TTL breve, default 30 min) — limite noto dello
// stateless senza store condiviso. Lockout anti brute-force: invariato,
// in-memory per istanza (best-effort su serverless).
//
// - La password NON esiste mai in chiaro: si confronta con DEVELOPER_PASSWORD_HASH.
// - Formati supportati: bcrypt ($2a$/$2b$/$2y$, via bcryptjs), argon2 ($argon2...,
//   se il pacchetto argon2 e' installato) e scrypt (built-in di Node, zero dipendenze).
// - Sessioni con scadenza (default 30 min) dentro il token firmato; il token
//   non e' mai persistito lato server (solo denylist logout in-memory).
// - Anti brute-force: blocco temporaneo PER IP dopo maxAttempts fallimenti
//   (un terzo non puo' bloccare il proprietario sbagliando password dal suo
//   IP), piu' un tetto globale molto piu' alto contro attacchi distribuiti
//   da molti IP. I contatori decadono se non ci sono fallimenti recenti.
//
// `now` e `verify` sono iniettabili per i test.

import crypto from 'node:crypto';

export const DEVELOPER_DEFAULT_SESSION_TTL_MS = 30 * 60 * 1000;
// Tentativi falliti per singolo IP prima del blocco di quell'IP.
export const DEVELOPER_DEFAULT_MAX_ATTEMPTS = 5;
// Tetto globale (tutti gli IP): alto di proposito, serve solo contro il
// brute-force distribuito; alzarlo troppo lo renderebbe inutile, abbassarlo
// permetterebbe a un terzo di bloccare il proprietario (DoS sul login).
export const DEVELOPER_DEFAULT_GLOBAL_MAX_ATTEMPTS = 50;
export const DEVELOPER_DEFAULT_LOCKOUT_MS = 5 * 60 * 1000;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_LEN = 16;

/** Genera un hash scrypt portabile (built-in, nessuna dipendenza). */
export function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(SALT_LEN);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function verifyScrypt(password, hash) {
  const parts = String(hash).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  let salt;
  let expected;
  try {
    salt = Buffer.from(saltB64, 'base64');
    expected = Buffer.from(hashB64, 'base64');
  } catch {
    return false;
  }
  let actual;
  try {
    actual = crypto.scryptSync(String(password), salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
  } catch {
    return false;
  }
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/**
 * Verifica una password contro un hash. I loader di bcrypt/argon2 sono
 * iniettabili cosi' il backend puo' risolverli dal proprio node_modules
 * (es. push-server) invece che da questa cartella.
 */
export async function verifyPassword(password, hash, options = {}) {
  const loadBcrypt = options.loadBcrypt || (() => import('bcryptjs'));
  const loadArgon2 = options.loadArgon2 || (() => import('argon2'));

  if (typeof hash !== 'string' || hash.length === 0) return false;
  if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
    try {
      const mod = await loadBcrypt();
      const bcrypt = mod.default || mod;
      return await bcrypt.compare(String(password), hash);
    } catch {
      return false;
    }
  }
  if (hash.startsWith('$argon2')) {
    try {
      const mod = await loadArgon2();
      const argon2 = mod.default || mod;
      return await argon2.verify(hash, String(password));
    } catch {
      return false;
    }
  }
  return verifyScrypt(password, hash);
}

const TOKEN_VERSION = 'v1';
const TOKEN_CLOCK_SKEW_MS = 60 * 1000;
// Sanity cap sulla durata dichiarata nel payload: un token firmato con TTL
// assurdo (config errata su un'altra istanza) non vale per sempre.
const TOKEN_MAX_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function base64urlEncode(buffer) {
  return Buffer.from(buffer).toString('base64url');
}

function base64urlDecodeStrict(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    return Buffer.from(text, 'base64url');
  } catch {
    return null;
  }
}

/**
 * Chiave di firma derivata (mai l'hash/secret grezzi come chiave HMAC).
 * Ritorna null senza passwordHash: fail-closed anche se fosse impostato
 * solo il session secret.
 */
function deriveSessionKey(passwordHash, sessionSecret) {
  if (typeof passwordHash !== 'string' || passwordHash.length === 0) return null;
  const material = `atmo-developer-session-v1\0${passwordHash}\0${typeof sessionSecret === 'string' ? sessionSecret : ''}`;
  return crypto.createHash('sha256').update(material, 'utf8').digest();
}

function signTokenPayload(key, payloadB64) {
  return crypto.createHmac('sha256', key).update(`${TOKEN_VERSION}.${payloadB64}`, 'utf8').digest();
}

function positiveNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * login(password, clientId): clientId e' l'IP del chiamante (header
 * affidabile lato piattaforma, vedi clientIpFromRequest in apiGuard).
 * Senza clientId si usa il bucket 'unknown': stesso limite per-IP.
 * Stato in-memory per istanza (su serverless ogni istanza ha il suo):
 * il blocco e' best-effort come prima, ma un IP ostile non blocca piu'
 * gli altri IP finche' non scatta il tetto globale alto.
 */
export function createDeveloperAuth({
  passwordHash = '',
  // DEVELOPER_SESSION_SECRET (opzionale ma consigliato su Vercel): segreto
  // dedicato combinato con l'hash nella derivazione della chiave di firma.
  // Se impostato va impostato UGUALE su ogni istanza/backend che deve
  // accettare gli stessi token; cambiarlo invalida le sessioni in corso.
  sessionSecret = '',
  sessionTtlMs = DEVELOPER_DEFAULT_SESSION_TTL_MS,
  maxAttempts = DEVELOPER_DEFAULT_MAX_ATTEMPTS,
  globalMaxAttempts = DEVELOPER_DEFAULT_GLOBAL_MAX_ATTEMPTS,
  lockoutMs = DEVELOPER_DEFAULT_LOCKOUT_MS,
  maxTrackedIps = 10000,
  now = () => Date.now(),
  verify,
} = {}) {
  // Env malformate (NaN) non devono disattivare i limiti: fallback ai default.
  const perIpLimit = Math.floor(positiveNumber(maxAttempts, DEVELOPER_DEFAULT_MAX_ATTEMPTS));
  const globalLimit = Math.floor(positiveNumber(globalMaxAttempts, DEVELOPER_DEFAULT_GLOBAL_MAX_ATTEMPTS));
  const lockout = positiveNumber(lockoutMs, DEVELOPER_DEFAULT_LOCKOUT_MS);
  const sessionTtl = positiveNumber(sessionTtlMs, DEVELOPER_DEFAULT_SESSION_TTL_MS);

  const sessionKey = deriveSessionKey(passwordHash, sessionSecret);
  // Solo per snapshot/logout su QUESTA istanza: validate() NON richiede che
  // il token sia presente qui (deve valere anche se emesso da un'altra
  // istanza con la stessa chiave).
  const issuedHere = new Map(); // jti -> expiresAt
  const revokedHere = new Map(); // jti -> expiresAt (denylist logout)
  const attemptsByIp = new Map(); // ip -> { failed, lockedUntil, lastFailureAt }
  let globalFailed = 0;
  let globalLockedUntil = 0;
  let globalLastFailureAt = 0;

  const normalizeClientId = (clientId) => String(clientId || 'unknown').slice(0, 128);
  const isGloballyLocked = () => now() < globalLockedUntil;

  function cleanup() {
    const t = now();
    for (const [jti, expiresAt] of issuedHere) {
      if (t >= expiresAt) issuedHere.delete(jti);
    }
    for (const [jti, expiresAt] of revokedHere) {
      if (t >= expiresAt) revokedHere.delete(jti);
    }
  }

  function issueToken() {
    const iat = now();
    const expiresAt = iat + sessionTtl;
    const payload = {
      sub: 'developer',
      iat,
      exp: expiresAt,
      jti: crypto.randomBytes(16).toString('hex'),
    };
    const payloadB64 = base64urlEncode(Buffer.from(JSON.stringify(payload), 'utf8'));
    const signatureB64 = base64urlEncode(signTokenPayload(sessionKey, payloadB64));
    issuedHere.set(payload.jti, expiresAt);
    return { token: `${TOKEN_VERSION}.${payloadB64}.${signatureB64}`, expiresAt };
  }

  /** Ritorna il payload se firma/formato/scadenza sono validi, altrimenti null. */
  function verifyToken(token) {
    if (!sessionKey || typeof token !== 'string' || token.length === 0 || token.length > 512) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;
    const [, payloadB64, signatureB64] = parts;
    const signature = base64urlDecodeStrict(signatureB64);
    if (!signature || signature.length !== 32) return null;
    const expected = signTokenPayload(sessionKey, payloadB64);
    if (!crypto.timingSafeEqual(signature, expected)) return null;
    const payloadRaw = base64urlDecodeStrict(payloadB64);
    if (!payloadRaw) return null;
    let payload;
    try {
      payload = JSON.parse(payloadRaw.toString('utf8'));
    } catch {
      return null;
    }
    if (!payload || payload.sub !== 'developer') return null;
    if (!Number.isFinite(payload.iat) || !Number.isFinite(payload.exp)) return null;
    if (typeof payload.jti !== 'string' || payload.jti.length < 16 || payload.jti.length > 64) return null;
    const t = now();
    if (payload.iat > t + TOKEN_CLOCK_SKEW_MS) return null;
    if (payload.exp <= payload.iat || payload.exp - payload.iat > TOKEN_MAX_LIFETIME_MS) return null;
    if (t >= payload.exp) return null;
    if (revokedHere.has(payload.jti)) return null;
    return payload;
  }

  // Memoria limitata: via le voci scadute; se ancora pieno (flood di IP
  // distinti) via le piu' vecchie. Il tetto globale resta comunque attivo.
  function pruneAttempts() {
    if (attemptsByIp.size < maxTrackedIps) return;
    const t = now();
    for (const [ip, entry] of attemptsByIp) {
      if (entry.lockedUntil <= t && t - entry.lastFailureAt > lockout) attemptsByIp.delete(ip);
    }
    for (const ip of attemptsByIp.keys()) {
      if (attemptsByIp.size < maxTrackedIps) break;
      attemptsByIp.delete(ip);
    }
  }

  async function login(password, clientId) {
    if (!passwordHash) return { ok: false, reason: 'not_configured' };
    const ip = normalizeClientId(clientId);
    const entry = attemptsByIp.get(ip);
    const ipRetryAfterMs = entry ? Math.max(0, entry.lockedUntil - now()) : 0;
    const globalRetryAfterMs = Math.max(0, globalLockedUntil - now());
    if (ipRetryAfterMs > 0 || globalRetryAfterMs > 0) {
      return { ok: false, reason: 'locked', retryAfterMs: Math.max(ipRetryAfterMs, globalRetryAfterMs) };
    }
    if (typeof password !== 'string' || password.length === 0) {
      return registerFailure(ip);
    }
    let valid = false;
    try {
      valid = verify ? await verify(password, passwordHash) : await verifyPassword(password, passwordHash);
    } catch {
      valid = false;
    }
    if (!valid) return registerFailure(ip);

    attemptsByIp.delete(ip);
    globalFailed = 0;
    globalLockedUntil = 0;
    cleanup();
    const { token, expiresAt } = issueToken();
    return { ok: true, token, expiresAt, expiresInSeconds: Math.round(sessionTtl / 1000) };
  }

  function registerFailure(ip) {
    const t = now();
    pruneAttempts();
    let entry = attemptsByIp.get(ip);
    if (!entry) {
      entry = { failed: 0, lockedUntil: 0, lastFailureAt: 0 };
      attemptsByIp.set(ip, entry);
    }
    // Decadimento: fallimenti vecchi (oltre la finestra di blocco) non
    // contano piu', cosi' errori isolati nel tempo non si sommano.
    if (t - entry.lastFailureAt > lockout) entry.failed = 0;
    if (t - globalLastFailureAt > lockout) globalFailed = 0;
    entry.failed += 1;
    entry.lastFailureAt = t;
    globalFailed += 1;
    globalLastFailureAt = t;

    let locked = false;
    if (entry.failed >= perIpLimit) {
      entry.lockedUntil = t + lockout;
      entry.failed = 0;
      locked = true;
    }
    if (globalFailed >= globalLimit) {
      globalLockedUntil = t + lockout;
      globalFailed = 0;
      locked = true;
    }
    return { ok: false, reason: 'invalid', locked };
  }

  function validate(token) {
    return verifyToken(token) !== null;
  }

  function logout(token) {
    const payload = verifyToken(token);
    if (!payload) return false;
    revokedHere.set(payload.jti, payload.exp);
    issuedHere.delete(payload.jti);
    return true;
  }

  function snapshot() {
    cleanup();
    const t = now();
    let lockedIps = 0;
    let maxIpLockoutRemainingMs = 0;
    for (const entry of attemptsByIp.values()) {
      if (entry.lockedUntil > t) {
        lockedIps += 1;
        maxIpLockoutRemainingMs = Math.max(maxIpLockoutRemainingMs, entry.lockedUntil - t);
      }
    }
    const globalLockoutRemainingMs = Math.max(0, globalLockedUntil - t);
    return {
      configured: Boolean(passwordHash),
      // Sessioni emesse da QUESTA istanza e non scadute/revocate qui: con i
      // token stateless il totale cross-istanza non e' conoscibile in locale.
      activeSessions: issuedHere.size,
      // Campi storici: locked/failedAttempts/lockoutRemainingMs restano,
      // ora riferiti al tetto globale (failedAttempts) e a qualsiasi blocco.
      locked: isGloballyLocked() || lockedIps > 0,
      failedAttempts: globalFailed,
      lockoutRemainingMs: Math.max(globalLockoutRemainingMs, maxIpLockoutRemainingMs),
      globalLocked: isGloballyLocked(),
      globalFailedAttempts: globalFailed,
      globalLockoutRemainingMs,
      lockedIps,
      trackedIps: attemptsByIp.size,
    };
  }

  function resetAttempts() {
    attemptsByIp.clear();
    globalFailed = 0;
    globalLockedUntil = 0;
    globalLastFailureAt = 0;
  }

  return { login, validate, logout, snapshot, resetAttempts };
}
