import { describe, it, expect } from 'vitest';

// Fail-closed: SENZA DEVELOPER_PASSWORD_HASH la Developer Mode deve essere
// chiusa (503 not_configured), mai ad accesso libero come in passato.
process.env.JEV_ENABLED = 'true';
process.env.JEV_API_KEY = 'test-key';
delete process.env.DEVELOPER_PASSWORD_HASH;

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

describe('Developer Mode fail-closed (hash non configurato)', () => {
  it.each([
    ['GET', '/api/developer/stats'],
    ['GET', '/api/developer/jev'],
    ['GET', '/api/developer/system'],
    ['GET', '/api/developer/logs'],
    ['POST', '/api/developer/metrics/reset'],
    ['POST', '/api/developer/test/jev'],
    ['POST', '/api/developer/test/fallback'],
    ['POST', '/api/developer/storage/test'],
    ['POST', '/api/developer/login'],
    ['POST', '/api/developer/logout'],
  ])('%s %s -> 503 not_configured', async (method, url) => {
    const res = makeRes();
    await handler(makeReq(method, url, {}), res);
    expect(res.statusCode).toBe(503);
    expect(JSON.parse(res.body).reason).toBe('not_configured');
  });

  it('le API pubbliche restano vive (/api/status 200)', async () => {
    const res = makeRes();
    await handler(makeReq('GET', '/api/status'), res);
    expect(res.statusCode).toBe(200);
  });
});
