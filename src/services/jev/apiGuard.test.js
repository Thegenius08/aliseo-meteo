import { describe, it, expect } from 'vitest';
import {
  createRateLimiter,
  createSharedRateLimiter,
  canonicalJevPayload,
  jevPayloadHash,
  isAllowedApiOrigin,
  validateJevRequestBody,
  clientIpFromRequest,
} from './apiGuard.js';
import { buildJevCacheKey } from './jevCache.js';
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

  it('preferisce x-real-ip (impostato dalla piattaforma) a x-forwarded-for', () => {
    expect(clientIpFromRequest({
      headers: { 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '198.51.100.1' },
    })).toBe('203.0.113.10');
  });
});

describe('apiGuard CORS allowlist', () => {
  it('consente origini proprie, same-host, locale (dev) e Capacitor', () => {
    expect(isAllowedApiOrigin(undefined, 'meteo-consensus-app-1.vercel.app', {})).toBe(true);
    expect(isAllowedApiOrigin('https://aliseo-meteo.vercel.app', 'altro.vercel.app', {})).toBe(true);
    expect(isAllowedApiOrigin('https://meteo-consensus-app-1.vercel.app', 'altro.vercel.app', {})).toBe(true);
    expect(isAllowedApiOrigin('https://preview-xyz.vercel.app', 'preview-xyz.vercel.app', {})).toBe(true);
    expect(isAllowedApiOrigin('http://localhost:5173', 'localhost:4174', {})).toBe(true);
    expect(isAllowedApiOrigin('http://192.168.1.20:5173', 'localhost:4174', {})).toBe(true);
    expect(isAllowedApiOrigin('capacitor://localhost', 'meteo-consensus-app-1.vercel.app', {})).toBe(true);
  });

  it('rifiuta siti terzi', () => {
    expect(isAllowedApiOrigin('https://evil.example', 'meteo-consensus-app-1.vercel.app', {})).toBe(false);
    expect(isAllowedApiOrigin('https://aliseo-meteo.vercel.app.evil.example', 'aliseo-meteo.vercel.app', {})).toBe(false);
    expect(isAllowedApiOrigin('https://meteo-consensus-app-1.vercel.app.evil.example', 'meteo-consensus-app-1.vercel.app', {})).toBe(false);
    expect(isAllowedApiOrigin('non-un-url', 'meteo-consensus-app-1.vercel.app', {})).toBe(false);
  });

  it('in produzione rifiuta origini localhost/LAN, mantiene proprie e Capacitor', () => {
    const prod = { VERCEL_ENV: 'production' };
    const host = 'meteo-consensus-app-1.vercel.app';
    expect(isAllowedApiOrigin('http://localhost:5173', host, prod)).toBe(false);
    expect(isAllowedApiOrigin('http://127.0.0.1:5173', host, prod)).toBe(false);
    expect(isAllowedApiOrigin('http://192.168.1.20:5173', host, prod)).toBe(false);
    expect(isAllowedApiOrigin('http://pc-di-matteo.local:5173', host, prod)).toBe(false);
    expect(isAllowedApiOrigin('https://aliseo-meteo.vercel.app', host, prod)).toBe(true);
    expect(isAllowedApiOrigin('https://meteo-consensus-app-1.vercel.app', host, prod)).toBe(true);
    expect(isAllowedApiOrigin('capacitor://localhost', host, prod)).toBe(true);
    expect(isAllowedApiOrigin('ionic://localhost', host, prod)).toBe(true);
  });

  it('Host pubblico (anche senza VERCEL_ENV) = deploy pubblico: niente locale', () => {
    expect(isAllowedApiOrigin('http://localhost:5173', 'preview-xyz.vercel.app', {})).toBe(false);
    expect(isAllowedApiOrigin('http://localhost:5173', 'preview-xyz.vercel.app', { VERCEL_ENV: 'preview' })).toBe(false);
    // Dev locale: Host locale o assente, origini locali consentite.
    expect(isAllowedApiOrigin('http://localhost:5173', '127.0.0.1:4174', {})).toBe(true);
    expect(isAllowedApiOrigin('http://192.168.1.20:5173', undefined, {})).toBe(true);
    expect(isAllowedApiOrigin('http://localhost:5173', 'localhost:4174', { VERCEL_ENV: 'development' })).toBe(true);
  });

  it('ALLOW_LOCAL_ORIGINS esplicita vince su produzione e su dev', () => {
    const host = 'meteo-consensus-app-1.vercel.app';
    expect(isAllowedApiOrigin('http://localhost:5173', host, { VERCEL_ENV: 'production', ALLOW_LOCAL_ORIGINS: '1' })).toBe(true);
    expect(isAllowedApiOrigin('http://localhost:5173', 'localhost:4174', { ALLOW_LOCAL_ORIGINS: '0' })).toBe(false);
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

  it('arrotonda le coordinate a 2 decimali lato server (meta e location)', () => {
    const data = {
      payload: { location: { lat: 45.46427, lon: 9.18951 }, ensemble: { temperature: { p50: 20 } } },
      meta: { ...meta, latitude: 45.46427, longitude: 9.18951, analysisType: 'calibration' },
    };
    expect(validateJevRequestBody(data, 'calibrate').ok).toBe(true);
    expect(data.meta.latitude).toBe(45.46);
    expect(data.meta.longitude).toBe(9.19);
    expect(data.payload.location).toEqual({ lat: 45.46, lon: 9.19 });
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

describe('apiGuard validazione semantica (anti cache-poisoning)', () => {
  const meta = { latitude: 45.6, longitude: 9.26, forecastTime: '2026-09-20T17:00', analysisType: 'forecast', payloadVersion: 1 };
  const good = {
    models: 21,
    temp: { avg: 20.1, min: 15, max: 25, spread: 3.2 },
    precipitation: { probability_avg: 40, probability_spread: 20, amount_avg: 0.35, amount_max: 1.2 },
    wind: { avg: 12.5, max: 30, gust_max: 45 },
    thunderstorm_probability: 10,
    snow_probability: 0,
    official_warning: false,
    forecast_horizon_hours: 24,
    statistical_agreement: 0.82,
    outlier_count: 1,
  };

  it('accetta il payload reale completo', () => {
    expect(validateJevRequestBody({ payload: good, meta }, 'analyze').ok).toBe(true);
  });

  it('rifiuta tipi sbagliati e range assurdi prima dell upstream', () => {
    const bad = [
      { ...good, temp: { avg: { __proto__: { polluted: true } } } },
      { ...good, temp: 'caldo' },
      { ...good, temp: { avg: 9999 } },
      { ...good, temp: { avg: 20, evil: 1 } },
      { ...good, models: 21.5 },
      { ...good, models: 100000 },
      { ...good, precipitation: { probability_avg: 140 } },
      { ...good, wind: { avg: -5 } },
      { ...good, official_warning: 'no' },
      { ...good, statistical_agreement: 7 },
      { ...good, outlier_count: -1 },
    ];
    for (const payload of bad) {
      const r = validateJevRequestBody({ payload, meta }, 'analyze');
      expect(r.ok).toBe(false);
      expect(r.status).toBe(400);
    }
  });

  it('rifiuta chiavi __proto__/constructor a ogni livello', () => {
    const payload = JSON.parse('{"models":21,"temp":{"avg":20,"__proto__":{"x":1}}}');
    expect(validateJevRequestBody({ payload, meta }, 'analyze').ok).toBe(false);
    const payload2 = JSON.parse('{"models":21,"temp":{"avg":20},"constructor":1}');
    expect(validateJevRequestBody({ payload: payload2, meta }, 'analyze').ok).toBe(false);
  });

  it('calibrate: tipi/range semantici', () => {
    const calMeta = { ...meta, analysisType: 'calibration' };
    const goodCal = {
      location: { lat: 45.61, lon: 9.24 }, leadHours: 6,
      ensemble: { temperature: { p10: 19, p50: 20, p90: 21, spread: 2 }, precipitationProbability: 40, precipitation: 1, wind: 12, windGusts: 25 },
      topSignals: [{ type: 'radar', signal: 'rain' }, { type: 'ensemble', signal: 'high_agreement' }],
      confidence: 0.8,
      observationBias: { temperature: 0.4, precipitation: 0, wind: -1 },
    };
    expect(validateJevRequestBody({ payload: goodCal, meta: calMeta }, 'calibrate').ok).toBe(true);
    expect(validateJevRequestBody({ payload: { ...goodCal, confidence: 80 }, meta: calMeta }, 'calibrate').ok).toBe(false);
    expect(validateJevRequestBody({ payload: { ...goodCal, ensemble: { temperature: { p50: 'x' } } }, meta: calMeta }, 'calibrate').ok).toBe(false);
    expect(validateJevRequestBody({ payload: { ...goodCal, topSignals: [{ type: 'x', signal: { evil: 1 } }] }, meta: calMeta }, 'calibrate').ok).toBe(false);
    expect(validateJevRequestBody({ payload: { ...goodCal, location: { lat: 999, lon: 0 } }, meta: calMeta }, 'calibrate').ok).toBe(false);
  });
});

describe('jevPayloadHash / chiave cache anti-poisoning', () => {
  const meta = { latitude: 45.61, longitude: 9.24, forecastTime: '2026-09-20T17:00', analysisType: 'forecast', payloadVersion: 1 };
  const payload = { models: 21, temp: { avg: 20.1, min: 15, max: 25 }, official_warning: false };

  it('payload identico (ordine chiavi diverso) -> stessa chiave', () => {
    const reordered = { official_warning: false, temp: { max: 25, min: 15, avg: 20.1 }, models: 21 };
    expect(canonicalJevPayload(payload)).toBe(canonicalJevPayload(reordered));
    expect(jevPayloadHash(payload)).toBe(jevPayloadHash(reordered));
    const k1 = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
    const k2 = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(reordered) });
    expect(k1).toBe(k2);
  });

  it('payload diverso stessa localita/ora -> chiave diversa', () => {
    const poisoned = { ...payload, temp: { avg: -30, min: -35, max: -25 } };
    const k1 = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(payload) });
    const k2 = buildJevCacheKey({ ...meta, payloadHash: jevPayloadHash(poisoned) });
    expect(k1).not.toBe(k2);
  });

  it('float quasi uguali normalizzati a 2 decimali condividono la chiave', () => {
    expect(jevPayloadHash({ a: 20.104 })).toBe(jevPayloadHash({ a: 20.10 }));
    expect(jevPayloadHash({ a: -0 })).toBe(jevPayloadHash({ a: 0 }));
  });
});

describe('createSharedRateLimiter (Redis REST)', () => {
  it('senza env Redis usa il fallback in-memory', async () => {
    const limiter = createSharedRateLimiter({ limit: 2, windowMs: 60000, env: {} });
    expect(limiter.shared).toBe(false);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(true);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(true);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(false);
  });

  it('con Redis conta in modo condiviso e blocca oltre il limite', async () => {
    let count = 0;
    const seen = [];
    const fetchImpl = async (url, opts) => {
      seen.push({ url, body: JSON.parse(opts.body) });
      count += 1;
      return { ok: true, json: async () => [{ result: [count, 59000] }] };
    };
    const limiter = createSharedRateLimiter({
      limit: 2, windowMs: 60000, namespace: 'analyze',
      env: { UPSTASH_REDIS_REST_URL: 'https://fake.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' },
      fetchImpl,
    });
    expect(limiter.shared).toBe(true);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(true);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(true);
    const blocked = await limiter.check('1.2.3.4');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(59000);
    // Chiave Redis senza IP in chiaro.
    expect(seen[0].body[0][3]).not.toContain('1.2.3.4');
    expect(seen[0].body[0][3]).toContain('atmo:rl:analyze:');
  });

  it('se Redis non risponde ripiega sul limite locale (mai illimitato)', async () => {
    const limiter = createSharedRateLimiter({
      limit: 1, windowMs: 60000,
      env: { KV_REST_API_URL: 'https://fake-kv.upstash.io', KV_REST_API_TOKEN: 't' },
      fetchImpl: async () => { throw new Error('down'); },
    });
    expect((await limiter.check('1.2.3.4')).allowed).toBe(true);
    expect((await limiter.check('1.2.3.4')).allowed).toBe(false);
  });
});
