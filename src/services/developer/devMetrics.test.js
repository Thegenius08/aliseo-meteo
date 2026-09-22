import { describe, it, expect } from 'vitest';
import { createDevMetrics } from './devMetrics.js';
import { createMemoryMetricsStore } from './metricsStore.js';

describe('createDevMetrics', () => {
  it('conta richieste, successi, fallimenti e latenza media', async () => {
    let now = 0;
    const m = createDevMetrics({ now: () => now });

    await m.noteRequest();
    await m.noteCacheMiss();
    now = 100;
    await m.noteSuccess({ latencyMs: 180, usage: { input_tokens: 1000, output_tokens: 20 } });

    await m.noteRequest();
    await m.noteFailure({ reason: 'timeout', latencyMs: 4000 });

    const s = await m.snapshot();
    expect(s.requests).toBe(2);
    expect(s.success).toBe(1);
    expect(s.failure).toBe(1);
    expect(s.timeouts).toBe(1);
    expect(s.fallbacks).toBe(1);
    expect(s.avgLatencyMs).toBe(2090);
    expect(s.lastLatencyMs).toBe(4000);
    expect(s.lastSource).toBe('statistics');
    expect(s.inputTokensTotal).toBe(1000);
    expect(s.outputTokensTotal).toBe(20);
    expect(s.fallbackRate).toBe(0.5);
    expect(s.cache.misses).toBe(1);
  });

  it('cache hit imposta la source a jev', async () => {
    const m = createDevMetrics();
    await m.noteCacheHit();
    const s = await m.snapshot();
    expect(s.lastSource).toBe('jev');
    expect(s.cache.hits).toBe(1);
  });

  it('stima il costo dai token di input', async () => {
    const m = createDevMetrics({ pricePerMTok: 0.042 });
    await m.noteSuccess({ latencyMs: 120, usage: { input_tokens: 1_000_000 } });
    expect((await m.snapshot()).estimatedCostUsd).toBeCloseTo(0.042, 10);
  });

  it('il registro eventi e limitato a 100', () => {
    const m = createDevMetrics({ maxEvents: 100 });
    for (let i = 0; i < 150; i++) m.log('evento ' + i);
    const events = m.getEvents();
    expect(events).toHaveLength(100);
    expect(events[99]).toContain('evento 149');
    expect(events[0]).toContain('evento 50');
  });

  it('non espone mai dati sensibili', async () => {
    const m = createDevMetrics();
    await m.noteFallback({ reason: 'missing_api_key' });
    const s = JSON.stringify(await m.snapshot());
    // Nessuna chiave, token, hash o header Authorization.
    expect(s).not.toMatch(/sk-[A-Za-z0-9]{8,}/);
    expect(s).not.toMatch(/\$2[aby]\$/);
    expect(s).not.toMatch(/scrypt\$/);
    expect(s).not.toMatch(/bearer\s/i);
    expect(s).not.toMatch(/authorization/i);
    expect(s).not.toMatch(/password/i);
  });

  it('token/costo sono N/D finche\' una risposta non fornisce davvero l\'usage', async () => {
    const m = createDevMetrics();
    const s = await m.snapshot();
    expect(s.inputTokensTotal).toBeNull();
    expect(s.outputTokensTotal).toBeNull();
    expect(s.estimatedCostUsd).toBeNull();
    expect(s.usageSeen).toBe(false);
  });

  describe('micro-calibrazione Jev -> telemetria generale (Advanced Ensemble)', () => {
    it('successo: requests+1, success+1, latenza/lastSuccess/token/costo valorizzati', async () => {
      let now = 1000;
      const m = createDevMetrics({ pricePerMTok: 0.042, now: () => now });
      await m.noteCalibrationRequest();
      now = 1646;
      await m.noteCalibrationSuccess({ latencyMs: 646, usage: { input_tokens: 764, output_tokens: 74 } });

      const s = await m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(1);
      expect(s.failure).toBe(0);
      expect(s.timeouts).toBe(0);
      expect(s.fallbacks).toBe(0);
      expect(s.lastLatencyMs).toBe(646);
      expect(s.avgLatencyMs).toBe(646);
      expect(s.lastSuccessAt).toBe(new Date(1646).toISOString());
      expect(s.lastFailureReason).toBeNull();
      expect(s.lastSource).toBe('jev');
      expect(s.inputTokensLast).toBe(764);
      expect(s.inputTokensTotal).toBe(764);
      expect(s.outputTokensTotal).toBe(74);
      expect(s.estimatedCostUsd).toBeCloseTo((764 / 1_000_000) * 0.042, 10);
      // contatori specifici della calibrazione mantenuti
      expect(s.calibrationRequests).toBe(1);
      expect(s.calibrationSuccess).toBe(1);
      expect(s.calibrationLatencyLast).toBe(646);
      expect(s.lastCalibrationAt).toBe(new Date(1646).toISOString());
    });

    it('fallimento: requests+1, failure+1, success invariato, lastFailure valorizzato', async () => {
      const m = createDevMetrics();
      await m.noteCalibrationRequest();
      await m.noteCalibrationFailure({ reason: 'http_error', latencyMs: 300 });
      const s = await m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(0);
      expect(s.failure).toBe(1);
      expect(s.timeouts).toBe(0);
      expect(s.lastFailureReason).toBe('http_error');
      expect(s.lastFailureAt).not.toBeNull();
      expect(s.avgLatencyMs).toBe(300);
      expect(s.calibrationFailure).toBe(1);
    });

    it('timeout: requests+1, timeout+1 e failure coerente', async () => {
      const m = createDevMetrics();
      await m.noteCalibrationRequest();
      await m.noteCalibrationFailure({ reason: 'timeout', latencyMs: 1500 });
      const s = await m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.failure).toBe(1);
      expect(s.timeouts).toBe(1);
      expect(s.calibrationTimeout).toBe(1);
      expect(s.lastFailureReason).toBe('timeout');
    });

    it('una singola chiamata Jev produce UNA sola registrazione generale', async () => {
      const m = createDevMetrics();
      await m.noteCalibrationRequest();
      await m.noteCalibrationSuccess({ latencyMs: 100 });
      const s = await m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(1);
      expect(s.calibrationRequests).toBe(1);
      expect(s.calibrationSuccess).toBe(1);
    });
  });

  describe('storage condiviso (persistenza cross-istanza)', () => {
    it('due istanze sullo stesso store condividono le metriche', async () => {
      const store = createMemoryMetricsStore();
      const a = createDevMetrics({ store });
      await a.noteCalibrationRequest();
      await a.noteCalibrationSuccess({ latencyMs: 500, usage: { input_tokens: 100 } });

      // "nuova istanza" (cold start): stesso storage, stato diverso in memoria.
      const b = createDevMetrics({ store });
      const s = await b.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(1);
      expect(s.calibrationSuccess).toBe(1);
      expect(s.lastLatencyMs).toBe(500);
      expect(s.lastSuccessAt).not.toBeNull();
      expect(s.inputTokensTotal).toBe(100);
    });

    it('due incrementi consecutivi non perdono dati', async () => {
      const store = createMemoryMetricsStore();
      const a = createDevMetrics({ store });
      const b = createDevMetrics({ store });
      await Promise.all([a.noteRequest(), b.noteRequest()]);
      await Promise.all([a.noteCacheMiss(), b.noteCacheMiss()]);
      const s = await a.snapshot();
      expect(s.requests).toBe(2);
      expect(s.cacheMisses).toBe(2);
    });

    it('reset azzera lo storage condiviso e resta applicato', async () => {
      const store = createMemoryMetricsStore();
      const a = createDevMetrics({ store });
      await a.noteRequest();
      await a.noteSuccess({ latencyMs: 100 });
      expect((await a.snapshot()).requests).toBe(1);

      const ok = await a.reset();
      expect(ok).toBe(true);

      const b = createDevMetrics({ store });
      const s = await b.snapshot();
      expect(s.requests).toBe(0);
      expect(s.success).toBe(0);
      expect(s.lastSuccessAt).toBeNull();
      expect(s.lastLatencyMs).toBeNull();
    });

    it('cache hit incrementa solo cacheHits (non requests/success)', async () => {
      const store = createMemoryMetricsStore();
      const m = createDevMetrics({ store });
      await m.noteCacheHit();
      const s = await m.snapshot();
      expect(s.cacheHits).toBe(1);
      expect(s.requests).toBe(0);
      expect(s.success).toBe(0);
    });

    it('storage non disponibile: best effort, nessuna eccezione, forecast non impattato', async () => {
      const failingStore = {
        kind: 'failing',
        configured: true,
        async apply() { throw new Error('storage down'); },
        async readAll() { throw new Error('storage down'); },
        async reset() { throw new Error('storage down'); },
      };
      const m = createDevMetrics({ store: failingStore });
      // Non deve mai sollevare eccezioni (percorso JEV/forecast protetto).
      await expect(m.noteCalibrationRequest()).resolves.toBeUndefined();
      await expect(m.noteCalibrationSuccess({ latencyMs: 100 })).resolves.toBeUndefined();
      await expect(m.noteFailure({ reason: 'x' })).resolves.toBeUndefined();
      const s = await m.snapshot();
      expect(s.storage.available).toBe(false);
      expect(s.storage.error).toBe('storage down');
      expect(await m.reset()).toBe(false);
    });

    it('storage down: nessuno storage_error diventa http_error, nessun falso success/fallback', async () => {
      const failingStore = {
        kind: 'redis-rest',
        configured: true,
        async apply() { throw new Error('storage HTTP 500'); },
        async readAll() { throw new Error('storage HTTP 500'); },
        async reset() { throw new Error('storage HTTP 500'); },
      };
      const m = createDevMetrics({ store: failingStore });
      await m.noteCalibrationRequest();
      await m.noteCalibrationSuccess({ latencyMs: 526 });
      const s = await m.snapshot();
      // Lettura fallita -> zeri onesti, mai dati inventati.
      expect(s.requests).toBe(0);
      expect(s.success).toBe(0);
      expect(s.fallbacks).toBe(0);
      expect(s.failure).toBe(0);
      expect(s.lastSuccessAt).toBeNull();
      expect(s.lastFailureReason).toBeNull();
      expect(s.storage.configured).toBe(true);
      expect(s.storage.available).toBe(false);
      expect(s.storage.error).toContain('storage');
      expect(s.storage.error).not.toMatch(/http_error|auth_error|timeout/);
    });

    it('storage non configurato (memory): configured=false e disponibile', async () => {
      const m = createDevMetrics({ store: createMemoryMetricsStore() });
      await m.noteCalibrationRequest();
      await m.noteCalibrationSuccess({ latencyMs: 100 });
      const s = await m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(1);
      expect(s.storage.configured).toBe(false);
      expect(s.storage.available).toBe(true);
    });
  });
});
