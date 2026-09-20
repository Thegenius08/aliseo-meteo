import { describe, it, expect } from 'vitest';
import { detectWeatherEvents } from './eventDetection.js';

function hours(n, fill = {}) {
  return Array.from({ length: n }, (_, i) => ({
    time: `2026-01-01T${String(i % 24).padStart(2, '0')}:00`,
    temperature: 20,
    precipitation: 0,
    precipitationProbability: 10,
    weatherCode: 0,
    windGusts: 20,
    snowfall: 0,
    cape: 100,
    ...fill,
  }));
}

describe('detectWeatherEvents', () => {
  it('rileva un temporale', () => {
    const data = hours(12);
    data[4] = { ...data[4], weatherCode: 95, cape: 1500, precipitation: 3 };
    const events = detectWeatherEvents(data, { horizonHours: 12 });
    expect(events.some((e) => e.type === 'storm')).toBe(true);
  });

  it('rileva pioggia intensa su 6 ore', () => {
    const data = hours(12, { precipitation: 3, precipitationProbability: 80, weatherCode: 61 });
    const events = detectWeatherEvents(data, { horizonHours: 12 });
    const rain = events.find((e) => e.type === 'heavyRain');
    expect(rain).toBeTruthy();
    expect(rain.details.sum6h).toBeGreaterThanOrEqual(15);
  });

  it('rileva vento forte e gelo/caldo', () => {
    const wind = detectWeatherEvents(hours(6, { windGusts: 85 }), { horizonHours: 6 });
    expect(wind.some((e) => e.type === 'strongWind' && e.severity === 'estrema')).toBe(true);
    const cold = detectWeatherEvents(hours(6, { temperature: -6 }), { horizonHours: 6 });
    expect(cold.some((e) => e.type === 'frost')).toBe(true);
    const heat = detectWeatherEvents(hours(6, { temperature: 39 }), { horizonHours: 6 });
    expect(heat.some((e) => e.type === 'heat' && e.severity === 'estrema')).toBe(true);
  });

  it('il consenso tra fonti alza la priorita\' del temporale', () => {
    const data = hours(12);
    data[4] = { ...data[4], weatherCode: 95 };
    const rawSources = {
      a: { values: { weatherCode: hours(12).map((h, i) => (i === 4 ? 95 : 0)) } },
      b: { values: { weatherCode: hours(12).map((h, i) => (i === 4 ? 96 : 0)) } },
      c: { values: { weatherCode: hours(12).map((h, i) => (i === 4 ? 95 : 0)) } },
      d: { values: { weatherCode: hours(12).map(() => 0) } },
    };
    const events = detectWeatherEvents(data, { horizonHours: 12, rawSources });
    const storm = events.find((e) => e.type === 'storm' || e.type === 'hail');
    expect(storm.details.agreement.ratio).toBeGreaterThanOrEqual(0.5);
  });

  it('non produce eventi con tempo calmo', () => {
    expect(detectWeatherEvents(hours(24), { horizonHours: 24 })).toEqual([]);
  });
});
