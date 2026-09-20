import { describe, it, expect, vi } from 'vitest';
import { calibrateWithJev, shouldCalibrate, JevCalibrationTransportError } from './jevCalibrator.js';
import { createJevCache } from '../../jev/jevCache.js';
import { createJevCircuitBreaker } from '../../jev/jevCircuitBreaker.js';

function validRaw() {
  return {
    model: 'jev-1.13.0',
    answers: {
      temperatureCorrection: { type: 'score', score: 2 },
      precipitationCorrection: { type: 'score', score: 3 },
      windCorrection: { type: 'score', score: 1 },
      confidenceAdjustment: { type: 'score', score: 2 },
    },
    usage: { input_tokens: 200, output_tokens: 6 },
  };
}

const location = { latitude: 45.4642, longitude: 9.19 };
const ensemble = { temperature: { p10: 19, p50: 20, p90: 21, spread: 2 }, precipitationProbability: 0.5, precipitation: 1, wind: 12, windGusts: 25 };

function baseOptions(extra = {}) {
  return {
    transport: vi.fn(async () => validRaw()),
    cache: createJevCache(),
    breaker: createJevCircuitBreaker({ failureThreshold: 99 }),
    now: () => 1000,
    location,
    horizonHours: 6,
    ensemble,
    confidence: 0.3,
    divergence: 0.1,
    anomaly: false,
    lastCalibrationAt: null,
    ...extra,
  };
}

describe('shouldCalibrate', () => {
  it('chiama Jev solo quando serve', () => {
    expect(shouldCalibrate({ confidence: 0.3, now: 1000 }).needs).toBe(true);
    expect(shouldCalibrate({ confidence: 0.9, anomaly: true, now: 1000, lastCalibrationAt: 900, minIntervalMs: 10000 }).needs).toBe(true);
    expect(shouldCalibrate({ confidence: 0.9, now: 1000, lastCalibrationAt: 999, minIntervalMs: 10000 }).needs).toBe(false);
    expect(shouldCalibrate({ confidence: 0.9, now: 20000, lastCalibrationAt: 1000, minIntervalMs: 10000 }).needs).toBe(true);
  });
});

describe('calibrateWithJev', () => {
  it('JEV disabilitato -> nessuna chiamata', async () => {
    const transport = vi.fn();
    const result = await calibrateWithJev({}, baseOptions({ enabled: false, transport }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('disabled');
    expect(transport).not.toHaveBeenCalled();
  });

  it('non chiama Jev se non serve', async () => {
    const transport = vi.fn();
    const result = await calibrateWithJev({}, baseOptions({ transport, confidence: 0.95, lastCalibrationAt: 1000 }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('not_needed');
    expect(transport).not.toHaveBeenCalled();
  });

  it('successo: applica le correzioni', async () => {
    const transport = vi.fn(async () => validRaw());
    const result = await calibrateWithJev({}, baseOptions({ transport }));
    expect(result.applied).toBe(true);
    expect(result.source).toBe('jev');
    expect(result.corrections.windCorrection).toBeTypeOf('number');
    expect(result.usage.input_tokens).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('cache hit: non richiama Jev', async () => {
    const transport = vi.fn(async () => validRaw());
    const opts = baseOptions({ transport });
    await calibrateWithJev({}, opts);
    const second = await calibrateWithJev({}, opts);
    expect(second.applied).toBe(true);
    expect(second.cache).toBe('hit');
    expect(transport).toHaveBeenCalledTimes(1);
  });

  it('timeout -> fallback locale immediato', async () => {
    const hanging = (payload, meta, { signal } = {}) => new Promise((_, reject) => {
      signal?.addEventListener('abort', () => reject(new JevCalibrationTransportError('timeout', 'aborted')));
    });
    const result = await calibrateWithJev({}, baseOptions({ transport: hanging, timeoutMs: 20 }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('timeout');
  });

  it('JSON/schema invalido -> fallback locale', async () => {
    const transport = vi.fn(async () => ({ answers: {} }));
    const result = await calibrateWithJev({}, baseOptions({ transport }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('invalid_schema');
  });

  it('errore API -> fallback locale', async () => {
    const transport = vi.fn(async () => { throw new JevCalibrationTransportError('http_error', 'boom'); });
    const result = await calibrateWithJev({}, baseOptions({ transport }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('http_error');
  });

  it('circuit breaker aperto -> nessuna chiamata', async () => {
    const breaker = createJevCircuitBreaker({ failureThreshold: 1 });
    const failing = vi.fn(async () => { throw new JevCalibrationTransportError('http_error', 'x'); });
    await calibrateWithJev({}, baseOptions({ transport: failing, breaker }));
    const spy = vi.fn(async () => validRaw());
    const result = await calibrateWithJev({}, baseOptions({ transport: spy, breaker, cache: createJevCache() }));
    expect(result.applied).toBe(false);
    expect(result.reason).toBe('circuit_open');
    expect(spy).not.toHaveBeenCalled();
  });
});
