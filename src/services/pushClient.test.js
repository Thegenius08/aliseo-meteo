import { describe, it, expect } from 'vitest';
import {
  VAPID_PUBLIC_KEY,
  fetchVapidPublicKey,
  isValidVapidPublicKey,
  subscriptionKeyMismatch,
} from './pushClient.js';

function rotatedKey() {
  const bytes = Buffer.from(VAPID_PUBLIC_KEY, 'base64url');
  bytes[10] ^= 0xff;
  return bytes.toString('base64url');
}

const fakeResponse = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
});

describe('fetchVapidPublicKey (chiave dal push-server, non hardcoded)', () => {
  it('usa la chiave servita dal server (self-host con coppia propria)', async () => {
    const key = rotatedKey();
    const seen = [];
    const fetchImpl = async (url) => {
      seen.push(url);
      return fakeResponse(200, { ok: true, publicKey: key });
    };
    expect(await fetchVapidPublicKey(fetchImpl)).toBe(key);
    expect(seen[0]).toContain('/api/vapid-public-key');
  });

  it('404 (push-server vecchio senza endpoint) -> fallback chiave storica', async () => {
    expect(await fetchVapidPublicKey(async () => fakeResponse(404, {}))).toBe(VAPID_PUBLIC_KEY);
  });

  it('503 push non configurato -> null, niente fallback', async () => {
    expect(await fetchVapidPublicKey(async () => fakeResponse(503, { ok: false }))).toBeNull();
  });

  it('server irraggiungibile -> null, niente iscrizione orfana', async () => {
    expect(await fetchVapidPublicKey(async () => { throw new Error('ECONNREFUSED'); })).toBeNull();
  });

  it('chiave malformata dal server -> null', async () => {
    expect(await fetchVapidPublicKey(async () => fakeResponse(200, { publicKey: 'non-una-chiave' }))).toBeNull();
    expect(await fetchVapidPublicKey(async () => fakeResponse(200, {}))).toBeNull();
  });
});

describe('isValidVapidPublicKey / subscriptionKeyMismatch (rotazione chiave)', () => {
  it('valida solo punti P-256 non compressi (65 byte, 0x04)', () => {
    expect(isValidVapidPublicKey(VAPID_PUBLIC_KEY)).toBe(true);
    expect(isValidVapidPublicKey(rotatedKey())).toBe(true);
    expect(isValidVapidPublicKey('')).toBe(false);
    expect(isValidVapidPublicKey(null)).toBe(false);
    const wrongPrefix = Buffer.from(VAPID_PUBLIC_KEY, 'base64url');
    wrongPrefix[0] = 0x03;
    expect(isValidVapidPublicKey(wrongPrefix.toString('base64url'))).toBe(false);
  });

  it('stessa chiave -> nessun mismatch; chiave ruotata -> mismatch (da rifare)', () => {
    const sub = { options: { applicationServerKey: Buffer.from(VAPID_PUBLIC_KEY, 'base64url') } };
    expect(subscriptionKeyMismatch(sub, VAPID_PUBLIC_KEY)).toBe(false);
    expect(subscriptionKeyMismatch(sub, rotatedKey())).toBe(true);
  });

  it('browser che non espone la chiave -> nessun mismatch (niente churn)', () => {
    expect(subscriptionKeyMismatch({ options: {} }, rotatedKey())).toBe(false);
    expect(subscriptionKeyMismatch(null, rotatedKey())).toBe(false);
    expect(subscriptionKeyMismatch({ options: { applicationServerKey: new ArrayBuffer(10) } }, VAPID_PUBLIC_KEY)).toBe(true);
  });
});
