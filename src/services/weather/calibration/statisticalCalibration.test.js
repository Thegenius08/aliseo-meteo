import { describe, it, expect } from 'vitest';
import { createBiasModel, calibrateSummary } from './statisticalCalibration.js';

describe('createBiasModel', () => {
  it('stima un bias locale e corregge i valori', () => {
    const model = createBiasModel({ alpha: 0.5 });
    model.update('temperature', 22.3, 21.0); // osservato piu' caldo di 1.3
    expect(model.bias('temperature')).toBeCloseTo(1.3, 5);
    expect(model.correct('temperature', 21)).toBeCloseTo(22.3, 5);
  });

  it('la media mobile converge su bias costante', () => {
    const model = createBiasModel({ alpha: 0.5 });
    for (let i = 0; i < 10; i++) model.update('precipitation', 2, 1);
    expect(model.bias('precipitation')).toBeCloseTo(1, 2);
    expect(model.samples('precipitation')).toBe(10);
  });

  it('limita il bias massimo (evita correzioni assurde)', () => {
    const model = createBiasModel({ maxBias: 5 });
    model.update('temperature', 100, 0);
    expect(model.bias('temperature')).toBe(5);
  });

  it('ignora aggiornamenti non validi', () => {
    const model = createBiasModel();
    expect(model.update('temperature', NaN, 0)).toBe(false);
    expect(model.bias('temperature')).toBe(0);
  });

  it('apply corregge una serie', () => {
    const model = createBiasModel();
    model.update('windSpeed', 12, 10);
    expect(model.apply([10, null, 10], 'windSpeed')).toEqual([12, null, 12]);
  });
});

describe('calibrateSummary', () => {
  it('applica bias e scala di spread', () => {
    const stats = { mean: 10, median: 10, p10: 8, p25: 9, p50: 10, p75: 11, p90: 12, min: 8, max: 12, spread: 2, iqr: 2 };
    const cal = calibrateSummary(stats, { bias: 1, spreadScale: 1.5 });
    expect(cal.mean).toBe(11);
    expect(cal.spread).toBe(3);
    expect(cal.biasApplied).toBe(1);
  });
});
