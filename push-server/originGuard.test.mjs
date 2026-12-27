import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedOrigin, isValidLatLon, isValidPushEndpoint } from './originGuard.mjs';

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

test('endpoint push: solo https pubblico (anti-SSRF)', () => {
  assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true);
  assert.equal(isValidPushEndpoint('https://web.push.apple.com/abc'), true);
  assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1:4174/api/developer/stats'), false);
  assert.equal(isValidPushEndpoint('https://192.168.1.1/admin'), false);
  assert.equal(isValidPushEndpoint('https://localhost/'), false);
  assert.equal(isValidPushEndpoint(''), false);
  assert.equal(isValidPushEndpoint(undefined), false);
});
