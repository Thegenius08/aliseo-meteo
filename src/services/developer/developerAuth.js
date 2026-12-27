// Autenticazione Developer: verifica password con hash sicuro + sessioni in-memory.
//
// - La password NON esiste mai in chiaro: si confronta con DEVELOPER_PASSWORD_HASH.
// - Formati supportati: bcrypt ($2a$/$2b$/$2y$, via bcryptjs), argon2 ($argon2...,
//   se il pacchetto argon2 e' installato) e scrypt (built-in di Node, zero dipendenze).
// - Sessioni con scadenza (default 30 min); il token non e' mai persistito.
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

  const sessions = new Map();
  const attemptsByIp = new Map(); // ip -> { failed, lockedUntil, lastFailureAt }
  let globalFailed = 0;
  let globalLockedUntil = 0;
  let globalLastFailureAt = 0;

  const normalizeClientId = (clientId) => String(clientId || 'unknown').slice(0, 128);
  const isGloballyLocked = () => now() < globalLockedUntil;

  function cleanup() {
    for (const [token, session] of sessions) {
      if (now() >= session.expiresAt) sessions.delete(token);
    }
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
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now() + sessionTtl;
    sessions.set(token, { expiresAt });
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
    if (typeof token !== 'string' || token.length === 0) return false;
    const session = sessions.get(token);
    if (!session) return false;
    if (now() >= session.expiresAt) {
      sessions.delete(token);
      return false;
    }
    return true;
  }

  function logout(token) {
    return sessions.delete(token);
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
      activeSessions: sessions.size,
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
