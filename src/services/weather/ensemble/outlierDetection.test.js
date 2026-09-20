import { describe, it, expect } from 'vitest';
import { detectOutliers, outlierWeightAdjustments } from './outlierDetection.js';

function pointsWith(values) {
  return values.map((value, i) => ({ sourceId: `s${i}`, value, weight: 1 }));
}

describe('detectOutliers', () => {
  it('segnala un outlier ISOLATO e ne riduce il peso', () => {
    const detection = detectOutliers(pointsWith([20, 20.1, 19.9, 20.2, 28]));
    expect(detection.outliers).toHaveLength(1);
    expect(detection.outliers[0].sourceId).toBe('s4');
    const adj = outlierWeightAdjustments(detection);
    expect(adj.s4).toBeLessThan(1);
  });

  it('NON tratta come outlier un gruppo concorde di fonti (regime reale)', () => {
    const detection = detectOutliers(pointsWith([20, 20.1, 19.9, 20.2, 30, 30.1, 30.2]));
    expect(detection.outliers).toHaveLength(0);
    expect(detection.regimes.length).toBeGreaterThanOrEqual(3);
    const adj = outlierWeightAdjustments(detection);
    expect(adj.s4).toBeGreaterThan(1);
  });

  it('con pochi punti non segnala nulla', () => {
    expect(detectOutliers(pointsWith([1, 2, 3])).outliers).toHaveLength(0);
  });
});
