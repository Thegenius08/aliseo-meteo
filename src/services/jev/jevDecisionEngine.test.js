import { describe, it, expect, vi } from 'vitest';
import { analyzeForecastDecision, JevError } from './jevDecisionEngine.js';
import { createJevCache } from './jevCache.js';
import { createJevCircuitBreaker } from './jevCircuitBreaker.js';
import {
  JEV_SOURCES,
  MODEL_AGREEMENT_VALUES,
  SEVERE_WEATHER_RISK_VALUES,
  NOTIFICATION_PRIORITY_VALUES,
} from '../../types/jev.js';

const silentLogger = () => {};

function makeWeatherData(overrides = {}) {
  const hourly = Array.from({ length: 24 }, (_, i) => ({
    time: `2026-01-01T${String(i).padStart(2, '0')}:00`,
    temperature: 20 + i * 0.1,
    precipitation: i === 2 ? 3 : 0,
    precipitationProbability: i === 2 ? 90 : 10,
    windSpeed: 10 + i * 0.2,
    weatherCode: i === 2 ? 95 : 0,
  }));
  return {
    current: {
      temperature: 20,
      windSpeed: 12,
      windGusts: 30,
      precipitationProbability: 40,
      cape: 300,
      confidence: { score: 84 },
      outliers: [{ modelKey: 'x', modelName: 'X', diff: '+3.0' }],
      models: { icon_eu: { temperature: 20 }, ecmwf_ifs025: { temperature: 21 }, gfs_seamless: { temperature: 22 } },
    },
    hourly,
    daily: [],
    ...overrides,
  };
}

function validRaw(overrides = {}) {
  return {
    model: 'jev-1.13.0',
    answers: {
      forecast_confidence: {
        type: 'score', score: 3.2, legend: {}, probabilities: { 0: 0, 1: 0, 2: 0.1, 3: 0.7, 4: 0.2 }, confidence: 0.8,
      },
      model_agreement: {
        type: 'choice', choice: 'high', probabilities: { very_low: 0, low: 0.1, medium: 0.1, high: 0.7, very_high: 0.1 },
      },
      severe_weather_risk: {
        type: 'choice', choice: 'low', probabilities: { none: 0.2, low: 0.7, moderate: 0.1, high: 0, extreme: 0 },
      },
      anomaly: { type: 'noul', noul: 0.2 },
      notify_user: { type: 'noul', noul: 0.1 },
      notification_priority: {
        type: 'choice', choice: 'none', probabilities: { none: 0.9, low: 0.1, medium: 0, high: 0, critical: 0 },
      },
    },
    usage: { input_tokens: 296, output_tokens: 20 },
    ...overrides,
  };
}

// Ogni test ha cache e breaker propri: nessuna contaminazione tra i casi.
function deps(extra = {}) {
  return {
    cache: createJevCache(),
    breaker: createJevCircuitBreaker({ failureThreshold: 99 }),
    logger: silentLogger,
    ...extra,
  };
}

describe('analyzeForecastDecision — Jev success', () => {
  it('usa Jev come motore primario e mappa tutte le decisioni', async () => {
    const transport = vi.fn(async () => validRaw());
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(transport).toHaveBeenCalledTimes(1);
    expect(result.source).toBe(JEV_SOURCES.JEV);
    expect(result.forecast_confidence).toBe(0.8);
    expect(result.model_agreement).toBe('high');
    expect(result.severe_weather_risk).toBe('low');
    expect(result.notify_user).toBe(false);
    expect(result.notification_priority).toBe('none');
    expect(result.model).toBe('jev-1.13.0');
  });

  it('invia un payload compatto (una sola chiamata, niente forecast orario)', async () => {
    const transport = vi.fn(async (payload) => {
      expect(payload.hourly).toBeUndefined();
      expect(payload.forecast_horizon_hours).toBe(24);
      expect(payload.models).toBeGreaterThanOrEqual(2);
      return validRaw();
    });
    await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(transport).toHaveBeenCalledTimes(1);
  });
});

describe('analyzeForecastDecision — fallback su errore tecnico', () => {
  it('timeout -> fallback statistico', async () => {
    const hanging = (payload, meta, { signal } = {}) =>
      new Promise((_, reject) => {
        signal?.addEventListener('abort', () => reject(new JevError('timeout', 'aborted')));
      });
    const result = await analyzeForecastDecision(
      makeWeatherData(),
      deps({ transport: hanging, timeoutMs: 20 })
    );
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
  });

  it('errore HTTP -> fallback statistico', async () => {
    const transport = vi.fn(async () => { throw new JevError('http_error', 'HTTP 500'); });
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('http_error');
  });

  it('JSON invalido -> fallback statistico', async () => {
    const transport = vi.fn(async () => '{ non-json');
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('invalid_json');
  });

  it('schema invalido -> fallback statistico', async () => {
    const transport = vi.fn(async () => ({ answers: {} }));
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('invalid_schema');
  });

  it('API key mancante lato server -> fallback statistico', async () => {
    const transport = vi.fn(async () => { throw new JevError('missing_api_key', 'no key'); });
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('missing_api_key');
  });

  it('il fallback produce sempre decisioni nel range/enum attesi', async () => {
    const transport = vi.fn(async () => { throw new JevError('server_error', 'boom'); });
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.forecast_confidence).toBeGreaterThanOrEqual(0);
    expect(result.forecast_confidence).toBeLessThanOrEqual(1);
    expect(MODEL_AGREEMENT_VALUES).toContain(result.model_agreement);
    expect(SEVERE_WEATHER_RISK_VALUES).toContain(result.severe_weather_risk);
    expect(NOTIFICATION_PRIORITY_VALUES).toContain(result.notification_priority);
    expect(typeof result.notify_user).toBe('boolean');
  });
});

describe('analyzeForecastDecision — cache', () => {
  it('cache miss esegue Jev, cache hit riusa il risultato', async () => {
    const cache = createJevCache();
    const breaker = createJevCircuitBreaker({ failureThreshold: 99 });
    const transport = vi.fn(async () => validRaw());

    const first = await analyzeForecastDecision(makeWeatherData(), { transport, cache, breaker, logger: silentLogger });
    expect(first.source).toBe(JEV_SOURCES.JEV);
    expect(transport).toHaveBeenCalledTimes(1);

    const second = await analyzeForecastDecision(makeWeatherData(), { transport, cache, breaker, logger: silentLogger });
    expect(second.source).toBe(JEV_SOURCES.JEV);
    expect(transport).toHaveBeenCalledTimes(1); // nessuna seconda chiamata
  });
});

describe('analyzeForecastDecision — circuit breaker', () => {
  it('circuit breaker aperto -> statistiche senza chiamare Jev', async () => {
    const cache = createJevCache();
    const breaker = createJevCircuitBreaker({ failureThreshold: 1 });
    const failing = vi.fn(async () => { throw new JevError('http_error', 'x'); });

    await analyzeForecastDecision(makeWeatherData(), { transport: failing, cache, breaker, logger: silentLogger });
    expect(breaker.state).toBe('open');

    const spy = vi.fn(async () => validRaw());
    const result = await analyzeForecastDecision(makeWeatherData(), { transport: spy, cache, breaker, logger: silentLogger });
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('circuit_open');
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('analyzeForecastDecision — feature flag e dati', () => {
  it('Jev disabilitato -> statistiche dirette, nessuna chiamata', async () => {
    const transport = vi.fn(async () => validRaw());
    const result = await analyzeForecastDecision(makeWeatherData(), deps({ transport, enabled: false }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('disabled');
    expect(transport).not.toHaveBeenCalled();
  });

  it('fallback disabilitato + Jev disabilitato -> nessuna decisione', async () => {
    const transport = vi.fn(async () => validRaw());
    const result = await analyzeForecastDecision(
      makeWeatherData(), deps({ transport, enabled: false, fallbackEnabled: false })
    );
    expect(result).toBeNull();
    expect(transport).not.toHaveBeenCalled();
  });

  it('fallback disabilitato + errore Jev -> nessuna decisione statistica', async () => {
    const transport = vi.fn(async () => { throw new Error('offline'); });
    const result = await analyzeForecastDecision(
      makeWeatherData(), deps({ transport, fallbackEnabled: false })
    );
    expect(result).toBeNull();
  });

  it('dati meteo incompleti -> statistiche, nessuna chiamata a Jev', async () => {
    const transport = vi.fn(async () => validRaw());
    const incomplete = { current: { models: {} }, hourly: [], daily: [] };
    const result = await analyzeForecastDecision(incomplete, deps({ transport }));
    expect(result.source).toBe(JEV_SOURCES.STATISTICS);
    expect(result.reason).toBe('incomplete_data');
    expect(transport).not.toHaveBeenCalled();
  });
});
