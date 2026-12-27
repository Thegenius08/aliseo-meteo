import { describe, it, expect } from 'vitest';
import { buildJevPayload, isJevPayloadUsable } from './jevPayload.js';

function makeWeatherData() {
  const hourly = Array.from({ length: 48 }, (_, i) => ({
    time: `2026-01-01T${String(i % 24).padStart(2, '0')}:00`,
    temperature: 20 + Math.sin(i) * 2,
    precipitation: i % 7 === 0 ? 2 : 0,
    precipitationProbability: i % 7 === 0 ? 80 : 10,
    windSpeed: 10 + i * 0.5,
    weatherCode: i === 3 ? 95 : i === 5 ? 71 : 0,
  }));
  return {
    current: {
      temperature: 20,
      windSpeed: 12,
      windGusts: 48,
      precipitationProbability: 40,
      cape: 900,
      confidence: { score: 84 },
      outliers: [{ modelKey: 'jma_seamless', modelName: 'JMA', diff: '+3.0' }],
      models: {
        icon_eu: { temperature: 20 },
        ecmwf_ifs025: { temperature: 21 },
        gfs_seamless: { temperature: 22 },
      },
    },
    hourly,
    daily: [],
  };
}

describe('buildJevPayload', () => {
  it('produce un payload compatto solo con i campi necessari', () => {
    const payload = buildJevPayload(makeWeatherData(), { horizonHours: 24, timezone: 'UTC', now: '2026-01-01T00:00:00Z' });
    expect(payload.forecast_horizon_hours).toBe(24);
    expect(payload.models).toBe(3);
    expect(payload.temp.avg).toBeTypeOf('number');
    expect(payload.temp.spread).toBeGreaterThanOrEqual(0);
    expect(payload.precipitation.probability_avg).toBeTypeOf('number');
    expect(payload.wind.gust_max).toBe(48);
    expect(payload.outlier_count).toBe(1);
    expect(payload.statistical_agreement).toBeCloseTo(0.84, 2);
    // NON deve contenere il forecast orario completo.
    expect(payload.hourly).toBeUndefined();
    expect(payload.raw).toBeUndefined();
  });

  it('rileva temporali e neve dai codici meteo', () => {
    const payload = buildJevPayload(makeWeatherData(), { horizonHours: 24, timezone: 'UTC', now: '2026-01-01T00:00:00Z' });
    expect(payload.thunderstorm_probability).toBeGreaterThan(0);
    expect(payload.snow_probability).toBeGreaterThan(0);
  });

  it('segnala official_warning quando c e un allerta grave', () => {
    const payload = buildJevPayload(makeWeatherData(), { timezone: 'UTC', now: '2026-01-01T00:00:00Z' });
    expect(payload.official_warning).toBe(true);
  });

  it('dati incompleti -> payload non utilizzabile', () => {
    const payload = buildJevPayload({ current: {}, hourly: [], daily: [] });
    expect(isJevPayloadUsable(payload)).toBe(false);
  });

  it('con almeno 2 modelli e temperatura -> utilizzabile', () => {
    expect(isJevPayloadUsable(buildJevPayload(makeWeatherData(), { timezone: 'UTC', now: '2026-01-01T00:00:00Z' }))).toBe(true);
  });

  it('orizzonte dalle 18:00 correnti, non da mezzanotte', () => {
    const hourly = Array.from({ length: 48 }, (_, i) => ({
      time: `2026-01-${String(1 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00`,
      temperature: i, // temperatura = indice, per riconoscere la finestra
      precipitation: 0,
      precipitationProbability: 0,
      windSpeed: 5,
      weatherCode: i === 3 ? 95 : 1, // temporale passato alle 03:00
    }));
    const data = {
      current: { temperature: 18, windSpeed: 5, confidence: { score: 80 }, outliers: [], models: { a: {}, b: {} } },
      hourly,
      daily: [],
    };
    const payload = buildJevPayload(data, { horizonHours: 6, timezone: 'UTC', now: '2026-01-01T18:00:00Z' });
    // Finestra 18..23: media 20.5; da mezzanotte sarebbe 2.5.
    expect(payload.temp.avg).toBe(20.5);
    expect(payload.thunderstorm_probability).toBe(0);
    expect(payload.official_warning).toBe(false);
  });

  it('non lancia mai su input nullo', () => {
    const payload = buildJevPayload(null);
    expect(payload.models).toBe(0);
    expect(isJevPayloadUsable(payload)).toBe(false);
  });
});
