import { describe, it, expect } from 'vitest';
import { createDevMetrics } from './devMetrics.js';

describe('createDevMetrics', () => {
  it('conta richieste, successi, fallimenti e latenza media', () => {
    let now = 0;
    const m = createDevMetrics({ now: () => now });

    m.noteRequest();
    m.noteCacheMiss();
    now = 100;
    m.noteSuccess({ latencyMs: 180, usage: { input_tokens: 1000, output_tokens: 20 } });

    m.noteRequest();
    m.noteFailure({ reason: 'timeout', latencyMs: 4000 });

    const s = m.snapshot();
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

  it('cache hit imposta la source a jev', () => {
    const m = createDevMetrics();
    m.noteCacheHit();
    expect(m.snapshot().lastSource).toBe('jev');
    expect(m.snapshot().cache.hits).toBe(1);
  });

  it('stima il costo dai token di input', () => {
    const m = createDevMetrics({ pricePerMTok: 0.042 });
    m.noteSuccess({ latencyMs: 120, usage: { input_tokens: 1_000_000 } });
    expect(m.snapshot().estimatedCostUsd).toBeCloseTo(0.042, 10);
  });

  it('il registro eventi e limitato a 100', () => {
    const m = createDevMetrics({ maxEvents: 100 });
    for (let i = 0; i < 150; i++) m.log('evento ' + i);
    const events = m.getEvents();
    expect(events).toHaveLength(100);
    expect(events[99]).toContain('evento 149');
    expect(events[0]).toContain('evento 50');
  });

  it('non espone mai dati sensibili', () => {
    const m = createDevMetrics();
    m.noteFallback({ reason: 'missing_api_key' });
    const s = JSON.stringify(m.snapshot());
    // Nessuna chiave, token, hash o header Authorization.
    expect(s).not.toMatch(/sk-[A-Za-z0-9]{8,}/);
    expect(s).not.toMatch(/\$2[aby]\$/);
    expect(s).not.toMatch(/scrypt\$/);
    expect(s).not.toMatch(/bearer\s/i);
    expect(s).not.toMatch(/authorization/i);
    expect(s).not.toMatch(/password/i);
  });

  it('token/costo sono N/D finche\' una risposta non fornisce davvero l\'usage', () => {
    const m = createDevMetrics();
    const s = m.snapshot();
    expect(s.inputTokensTotal).toBeNull();
    expect(s.outputTokensTotal).toBeNull();
    expect(s.estimatedCostUsd).toBeNull();
    expect(s.usageSeen).toBe(false);
  });

  describe('micro-calibrazione Jev -> telemetria generale (Advanced Ensemble)', () => {
    it('successo: requests+1, success+1, latenza/lastSuccess/token/costo valorizzati', () => {
      let now = 1000;
      const m = createDevMetrics({ pricePerMTok: 0.042, now: () => now });
      m.noteCalibrationRequest();
      now = 1646;
      m.noteCalibrationSuccess({ latencyMs: 646, usage: { input_tokens: 764, output_tokens: 74 } });

      const s = m.snapshot();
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
    });

    it('fallimento: requests+1, failure+1, success invariato, lastFailure valorizzato', () => {
      const m = createDevMetrics();
      m.noteCalibrationRequest();
      m.noteCalibrationFailure({ reason: 'http_error', latencyMs: 300 });
      const s = m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(0);
      expect(s.failure).toBe(1);
      expect(s.timeouts).toBe(0);
      expect(s.lastFailureReason).toBe('http_error');
      expect(s.lastFailureAt).not.toBeNull();
      expect(s.avgLatencyMs).toBe(300);
      expect(s.calibrationFailure).toBe(1);
    });

    it('timeout: requests+1, timeout+1 e failure coerente', () => {
      const m = createDevMetrics();
      m.noteCalibrationRequest();
      m.noteCalibrationFailure({ reason: 'timeout', latencyMs: 1500 });
      const s = m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.failure).toBe(1);
      expect(s.timeouts).toBe(1);
      expect(s.lastFailureReason).toBe('timeout');
    });

    it('una singola chiamata Jev produce UNA sola registrazione generale', () => {
      const m = createDevMetrics();
      m.noteCalibrationRequest();
      m.noteCalibrationSuccess({ latencyMs: 100 });
      const s = m.snapshot();
      expect(s.requests).toBe(1);
      expect(s.success).toBe(1);
      expect(s.calibrationRequests).toBe(1);
      expect(s.calibrationSuccess).toBe(1);
    });
  });
});
