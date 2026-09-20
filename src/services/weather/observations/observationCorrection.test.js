import { describe, it, expect } from 'vitest';
import { estimateObservationBias, correctSeries } from './observationCorrection.js';
import { createBiasModel } from '../calibration/statisticalCalibration.js';

describe('estimateObservationBias', () => {
  it('stima il bias quando l\'osservazione differisce dal consenso', () => {
    const observations = { temperature: 22.3, windSpeed: 18 };
    const ensembleAt0 = {
      temperature: { mean: 21.0, median: 21.0 },
      windSpeed: { mean: 12, median: 12 },
    };
    const { biasModel, applied } = estimateObservationBias(observations, ensembleAt0);
    expect(biasModel.bias('temperature')).toBeCloseTo(1.3, 5);
    expect(biasModel.bias('windSpeed')).toBeCloseTo(6, 5);
    expect(applied.temperature).toBeTruthy();
  });

  it('non applica nulla senza osservazioni', () => {
    const { biasModel, applied } = estimateObservationBias({}, { temperature: { mean: 21 } });
    expect(Object.keys(applied)).toHaveLength(0);
    expect(biasModel.bias('temperature')).toBe(0);
  });

  it('correctSeries usa il bias del modello', () => {
    const model = createBiasModel();
    model.update('precipitation', 3, 1);
    expect(correctSeries([1, 2], model, 'precipitation')).toEqual([3, 4]);
    expect(correctSeries([1, 2], null, 'precipitation')).toEqual([1, 2]);
  });
});
