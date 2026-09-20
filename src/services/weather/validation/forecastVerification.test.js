import { describe, it, expect } from 'vitest';
import { verifyForecast, verifySeries, seasonOf } from './forecastVerification.js';
import { createModelSkillStore } from './modelSkill.js';

describe('seasonOf', () => {
  it('mappa i mesi nelle stagioni', () => {
    expect(seasonOf('2026-01-15T00:00')).toBe('winter');
    expect(seasonOf('2026-04-15T00:00')).toBe('spring');
    expect(seasonOf('2026-07-15T00:00')).toBe('summer');
    expect(seasonOf('2026-10-15T00:00')).toBe('autumn');
    expect(seasonOf('')).toBeNull();
  });
});

describe('verifyForecast', () => {
  it('registra l\'errore out-of-sample nello skill store', () => {
    const store = createModelSkillStore();
    const result = verifyForecast({
      store, sourceId: 'ecmwf_ifs025', variable: 'temperature', leadHours: 6,
      forecast: 21.3, observed: 20, time: '2026-07-01T12:00', condition: 'clear',
    });
    expect(result.ok).toBe(true);
    expect(result.error).toBeCloseTo(1.3, 3);
    expect(result.absError).toBeCloseTo(1.3, 3);
    expect(result.season).toBe('summer');
  });

  it('ignora campioni non validi', () => {
    const store = createModelSkillStore();
    expect(verifyForecast({ store, sourceId: 'x', variable: 'temperature', forecast: NaN, observed: 1 }).ok).toBe(false);
  });

  it('verifica un\'intera serie calcolando il lead time', () => {
    const store = createModelSkillStore();
    const results = verifySeries({
      store,
      sourceId: 'icon_eu',
      variable: 'temperature',
      times: ['2026-01-01T01:00', '2026-01-01T02:00'],
      forecasts: [20.5, 21],
      observations: [20, 20.5],
      baseTime: '2026-01-01T00:00',
    });
    expect(results).toHaveLength(2);
    expect(results[0].ok).toBe(true);
    expect(store.snapshot().icon_eu.samples).toBe(2);
  });
});
