// Autenticazione Developer: verifica password con hash sicuro + sessioni in-memory.
//
// - La password NON esiste mai in chiaro: si confronta con DEVELOPER_PASSWORD_HASH.
// - Formati supportati: bcrypt ($2a$/$2b$/$2y$, via bcryptjs), argon2 ($argon2...,
//   se il pacchetto argon2 e' installato) e scrypt (built-in di Node, zero dipendenze).
// - Sessioni con scadenza (default 30 min); il token non e' mai persistito.
// - Anti brute-force: max tentativi consecutivi + blocco temporaneo.
//
// `now` e `verify` sono iniettabili per i test.

import crypto from 'node:crypto';

export const DEVELOPER_DEFAULT_SESSION_TTL_MS = 30 * 60 * 1000;
export const DEVELOPER_DEFAULT_MAX_ATTEMPTS = 5;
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

<<<<<<< HEAD
async function defaultVerify(password, hash) {
  return verifyPassword(password, hash);
}

/**
 * Verifica una password usando un verificatore opzionale iniettato dal backend.
 * Questo evita che il modulo condiviso sotto src/ debba risolvere bcryptjs
 * dal proprio percorso node_modules: in produzione bcryptjs vive in push-server/.
 */
export async function verifyPassword(password, hash, loaders = {}) {
=======
/**
 * Verifica una password contro un hash. I loader di bcrypt/argon2 sono
 * iniettabili cosi' il backend puo' risolverli dal proprio node_modules
 * (es. push-server) invece che da questa cartella.
 */
export async function verifyPassword(password, hash, options = {}) {
  const loadBcrypt = options.loadBcrypt || (() => import('bcryptjs'));
  const loadArgon2 = options.loadArgon2 || (() => import('argon2'));

>>>>>>> e6df258 (Aggiornamento progetto)
  if (typeof hash !== 'string' || hash.length === 0) return false;
  if (hash.startsWith('$2a

export function createDeveloperAuth({
  passwordHash = '',
  sessionTtlMs = DEVELOPER_DEFAULT_SESSION_TTL_MS,
  maxAttempts = DEVELOPER_DEFAULT_MAX_ATTEMPTS,
  lockoutMs = DEVELOPER_DEFAULT_LOCKOUT_MS,
  now = () => Date.now(),
  verify,
} = {}) {
  const sessions = new Map();
  let failed = 0;
  let lockedUntil = 0;

  const isLocked = () => now() < lockedUntil;
  function cleanup() {
    for (const [token, session] of sessions) {
      if (now() >= session.expiresAt) sessions.delete(token);
    }
  }

  async function login(password) {
    if (!passwordHash) return { ok: false, reason: 'not_configured' };
    if (isLocked()) return { ok: false, reason: 'locked', retryAfterMs: lockedUntil - now() };
    if (typeof password !== 'string' || password.length === 0) {
      return registerFailure();
    }
    let valid = false;
    try {
<<<<<<< HEAD
      valid = verify ? await verify(password, passwordHash) : await defaultVerify(password, passwordHash);
    } catch {
      valid = false;
    }
    if (!valid) return registerFailure();

    failed = 0;
    lockedUntil = 0;
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now() + sessionTtlMs;
    sessions.set(token, { expiresAt });
    return { ok: true, token, expiresAt, expiresInSeconds: Math.round(sessionTtlMs / 1000) };
  }

  function registerFailure() {
    failed += 1;
    const justLocked = failed >= maxAttempts;
    if (justLocked) {
      lockedUntil = now() + lockoutMs;
      failed = 0;
    }
    return { ok: false, reason: 'invalid', locked: justLocked || isLocked() };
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
    return {
      configured: Boolean(passwordHash),
      activeSessions: sessions.size,
      locked: isLocked(),
      failedAttempts: failed,
      lockoutRemainingMs: Math.max(0, lockedUntil - now()),
    };
  }

  function resetAttempts() {
    failed = 0;
    lockedUntil = 0;
  }

  return { login, validate, logout, snapshot, resetAttempts };
}
) || hash.startsWith('$2b

export function createDeveloperAuth({
  passwordHash = '',
  sessionTtlMs = DEVELOPER_DEFAULT_SESSION_TTL_MS,
  maxAttempts = DEVELOPER_DEFAULT_MAX_ATTEMPTS,
  lockoutMs = DEVELOPER_DEFAULT_LOCKOUT_MS,
  now = () => Date.now(),
  verify,
} = {}) {
  const sessions = new Map();
  let failed = 0;
  let lockedUntil = 0;

  const isLocked = () => now() < lockedUntil;
  function cleanup() {
    for (const [token, session] of sessions) {
      if (now() >= session.expiresAt) sessions.delete(token);
    }
  }

  async function login(password) {
    if (!passwordHash) return { ok: false, reason: 'not_configured' };
    if (isLocked()) return { ok: false, reason: 'locked', retryAfterMs: lockedUntil - now() };
    if (typeof password !== 'string' || password.length === 0) {
      return registerFailure();
    }
    let valid = false;
    try {
      valid = verify ? await verify(password, passwordHash) : await defaultVerify(password, passwordHash);
    } catch {
      valid = false;
    }
    if (!valid) return registerFailure();

    failed = 0;
    lockedUntil = 0;
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now() + sessionTtlMs;
    sessions.set(token, { expiresAt });
    return { ok: true, token, expiresAt, expiresInSeconds: Math.round(sessionTtlMs / 1000) };
  }

  function registerFailure() {
    failed += 1;
    const justLocked = failed >= maxAttempts;
    if (justLocked) {
      lockedUntil = now() + lockoutMs;
      failed = 0;
    }
    return { ok: false, reason: 'invalid', locked: justLocked || isLocked() };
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
    return {
      configured: Boolean(passwordHash),
      activeSessions: sessions.size,
      locked: isLocked(),
      failedAttempts: failed,
      lockoutRemainingMs: Math.max(0, lockedUntil - now()),
    };
  }

  function resetAttempts() {
    failed = 0;
    lockedUntil = 0;
  }

  return { login, validate, logout, snapshot, resetAttempts };
}
) || hash.startsWith('$2y

export function createDeveloperAuth({
  passwordHash = '',
  sessionTtlMs = DEVELOPER_DEFAULT_SESSION_TTL_MS,
  maxAttempts = DEVELOPER_DEFAULT_MAX_ATTEMPTS,
  lockoutMs = DEVELOPER_DEFAULT_LOCKOUT_MS,
  now = () => Date.now(),
  verify,
} = {}) {
  const sessions = new Map();
  let failed = 0;
  let lockedUntil = 0;

  const isLocked = () => now() < lockedUntil;
  function cleanup() {
    for (const [token, session] of sessions) {
      if (now() >= session.expiresAt) sessions.delete(token);
    }
  }

  async function login(password) {
    if (!passwordHash) return { ok: false, reason: 'not_configured' };
    if (isLocked()) return { ok: false, reason: 'locked', retryAfterMs: lockedUntil - now() };
    if (typeof password !== 'string' || password.length === 0) {
      return registerFailure();
    }
    let valid = false;
    try {
      valid = verify ? await verify(password, passwordHash) : await defaultVerify(password, passwordHash);
    } catch {
      valid = false;
    }
    if (!valid) return registerFailure();

    failed = 0;
    lockedUntil = 0;
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now() + sessionTtlMs;
    sessions.set(token, { expiresAt });
    return { ok: true, token, expiresAt, expiresInSeconds: Math.round(sessionTtlMs / 1000) };
  }

  function registerFailure() {
    failed += 1;
    const justLocked = failed >= maxAttempts;
    if (justLocked) {
      lockedUntil = now() + lockoutMs;
      failed = 0;
    }
    return { ok: false, reason: 'invalid', locked: justLocked || isLocked() };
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
    return {
      configured: Boolean(passwordHash),
      activeSessions: sessions.size,
      locked: isLocked(),
      failedAttempts: failed,
      lockoutRemainingMs: Math.max(0, lockedUntil - now()),
    };
  }

  function resetAttempts() {
    failed = 0;
    lockedUntil = 0;
  }

  return { login, validate, logout, snapshot, resetAttempts };
}
)) {
    try {
      if (typeof loaders.bcryptCompare === 'function') {
        return await loaders.bcryptCompare(String(password), hash);
      }
      const mod = await import('bcryptjs');
=======
      const mod = await loadBcrypt();
>>>>>>> e6df258 (Aggiornamento progetto)
      const bcrypt = mod.default || mod;
      return await bcrypt.compare(String(password), hash);
    } catch {
      return false;
    }
  }
  if (hash.startsWith('$argon2')) {
    try {
<<<<<<< HEAD
      if (typeof loaders.argon2Verify === 'function') {
        return await loaders.argon2Verify(hash, String(password));
      }
      const mod = await import('argon2');
=======
      const mod = await loadArgon2();
>>>>>>> e6df258 (Aggiornamento progetto)
      const argon2 = mod.default || mod;
      return await argon2.verify(hash, String(password));
    } catch {
      return false;
    }
  }
  return verifyScrypt(password, hash);
}

export function createDeveloperAuth({
  passwordHash = '',
  sessionTtlMs = DEVELOPER_DEFAULT_SESSION_TTL_MS,
  maxAttempts = DEVELOPER_DEFAULT_MAX_ATTEMPTS,
  lockoutMs = DEVELOPER_DEFAULT_LOCKOUT_MS,
  now = () => Date.now(),
  verify,
} = {}) {
  const sessions = new Map();
  let failed = 0;
  let lockedUntil = 0;

  const isLocked = () => now() < lockedUntil;
  function cleanup() {
    for (const [token, session] of sessions) {
      if (now() >= session.expiresAt) sessions.delete(token);
    }
  }

  async function login(password) {
    if (!passwordHash) return { ok: false, reason: 'not_configured' };
    if (isLocked()) return { ok: false, reason: 'locked', retryAfterMs: lockedUntil - now() };
    if (typeof password !== 'string' || password.length === 0) {
      return registerFailure();
    }
    let valid = false;
    try {
      valid = verify ? await verify(password, passwordHash) : await verifyPassword(password, passwordHash);
    } catch {
      valid = false;
    }
    if (!valid) return registerFailure();

    failed = 0;
    lockedUntil = 0;
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = now() + sessionTtlMs;
    sessions.set(token, { expiresAt });
    return { ok: true, token, expiresAt, expiresInSeconds: Math.round(sessionTtlMs / 1000) };
  }

  function registerFailure() {
    failed += 1;
    const justLocked = failed >= maxAttempts;
    if (justLocked) {
      lockedUntil = now() + lockoutMs;
      failed = 0;
    }
    return { ok: false, reason: 'invalid', locked: justLocked || isLocked() };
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
    return {
      configured: Boolean(passwordHash),
      activeSessions: sessions.size,
      locked: isLocked(),
      failedAttempts: failed,
      lockoutRemainingMs: Math.max(0, lockedUntil - now()),
    };
  }

  function resetAttempts() {
    failed = 0;
    lockedUntil = 0;
  }

  return { login, validate, logout, snapshot, resetAttempts };
}
