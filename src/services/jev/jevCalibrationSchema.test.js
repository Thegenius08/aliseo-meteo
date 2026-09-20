import { describe, it, expect } from 'vitest';
import { parseJevCalibration, isValidJevCalibration, JevCalibrationError } from './jevCalibrationSchema.js';

function body(overrides = {}) {
  return {
    model: 'jev-1.13.0',
    answers: {
      temperatureCorrection: { type: 'score', score: 3 },
      precipitationCorrection: { type: 'score', score: 2 },
      windCorrection: { type: 'score', score: 2 },
      confidenceAdjustment: { type: 'score', score: 2 },
    },
    usage: { input_tokens: 180, output_tokens: 8 },
    ...overrides,
  };
}

describe('parseJevCalibration', () => {
  it('normalizza gli score in correzioni numeriche', () => {
    const out = parseJevCalibration(body());
    expect(out.temperatureCorrection).toBe(0);
    expect(out.precipitationCorrection).toBe(0);
    expect(out.windCorrection).toBe(0);
    expect(out.confidenceAdjustment).toBe(0);
    expect(out.jev_model).toBe('jev-1.13.0');
    expect(out.jev_usage.input_tokens).toBe(180);
  });

  it('converte score frazionari (probability-weighted) in valori frazionari', () => {
    const b = body();
    b.answers.temperatureCorrection.score = 2.86;
    const out = parseJevCalibration(b);
    expect(out.temperatureCorrection).toBeCloseTo(-0.07, 2);
  });

  it('accetta JSON stringa valido', () => {
    expect(parseJevCalibration(JSON.stringify(body())).windCorrection).toBe(0);
  });

  it('rifiuta JSON non valido, vuoto o schema errato', () => {
    expect(() => parseJevCalibration('{bad')).toThrow(JevCalibrationError);
    expect(() => parseJevCalibration('')).toThrow(/empty/i);
    const missing = body();
    delete missing.answers.windCorrection;
    expect(() => parseJevCalibration(missing)).toThrow(/windCorrection/);
    const wrongType = body();
    wrongType.answers.windCorrection = { type: 'noul', noul: 0.5 };
    expect(() => parseJevCalibration(wrongType)).toThrow(/score/);
  });

  it('limita gli score fuori scala', () => {
    const b = body();
    b.answers.temperatureCorrection.score = 99;
    expect(parseJevCalibration(b).temperatureCorrection).toBe(1.5);
  });

  it('isValidJevCalibration rispecchia il parsing', () => {
    expect(isValidJevCalibration(body())).toBe(true);
    expect(isValidJevCalibration({})).toBe(false);
  });
});
