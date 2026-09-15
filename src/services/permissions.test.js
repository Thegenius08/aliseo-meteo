import { describe, it, expect, beforeEach, vi } from 'vitest';

const store = new Map();
vi.stubGlobal('localStorage', {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
});

/** Simula un browser: Permissions API presente/assente + stato reale. */
function setBrowser({ state, hasApi = true }) {
  if (!hasApi) {
    vi.stubGlobal('navigator', { userAgent: 'iPhone', platform: 'iPhone', maxTouchPoints: 5 });
    return;
  }
  const status = { state, onchange: null };
  vi.stubGlobal('navigator', {
    userAgent: 'Chrome',
    permissions: { query: async () => status },
  });
}

const perm = await import('./permissions.js');

beforeEach(() => store.clear());

describe('shouldAutoStartGps — il follow deve essere attivo', () => {
  it('granted + follow attivo -> parte', async () => {
    setBrowser({ state: 'granted' });
    expect((await perm.shouldAutoStartGps(true)).start).toBe(true);
  });

  it('granted + città scelta a mano -> NON parte (la scelta manuale vince)', async () => {
    setBrowser({ state: 'granted' });
    expect((await perm.shouldAutoStartGps(false)).start).toBe(false);
  });

  it('prompt -> non parte mai (niente popup all\'apertura)', async () => {
    setBrowser({ state: 'prompt' });
    expect((await perm.shouldAutoStartGps(true)).start).toBe(false);
  });

  it('denied -> non parte e non riprova', async () => {
    setBrowser({ state: 'denied' });
    expect((await perm.shouldAutoStartGps(true)).start).toBe(false);
  });

  it('Safari senza Permissions API: parte solo con fix reali registrati', async () => {
    setBrowser({ hasApi: false });
    expect((await perm.shouldAutoStartGps(true)).start).toBe(false);
    perm.recordGpsFix();
    expect((await perm.shouldAutoStartGps(true)).start).toBe(true);
    // ma con follow spento resta fermo
    expect((await perm.shouldAutoStartGps(false)).start).toBe(false);
  });

  it('Safari senza setup (reinstallata) -> mai popup automatico', async () => {
    setBrowser({ hasApi: false });
    expect((await perm.shouldAutoStartGps(true)).start).toBe(false);
  });
});

describe('record di setup', () => {
  it('fix reale -> completato', () => {
    perm.recordGpsFix();
    expect(perm.getLocationSetup().completed).toBe(true);
    expect(perm.getLocationSetup().lastFixAt).toBeGreaterThan(0);
  });

  it('diniego reale -> non completato (mai finto granted)', () => {
    perm.recordGpsFix();
    perm.recordGpsDenied();
    expect(perm.getLocationSetup().completed).toBe(false);
  });

  it('setup corrotto -> default sicuro', () => {
    store.set('meteo_location_setup_v1', '{rotto');
    expect(perm.getLocationSetup().completed).toBe(false);
  });

  it('notifiche: registra enabled senza toccare il permesso del browser', () => {
    perm.recordNotificationSetup(true);
    expect(perm.getNotificationSetup().enabled).toBe(true);
    perm.recordNotificationSetup(false);
    expect(perm.getNotificationSetup().enabled).toBe(false);
  });
});

describe('getNotificationState — sola lettura', () => {
  it('senza Notification API -> unsupported', () => {
    vi.stubGlobal('window', {});
    expect(perm.getNotificationState()).toBe('unsupported');
  });

  it('con permesso concesso -> granted (senza chiedere nulla)', () => {
    vi.stubGlobal('window', { Notification: { permission: 'granted' } });
    expect(perm.getNotificationState()).toBe('granted');
  });

  it('permission vuoto -> default (non "unsupported")', () => {
    vi.stubGlobal('window', { Notification: { permission: '' } });
    expect(perm.getNotificationState()).toBe('default');
  });
});
