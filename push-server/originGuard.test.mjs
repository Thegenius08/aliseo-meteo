import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedOrigin, isValidLatLon, isValidPushEndpoint, clientIpFromRequest, parseTrustProxy, isValidRegistrationToken } from './originGuard.mjs';

test('origini locali e LAN consentite (Launcher, Vite, telefono in casa)', () => {
  assert.equal(isAllowedOrigin('http://localhost:4173'), true);
  assert.equal(isAllowedOrigin('http://127.0.0.1:8080'), true);
  assert.equal(isAllowedOrigin('http://192.168.1.20:4173'), true);
  assert.equal(isAllowedOrigin('http://10.0.0.5:4173'), true);
  assert.equal(isAllowedOrigin('http://172.16.0.9:4173'), true);
  assert.equal(isAllowedOrigin('http://pc-di-matteo.local:4173'), true);
  assert.equal(isAllowedOrigin('capacitor://localhost'), true);
  assert.equal(isAllowedOrigin('ionic://localhost'), true);
  assert.equal(isAllowedOrigin('capacitor://evil.example.com'), false);
  assert.equal(isAllowedOrigin('ionic://evil.example.com'), false);
  assert.equal(isAllowedOrigin(undefined), true); // non-browser / same-origin
});

test('siti pubblici bloccati (niente chiamate al push-server locale)', () => {
  assert.equal(isAllowedOrigin('https://evil.example.com'), false);
  assert.equal(isAllowedOrigin('https://aliseo-meteo.vercel.app'), false);
  assert.equal(isAllowedOrigin('https://meteo-consensus-app-1.vercel.app'), false);
  assert.equal(isAllowedOrigin('http://8.8.8.8'), false);
  assert.equal(isAllowedOrigin('http://172.32.0.1'), false); // fuori dal range privato
  assert.equal(isAllowedOrigin('non-un-url'), false);
});

test('coordinate validate nei range reali', () => {
  assert.equal(isValidLatLon(45.6, 9.2), true);
  assert.equal(isValidLatLon(-90, 180), true);
  assert.equal(isValidLatLon(91, 9.2), false);
  assert.equal(isValidLatLon(45.6, 181), false);
  assert.equal(isValidLatLon(NaN, 9.2), false);
  assert.equal(isValidLatLon('45.6', 9.2), false);
});

test('endpoint push: allowlist host reali dei browser (FCM/Apple/Mozilla/WNS)', () => {
  // Positivi: endpoint reali dei push service dei browser.
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true); // Chromium
  assert.equal(isValidPushEndpoint('https://web.push.apple.com/abc'), true); // Safari
  assert.equal(isValidPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true); // Firefox
  assert.equal(isValidPushEndpoint('https://db5p.notify.windows.com/w/?token=abc'), true); // WNS
  assert.equal(isValidPushEndpoint('https://am3p.notify.windows.com/w/?token=abc'), true);
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com:443/fcm/send/abc'), true);
});

test('endpoint push: bypass SSRF rifiutati (allowlist, non denylist)', () => {
  const blocked = [
    'http://fcm.googleapis.com/fcm/send/abc', // non https
    'https://127.0.0.1:4174/api/developer/stats',
    'https://192.168.1.1/admin',
    'https://localhost/',
    'https://0.0.0.0/x',
    'https://[::ffff:127.0.0.1]/x',
    'https://[fd00::1]/x',
    'https://[::1]/x',
    'https://127.0.0.1.nip.io/x',
    'https://evil.example.com/x', // https pubblico ma non un push service
    'https://fcm.googleapis.com.evil.com/x', // suffisso-trucco
    'https://evilfcm.googleapis.com/x',
    'https://notify.windows.com/w/?token=abc', // WNS senza sottodominio
    'https://notify.windows.com.evil.com/x',
    'https://updates.push.services.mozilla.com.evil.com/x',
    'https://web.push.apple.com.evil.com/x',
    'https://fcm.googleapis.com@evil.example.com/x', // credenziali nell'URL
    'https://user:pass@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/fcm/send/abc', // porta non standard
    '',
    undefined,
    null,
    42,
  ];
  for (const endpoint of blocked) {
    assert.equal(isValidPushEndpoint(endpoint), false, String(endpoint));
  }
});

test('IP client push-server: socket di default, header solo con TRUST_PROXY', () => {
  const req = {
    headers: { 'x-real-ip': '203.0.113.99', 'x-forwarded-for': '198.51.100.5, 10.0.0.1' },
    socket: { remoteAddress: '192.168.1.20' },
  };
  // Default: header falsificabili ignorati (niente bypass limiti/lockout).
  assert.equal(clientIpFromRequest(req), '192.168.1.20');
  assert.equal(clientIpFromRequest(req, { trustProxy: false }), '192.168.1.20');
  // Solo con fiducia esplicita nel reverse proxy si leggono gli header.
  assert.equal(clientIpFromRequest(req, { trustProxy: true }), '203.0.113.99');
  assert.equal(clientIpFromRequest(
    { headers: { 'x-forwarded-for': '198.51.100.5, 10.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } },
    { trustProxy: true },
  ), '198.51.100.5');
  assert.equal(clientIpFromRequest({ headers: {}, socket: {} }), 'unknown');
  assert.equal(parseTrustProxy('1'), true);
  assert.equal(parseTrustProxy('true'), true);
  assert.equal(parseTrustProxy('0'), false);
  assert.equal(parseTrustProxy('yes'), false);
  assert.equal(parseTrustProxy(undefined), false);
});

test('token registrazione push: opzionale, esatto, timing-safe', () => {
  assert.equal(isValidRegistrationToken(undefined, ''), true); // default locale invariato
  assert.equal(isValidRegistrationToken('qualsiasi', ''), true);
  assert.equal(isValidRegistrationToken('segreto', 'segreto'), true);
  assert.equal(isValidRegistrationToken('sbagliato', 'segreto'), false);
  assert.equal(isValidRegistrationToken(undefined, 'segreto'), false);
  assert.equal(isValidRegistrationToken('', 'segreto'), false);
  assert.equal(isValidRegistrationToken('segreto-lungo', 'segreto'), false);
});
