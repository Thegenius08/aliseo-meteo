import { describe, it, expect } from 'vitest';
import {
  createRateLimiter,
  isAllowedApiOrigin,
  validateJevRequestBody,
  clientIpFromRequest,
} from './apiGuard.js';
import { escapeHtml } from '../../utils/escapeHtml.js';

describe('apiGuard rate limiter', () => {
  it('consente fino al limite poi blocca con retryAfter', () => {
    let t = 1000;
    const limiter = createRateLimiter({ limit: 3, windowMs: 60000, now: () => t });
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    // Altro IP non influenzato; dopo la finestra si riparte.
    expect(limiter.check('5.6.7.8').allowed).toBe(true);
    t += 60001;
    expect(limiter.check('1.2.3.4').allowed).toBe(true);
  });

  it('estrae IP da x-forwarded-for', () => {
    expect(clientIpFromRequest({ headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } })).toBe('203.0.113.9');
    expect(clientIpFromRequest({ headers: {}, socket: { remoteAddress: '127.0.0.1' } })).toBe('127.0.0.1');
  });
});

describe('apiGuard CORS allowlist', () => {
  it('consente origini proprie, same-host, locale e Capacitor', () => {
    expect(isAllowedApiOrigin(undefined, 'meteo-consensus-app-1.vercel.app')).toBe(true);
    expect(isAllowedApiOrigin('https://meteo-consensus-app-1.vercel.app', 'altro.vercel.app')).toBe(true);
    expect(isAllowedApiOrigin('https://preview-xyz.vercel.app', 'preview-xyz.vercel.app')).toBe(true);
    expect(isAllowedApiOrigin('http://localhost:5173', 'localhost:4174')).toBe(true);
    expect(isAllowedApiOrigin('http://192.168.1.20:5173', 'localhost:4174')).toBe(true);
    expect(isAllowedApiOrigin('capacitor://localhost', 'meteo-consensus-app-1.vercel.app')).toBe(true);
  });

  it('rifiuta siti terzi', () => {
    expect(isAllowedApiOrigin('https://evil.example', 'meteo-consensus-app-1.vercel.app')).toBe(false);
    expect(isAllowedApiOrigin('https://meteo-consensus-app-1.vercel.app.evil.example', 'meteo-consensus-app-1.vercel.app')).toBe(false);
    expect(isAllowedApiOrigin('non-un-url', 'meteo-consensus-app-1.vercel.app')).toBe(false);
  });
});

describe('apiGuard validazione payload Jev', () => {
  const meta = { latitude: 45.6, longitude: 9.26, forecastTime: '2026-09-20T17:00', analysisType: 'forecast', payloadVersion: 1 };

  it('accetta il payload reale compatto analyze/calibrate', () => {
    expect(validateJevRequestBody({
      payload: { models: 40, temp: { avg: 20, min: 15, max: 25, spread: 3 }, official_warning: false },
      meta,
    }, 'analyze').ok).toBe(true);
    expect(validateJevRequestBody({
      payload: { location: { lat: 45.6, lon: 9.26 }, leadHours: 6, ensemble: { temperature: { p50: 20 } }, topSignals: [{ type: 'x', signal: 1 }], confidence: 0.8 },
      meta: { ...meta, analysisType: 'calibration' },
    }, 'calibrate').ok).toBe(true);
  });

  it('rifiuta campi arbitrari, meta fuori range e stringhe enormi', () => {
    expect(validateJevRequestBody({ payload: { models: 1, evil: 'x' }, meta }, 'analyze').ok).toBe(false);
    expect(validateJevRequestBody({ payload: { models: 1 }, meta: { ...meta, latitude: 999 } }, 'analyze').ok).toBe(false);
    expect(validateJevRequestBody({ payload: { models: 'x'.repeat(5000) }, meta }, 'analyze').ok).toBe(false);
    expect(validateJevRequestBody(null, 'analyze').ok).toBe(false);
  });

  it('payload oltre il cap -> 413', () => {
    const big = { payload: { temp: { avg: 1 } }, meta, extra: 'x'.repeat(40000) };
    const result = validateJevRequestBody(big, 'analyze');
    expect(result.ok).toBe(false);
    expect(result.status).toBe(413);
  });
});

describe('escapeHtml', () => {
  it('neutralizza markup nel nome localita', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(escapeHtml("L'Aquila & dintorni")).toBe('L&#39;Aquila &amp; dintorni');
    expect(escapeHtml(null)).toBe('');
  });
});
