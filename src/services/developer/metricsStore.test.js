import { describe, it, expect, vi } from 'vitest';
import {
  createMemoryMetricsStore,
  createRestMetricsStore,
  createMetricsStore,
  createLazyMetricsStore,
  describeMetricsStoreEnv,
  METRICS_PREFIX,
  TEST_METRICS_PREFIX,
} from './metricsStore.js';

/** Fake Upstash REST in-memory: gestisce INCRBY/SET/MGET/DEL via /pipeline. */
function createFakeUpstash() {
  const data = new Map();
  const fetchImpl = vi.fn(async (url, opts) => {
    expect(url.endsWith('/pipeline')).toBe(true);
    expect(opts.headers.Authorization).toMatch(/^Bearer .+/);
    const commands = JSON.parse(opts.body);
    const results = commands.map(([cmd, ...args]) => {
      if (cmd === 'INCRBY') {
        const [key, by] = args;
        const next = (Number(data.get(key)) || 0) + Number(by);
        data.set(key, String(next));
        return { result: next };
      }
      if (cmd === 'SET') {
        const [key, value] = args;
        data.set(key, value);
        return { result: 'OK' };
      }
      if (cmd === 'MGET') {
        return { result: args.map((k) => (data.has(k) ? data.get(k) : null)) };
      }
      if (cmd === 'DEL') {
        let n = 0;
        for (const k of args) if (data.delete(k)) n += 1;
        return { result: n };
      }
      return { error: `ERR unknown command ${cmd}` };
    });
    return { ok: true, status: 200, json: async () => results };
  });
  return { data, fetchImpl };
}

describe('metricsStore', () => {
  it('memory: incrementi atomici e reset', async () => {
    const store = createMemoryMetricsStore();
    await store.increment({ requests: 1 });
    await store.increment({ requests: 1 });
    expect((await store.readAll()).requests).toBe(2);
    await store.reset();
    expect((await store.readAll()).requests).toBeUndefined();
  });

  it('memory: apply esegue INCR e SET insieme', async () => {
    const store = createMemoryMetricsStore();
    await store.apply({ incr: { success: 1, latencySumMs: 200, latencyCount: 1 }, set: { lastSuccessAt: 'x' } });
    const raw = await store.readAll();
    expect(raw.success).toBe(1);
    expect(raw.latencySumMs).toBe(200);
    expect(raw.lastSuccessAt).toBe('x');
  });

  it('rest: invia INCRBY atomici verso /pipeline con Bearer token', async () => {
    const calls = [];
    const fetchImpl = vi.fn(async (url, opts) => {
      calls.push({ url, opts, body: JSON.parse(opts.body) });
      return { ok: true, status: 200, json: async () => [{ result: 'OK' }] };
    });
    const store = createRestMetricsStore({ url: 'https://fake.upstash.io/', token: 'secret-token', fetchImpl });
    await store.apply({ incr: { requests: 1 }, set: { lastSource: 'jev' } });

    expect(calls[0].url).toBe('https://fake.upstash.io/pipeline');
    expect(calls[0].opts.headers.Authorization).toBe('Bearer secret-token');
    expect(calls[0].body).toEqual([
      ['INCRBY', `${METRICS_PREFIX}requests`, '1'],
      ['SET', `${METRICS_PREFIX}lastSource`, 'jev'],
    ]);
  });

  it('rest: due INCRBY concorrenti sono operazioni atomiche separate (nessun read-modify-write)', async () => {
    const bodies = [];
    const fetchImpl = vi.fn(async (url, opts) => {
      bodies.push(JSON.parse(opts.body));
      return { ok: true, status: 200, json: async () => [{ result: 1 }] };
    });
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    await Promise.all([store.increment({ requests: 1 }), store.increment({ requests: 1 })]);
    expect(bodies).toHaveLength(2);
    for (const b of bodies) expect(b[0][0]).toBe('INCRBY');
  });

  it('rest: readAll usa MGET e mappa i valori', async () => {
    const fetchImpl = vi.fn(async (url, opts) => {
      const cmds = JSON.parse(opts.body);
      expect(cmds[0][0]).toBe('MGET');
      return {
        ok: true,
        status: 200,
        json: async () => [{ result: cmds[0].slice(1).map((k) => (k.endsWith('requests') ? '5' : null)) }],
      };
    });
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    const raw = await store.readAll();
    expect(raw.requests).toBe('5');
  });

  it('rest: errore HTTP => reject (gestito best effort a monte)', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    await expect(store.increment({ requests: 1 })).rejects.toThrow('storage HTTP 500');
  });

  it('factory: usa Redis REST solo se url+token presenti, altrimenti memory', () => {
    expect(createMetricsStore({}).kind).toBe('memory');
    expect(createMetricsStore({ KV_REST_API_URL: 'u' }).kind).toBe('memory');
    expect(createMetricsStore({ KV_REST_API_URL: 'u', KV_REST_API_TOKEN: 't' }).kind).toBe('redis-rest');
    expect(createMetricsStore({ UPSTASH_REDIS_REST_URL: 'u', UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('redis-rest');
  });

  it('factory: valori con soli spazi/newline non sono configurazione valida', () => {
    expect(createMetricsStore({ KV_REST_API_URL: '  \n ', KV_REST_API_TOKEN: 't' }).kind).toBe('memory');
    expect(createMetricsStore({ KV_REST_API_URL: 'https://x.upstash.io\n', KV_REST_API_TOKEN: '  t \n' }).kind).toBe('redis-rest');
  });

  it('factory: mai mescolare URL di una coppia con token dell\u2019altra', () => {
    // Solo URL KV + solo token Upstash -> memory (non un ibrido che darebbe 401).
    expect(createMetricsStore({ KV_REST_API_URL: 'u', UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('memory');
    expect(createMetricsStore({ UPSTASH_REDIS_REST_URL: 'u', KV_REST_API_TOKEN: 't' }).kind).toBe('memory');
  });

  it('describeMetricsStoreEnv: solo booleani, mai segreti', () => {
    const d = describeMetricsStoreEnv({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 'super-secret' });
    expect(d).toEqual({ configured: true, provider: 'kv' });
    expect(JSON.stringify(d)).not.toContain('super-secret');
    expect(JSON.stringify(d)).not.toContain('https://x');
    expect(describeMetricsStoreEnv({ UPSTASH_REDIS_REST_URL: 'u', UPSTASH_REDIS_REST_TOKEN: 't' })).toEqual({ configured: true, provider: 'upstash' });
    expect(describeMetricsStoreEnv({})).toEqual({ configured: false, provider: 'memory' });
  });

  it('rest: errore per-comando nel body con HTTP 200 => reject (non silenzioso)', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => [{ result: 'OK' }, { error: 'ERR wrong type' }] }));
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    await expect(store.apply({ incr: { requests: 1 }, set: { lastSource: 'jev' } })).rejects.toThrow('storage error');
  });

  it('rest: errore top-level {error} nel body => reject', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ error: 'invalid token' }) }));
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    await expect(store.readAll()).rejects.toThrow('storage error');
  });

  it('rest: ciclo write -> read -> increment -> read -> reset -> read (fake Upstash, no JEV)', async () => {
    const { fetchImpl } = createFakeUpstash();
    const store = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl, prefix: TEST_METRICS_PREFIX });
    await store.set({ lastSource: 'probe-1' });
    expect((await store.readAll()).lastSource).toBe('probe-1');
    await store.increment({ requests: 1 });
    await store.increment({ requests: 1 });
    expect(Number((await store.readAll()).requests)).toBe(2);
    await store.reset();
    const after = await store.readAll();
    expect(after.requests).toBeNull();
    expect(after.lastSource).toBeNull();
  });

  it('rest: prefix di test isolato dalle chiavi reali', async () => {
    const { fetchImpl, data } = createFakeUpstash();
    const real = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl });
    const test = createRestMetricsStore({ url: 'https://fake', token: 't', fetchImpl, prefix: TEST_METRICS_PREFIX });
    await real.increment({ requests: 5 });
    await test.increment({ requests: 1 });
    expect(Number((await real.readAll()).requests)).toBe(5);
    expect(Number((await test.readAll()).requests)).toBe(1);
    await test.reset();
    expect(Number((await real.readAll()).requests)).toBe(5);
    expect(data.has(`${METRICS_PREFIX}requests`)).toBe(true);
  });

  it('lazy: resta memory senza env, passa a redis quando le env compaiono', () => {
    const env = {};
    const store = createLazyMetricsStore(() => env);
    expect(store.kind).toBe('memory');
    expect(store.configured).toBe(false);
    env.KV_REST_API_URL = 'https://x.upstash.io';
    env.KV_REST_API_TOKEN = 'tok';
    // Si ri-risolve: niente piu' memory bloccato dal module load (punto 8).
    expect(store.kind).toBe('redis-rest');
    expect(store.configured).toBe(true);
  });
});
