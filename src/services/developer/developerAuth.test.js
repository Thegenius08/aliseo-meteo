import { describe, it, expect } from 'vitest';
import { createDeveloperAuth, hashPasswordScrypt } from './developerAuth.js';

describe('createDeveloperAuth', () => {
  it('senza hash configurato -> not_configured', async () => {
    const auth = createDeveloperAuth({});
    const result = await auth.login('qualsiasi');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not_configured');
  });

  it('login corretto crea una sessione valida', async () => {
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password, hash) => password === 'segreta' && hash === 'hash',
    });
    const result = await auth.login('segreta');
    expect(result.ok).toBe(true);
    expect(typeof result.token).toBe('string');
    expect(auth.validate(result.token)).toBe(true);
  });

  it('password errata -> invalid e messaggio generico (nessuna sessione)', async () => {
    const auth = createDeveloperAuth({ passwordHash: 'hash', verify: async () => false });
    const result = await auth.login('sbagliata');
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('invalid');
    expect(result.token).toBeUndefined();
  });

  it('blocca dopo 5 tentativi e rifiuta anche la password corretta durante il blocco', async () => {
    let now = 0;
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: 5,
      lockoutMs: 1000,
      now: () => now,
    });

    for (let i = 0; i < 5; i++) {
      const r = await auth.login('sbagliata');
      expect(r.ok).toBe(false);
    }
    const locked = await auth.login('giusta');
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('locked');

    now = 1001;
    const after = await auth.login('giusta');
    expect(after.ok).toBe(true);
  });

  it('lockout per-IP: un IP bloccato non blocca gli altri IP', async () => {
    let now = 0;
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: 5,
      lockoutMs: 1000,
      now: () => now,
    });
    for (let i = 0; i < 5; i++) await auth.login('sbagliata', '203.0.113.1');
    const attacker = await auth.login('giusta', '203.0.113.1');
    expect(attacker.ok).toBe(false);
    expect(attacker.reason).toBe('locked');
    expect(attacker.retryAfterMs).toBeGreaterThan(0);
    // Il proprietario da un altro IP entra subito: niente DoS sul login.
    const owner = await auth.login('giusta', '198.51.100.7');
    expect(owner.ok).toBe(true);
    // Dopo la finestra anche l'IP bloccato riparte.
    now = 1001;
    expect((await auth.login('giusta', '203.0.113.1')).ok).toBe(true);
  });

  it('i fallimenti di un IP non si sommano a quelli di un altro', async () => {
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: 5,
      lockoutMs: 60000,
      now: () => 0,
    });
    for (let i = 0; i < 4; i++) await auth.login('sbagliata', '203.0.113.1');
    for (let i = 0; i < 4; i++) await auth.login('sbagliata', '203.0.113.2');
    expect((await auth.login('giusta', '203.0.113.1')).ok).toBe(true);
    expect((await auth.login('giusta', '203.0.113.2')).ok).toBe(true);
  });

  it('tetto globale alto: attacco distribuito da molti IP blocca tutti', async () => {
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: 5,
      globalMaxAttempts: 10,
      lockoutMs: 60000,
      now: () => 0,
    });
    // 10 fallimenti da 10 IP diversi: nessun IP raggiunge il suo limite.
    for (let i = 0; i < 10; i++) await auth.login('sbagliata', `203.0.113.${i}`);
    const owner = await auth.login('giusta', '198.51.100.7');
    expect(owner.ok).toBe(false);
    expect(owner.reason).toBe('locked');
    expect(auth.snapshot().globalLocked).toBe(true);
  });

  it('i contatori decadono: fallimenti vecchi non si sommano', async () => {
    let now = 0;
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: 5,
      lockoutMs: 1000,
      now: () => now,
    });
    for (let i = 0; i < 4; i++) await auth.login('sbagliata', '203.0.113.1');
    now = 5000; // oltre la finestra: il contatore riparte
    for (let i = 0; i < 4; i++) await auth.login('sbagliata', '203.0.113.1');
    expect((await auth.login('giusta', '203.0.113.1')).ok).toBe(true);
  });

  it('snapshot: conteggi per-IP senza esporre gli IP', async () => {
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async () => false,
      maxAttempts: 2,
      lockoutMs: 60000,
      now: () => 0,
    });
    await auth.login('sbagliata', '203.0.113.1');
    await auth.login('sbagliata', '203.0.113.1');
    const snap = auth.snapshot();
    expect(snap.locked).toBe(true);
    expect(snap.globalLocked).toBe(false);
    expect(snap.lockedIps).toBe(1);
    expect(snap.trackedIps).toBe(1);
    expect(JSON.stringify(snap)).not.toContain('203.0.113.1');
  });

  it('limiti malformati (NaN da env) ricadono sui default, mai illimitati', async () => {
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async (password) => password === 'giusta',
      maxAttempts: Number.NaN,
      globalMaxAttempts: Number.NaN,
      lockoutMs: Number.NaN,
      now: () => 0,
    });
    for (let i = 0; i < 5; i++) await auth.login('sbagliata', '203.0.113.1');
    expect((await auth.login('giusta', '203.0.113.1')).reason).toBe('locked');
    expect((await auth.login('giusta', '198.51.100.7')).ok).toBe(true);
  });

  it('la sessione scade dopo il TTL', async () => {
    let now = 0;
    const auth = createDeveloperAuth({
      passwordHash: 'hash',
      verify: async () => true,
      sessionTtlMs: 1000,
      now: () => now,
    });
    const result = await auth.login('x');
    expect(auth.validate(result.token)).toBe(true);
    now = 1001;
    expect(auth.validate(result.token)).toBe(false);
  });

  it('logout invalida la sessione', async () => {
    const auth = createDeveloperAuth({ passwordHash: 'hash', verify: async () => true });
    const result = await auth.login('x');
    expect(auth.logout(result.token)).toBe(true);
    expect(auth.validate(result.token)).toBe(false);
  });

  it('un token inventato non e mai valido', () => {
    const auth = createDeveloperAuth({ passwordHash: 'hash', verify: async () => true });
    expect(auth.validate('token-falso')).toBe(false);
    expect(auth.validate('')).toBe(false);
    expect(auth.validate(null)).toBe(false);
  });

  it('verifica scrypt end-to-end (built-in Node)', async () => {
    const hash = hashPasswordScrypt('password-123');
    const auth = createDeveloperAuth({ passwordHash: hash });
    const good = await auth.login('password-123');
    expect(good.ok).toBe(true);
    const bad = await auth.login('password-124');
    expect(bad.ok).toBe(false);
  });

  it('token HMAC stateless: valido su un\'altra istanza con stessa chiave (Vercel cross-Function)', async () => {
    const opts = {
      passwordHash: 'hash-condiviso',
      sessionSecret: 'segreto-di-sessione-lungo-a-sufficienza',
      verify: async (password) => password === 'giusta',
      now: () => 1_000_000,
    };
    const instanceA = createDeveloperAuth(opts);
    const instanceB = createDeveloperAuth(opts); // altra Function: nessuna sessione in-memory
    const result = await instanceA.login('giusta', '198.51.100.7');
    expect(result.ok).toBe(true);
    expect(result.token.split('.')).toHaveLength(3);
    expect(result.token.startsWith('v1.')).toBe(true);
    expect(instanceB.validate(result.token)).toBe(true);
  });

  it('token rifiutato con hash o session secret diversi, e se manomesso', async () => {
    const base = { passwordHash: 'hash-1', verify: async () => true, now: () => 5000 };
    const issuer = createDeveloperAuth({ ...base, sessionSecret: 'secret-a' });
    const { token } = await issuer.login('x');
    expect(createDeveloperAuth({ ...base, passwordHash: 'hash-2', sessionSecret: 'secret-a' }).validate(token)).toBe(false);
    expect(createDeveloperAuth({ ...base, sessionSecret: 'secret-b' }).validate(token)).toBe(false);
    expect(createDeveloperAuth({ ...base }).validate(token)).toBe(false); // secret assente != secret impostato
    const [v, payload, sig] = token.split('.');
    const tamperedPayload = Buffer.from(JSON.stringify({ sub: 'developer', iat: 5000, exp: 9999999999999, jti: 'a'.repeat(32) })).toString('base64url');
    expect(issuer.validate(`${v}.${tamperedPayload}.${sig}`)).toBe(false);
    const flippedSig = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);
    expect(issuer.validate(`${v}.${payload}.${flippedSig}`)).toBe(false);
    expect(issuer.validate(`${v}.${payload}`)).toBe(false);
    expect(issuer.validate(`v2.${payload}.${sig}`)).toBe(false);
    expect(issuer.validate('a'.repeat(64))).toBe(false); // vecchio formato random hex
  });

  it('scadenza nel token: un\'altra istanza rifiuta dopo exp', async () => {
    let now = 10000;
    const opts = { passwordHash: 'hash', verify: async () => true, sessionTtlMs: 1000, now: () => now };
    const a = createDeveloperAuth(opts);
    const b = createDeveloperAuth(opts);
    const { token } = await a.login('x');
    now = 10999;
    expect(b.validate(token)).toBe(true);
    now = 11000;
    expect(b.validate(token)).toBe(false);
  });

  it('fail-closed: solo session secret senza hash -> niente login, niente token validi', async () => {
    const withHash = createDeveloperAuth({ passwordHash: 'hash', sessionSecret: 's', verify: async () => true });
    const { token } = await withHash.login('x');
    const noHash = createDeveloperAuth({ sessionSecret: 's', verify: async () => true });
    expect((await noHash.login('x')).reason).toBe('not_configured');
    expect(noHash.validate(token)).toBe(false);
  });

  it('logout: revoca sull\'istanza che lo riceve (denylist jti), limite noto cross-istanza', async () => {
    const opts = { passwordHash: 'hash', verify: async () => true, now: () => 7000 };
    const a = createDeveloperAuth(opts);
    const b = createDeveloperAuth(opts);
    const { token } = await a.login('x');
    expect(a.logout(token)).toBe(true);
    expect(a.validate(token)).toBe(false);
    expect(a.logout(token)).toBe(false); // gia' revocato/non piu' valido qui
    // Stateless senza store condiviso: B non sa del logout finche' il token
    // non scade (TTL breve). Documentato in developerAuth.js/README.
    expect(b.validate(token)).toBe(true);
  });
});
