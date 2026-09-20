import { describe, it, expect, vi, afterEach } from 'vitest';
import { readJevEnv, callJev, JEV_DEFAULT_BASE_URL } from './jevServerCore.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('readJevEnv', () => {
  it('fa trim di key/baseUrl/model (spazi o newline da Vercel) e legge il timeout', () => {
    const env = readJevEnv({
      JEV_API_KEY: '  chiave-123\n',
      JEV_BASE_URL: 'https://api.typesafe.ai/v1/systemone/  ',
      JEV_MODEL: ' jev-latest ',
      JEV_ENABLED: 'true',
      JEV_TIMEOUT_MS: '1500',
    });
    expect(env.apiKey).toBe('chiave-123');
    expect(env.baseUrl).toBe('https://api.typesafe.ai/v1/systemone');
    expect(env.model).toBe('jev-latest');
    expect(env.timeoutMs).toBe(1500);
    expect(env.enabled).toBe(true);
  });

  it('usa i default quando le variabili mancano', () => {
    const env = readJevEnv({});
    expect(env.baseUrl).toBe(JEV_DEFAULT_BASE_URL);
    expect(env.model).toBe('jev-latest');
    expect(env.enabled).toBe(true);
  });
});

describe('callJev: classificazione errori upstream', () => {
  function mock(status) {
    global.fetch = vi.fn(async () => ({ ok: false, status, json: async () => ({}) }));
  }

  it('401 -> auth_error (con status reale)', async () => {
    mock(401);
    await expect(callJev({ payload: {}, questions: {}, apiKey: 'x' })).rejects.toMatchObject({ code: 'auth_error', status: 401 });
  });

  it('422 -> bad_request', async () => {
    mock(422);
    await expect(callJev({ payload: {}, questions: {}, apiKey: 'x' })).rejects.toMatchObject({ code: 'bad_request', status: 422 });
  });

  it('429 -> rate_limit', async () => {
    mock(429);
    await expect(callJev({ payload: {}, questions: {}, apiKey: 'x' })).rejects.toMatchObject({ code: 'rate_limit', status: 429 });
  });

  it('500 -> server_error', async () => {
    mock(500);
    await expect(callJev({ payload: {}, questions: {}, apiKey: 'x' })).rejects.toMatchObject({ code: 'server_error', status: 500 });
  });

  it('200 -> restituisce il body', async () => {
    global.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ answers: {} }) }));
    const body = await callJev({ payload: {}, questions: {}, apiKey: 'x' });
    expect(body.answers).toEqual({});
  });
});
