// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { buildRaw } from './weather/testUtils.js';
import { modelIds, extendedModelIds } from './weather/sources/weatherSources.js';

const coreRaw = buildRaw(modelIds(), { hours: 24 });
const extRaw = buildRaw(extendedModelIds(), { hours: 24 });
const minutelyRaw = {
  minutely_15: {
    time: Array.from({ length: 24 }, (_, i) => `2026-01-01T${String(i % 24).padStart(2, '0')}:00`),
    precipitation: Array.from({ length: 24 }, (_, i) => (i === 3 ? 1.2 : 0)),
    weather_code: Array.from({ length: 24 }, () => 1),
    temperature_2m: Array.from({ length: 24 }, () => 21),
  },
};

function jsonResponse(obj) {
  const body = JSON.stringify(obj);
  return { ok: true, status: 200, text: async () => body, json: async () => obj };
}

beforeEach(() => {
  localStorage.clear();
  global.fetch = vi.fn(async (url) => {
    const u = String(url);
    if (u.includes('air-quality')) return jsonResponse({ current: { european_aqi: 30 } });
    if (u.includes('minutely_15')) return jsonResponse(minutelyRaw);
    if (u.includes('forecast_days=3')) return jsonResponse(extRaw); // fetch esteso
    return jsonResponse(coreRaw); // forecast core
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('forecastClient -> UI (percorso principale)', () => {
  it('la previsione mostrata alla UI proviene dall\'Advanced Ensemble', async () => {
    const { loadForecastData } = await import('./forecastClient.js');
    const loc = { latitude: 45.46, longitude: 9.19, timezone: 'Europe/Rome' };
    const { forecast } = await loadForecastData(loc);

    expect(forecast.engine).toBe('advanced');
    expect(forecast.advanced).toBeTruthy();
    // formato unificato atteso dai componenti esistenti
    expect(typeof forecast.current.temperature).toBe('number');
    expect(typeof forecast.current.apparentTemperature).toBe('number');
    expect(typeof forecast.current.windSpeed).toBe('number');
    expect(forecast.current.confidence.label).toBeDefined();
    expect(Array.isArray(forecast.hourly)).toBe(true);
    expect(forecast.hourly.length).toBe(24);
    expect(typeof forecast.hourly[3].precipitationProbability).toBe('number');
    expect(Array.isArray(forecast.daily)).toBe(true);
    expect(typeof forecast.daily[0].tempMax).toBe('number');
    // proprietà legacy che i componenti usano ancora
    expect(forecast.current.models).toBeTruthy();
    expect(forecast.raw).toBeTruthy();
    expect(forecast.minutely15).toBeTruthy();
  });
});

describe('resilient: AbortController reale su timeout e retry', () => {
  it('al timeout abortisce la richiesta in volo e il retry usa un signal fresco', async () => {
    const { resilient } = await import('./forecastClient.js');
    const signals = [];
    let attempt = 0;
    const factory = (signal) => {
      signals.push(signal);
      attempt += 1;
      if (attempt === 1) return new Promise(() => {}); // resta appesa: deve abortire
      return Promise.resolve('ok');
    };
    const result = await resilient(factory, { timeoutMs: 20, retries: 1 });
    expect(result).toBe('ok');
    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
    expect(signals[0]).not.toBe(signals[1]);
  });
});
