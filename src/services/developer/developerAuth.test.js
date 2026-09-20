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
});
