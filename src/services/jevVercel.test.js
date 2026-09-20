import { describe, it, expect, afterEach, vi } from 'vitest';

// Le env vanno impostate PRIMA dell'import: la funzione legge process.env all'avvio.
process.env.JEV_ENABLED = 'true';
process.env.JEV_API_KEY = 'test-key';
process.env.JEV_MODEL = 'jev-latest';

const { default: handler } = await import('./jev/jevVercel.js');

function makeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    end(b) { this.body = b; },
  };
}

function makeReq(method, url, body) {
  return { method, url, headers: {}, body, on() {} };
}

function parse(res) {
  return res.body ? JSON.parse(res.body) : null;
}

function validDecision() {
  return {
    model: 'jev-1.13.0',
    answers: {
      forecast_confidence: { type: 'score', score: 3.2 },
      model_agreement: { type: 'choice', choice: 'high', probabilities: { very_low: 0, low: 0.1, medium: 0.1, high: 0.7, very_high: 0.1 } },
      severe_weather_risk: { type: 'choice', choice: 'low', probabilities: { none: 0.2, low: 0.7, moderate: 0.1, high: 0, extreme: 0 } },
      anomaly: { type: 'noul', noul: 0.2 },
      notify_user: { type: 'noul', noul: 0.1 },
      notification_priority: { type: 'choice', choice: 'none', probabilities: { none: 0.9, low: 0.1, medium: 0, high: 0, critical: 0 } },
    },
    usage: { input_tokens: 100, output_tokens: 10 },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Vercel serverless function (src/services/jev/jevVercel.js)', () => {
  it('GET /api/status riporta backend vercel e JEV configurato', async () => {
    const res = makeRes();
    await handler(makeReq('GET', '/api/status'), res);
    const body = parse(res);
    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.backend).toBe('vercel');
    expect(body.jev.configured).toBe(true);
  });

  it('GET /api/jev/status riporta enabled/configured/model reali', async () => {
    const res = makeRes();
    await handler(makeReq('GET', '/api/jev/status'), res);
    const body = parse(res);
    expect(body.enabled).toBe(true);
    expect(body.configured).toBe(true);
    expect(body.model).toBe('jev-latest');
  });

  it('POST /api/jev/analyze usa JEV e risponde ok (una sola chiamata)', async () => {
    global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => validDecision() }));
    const res = makeRes();
    await handler(makeReq('POST', '/api/jev/analyze', {
      payload: { models: 40 },
      meta: { latitude: 45.6, longitude: 9.26, forecastTime: '2026-09-20T17:00', analysisType: 'forecast', payloadVersion: 1 },
    }), res);
    const body = parse(res);
    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.answers).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('lo stato JEV non espone mai la chiave API', async () => {
    const res = makeRes();
    await handler(makeReq('GET', '/api/jev/status'), res);
    expect(res.body || '').not.toContain('test-key');
  });

  it('endpoint sconosciuto -> 404', async () => {
    const res = makeRes();
    await handler(makeReq('GET', '/api/nope'), res);
    expect(res.statusCode).toBe(404);
  });
});
