import { describe, it, expect } from 'vitest';
import { computeConfidence, agreementFromSpread } from './confidenceEngine.js';

describe('computeConfidence', () => {
  it('restituisce un valore 0..100', () => {
    const { score } = computeConfidence({ modelAgreement: 0.9, sourceReliability: 0.9, ensembleSpread: 0.9, horizonHours: 12 });
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('piu\' accordo -> piu\' confidenza', () => {
    const high = computeConfidence({ modelAgreement: 0.95, ensembleSpread: 0.95, sourceReliability: 0.9, horizonHours: 12 }).score;
    const low = computeConfidence({ modelAgreement: 0.2, ensembleSpread: 0.2, sourceReliability: 0.9, horizonHours: 12 }).score;
    expect(high).toBeGreaterThan(low);
  });

  it('la confidenza cala con l\'orizzonte', () => {
    const near = computeConfidence({ modelAgreement: 0.8, ensembleSpread: 0.8, sourceReliability: 0.8, horizonHours: 6 }).score;
    const far = computeConfidence({ modelAgreement: 0.8, ensembleSpread: 0.8, sourceReliability: 0.8, horizonHours: 300 }).score;
    expect(far).toBeLessThan(near);
  });

  it('ignora i fattori mancanti e rinormalizza', () => {
    const { score, factors } = computeConfidence({ modelAgreement: 0.8, horizonHours: 12 });
    expect(score).toBeGreaterThan(0);
    expect(factors.jevCalibration).toBeNull();
  });

  it('non e\' mai presentata come probabilita\' di correttezza (range sicuro)', () => {
    expect(computeConfidence({}).score).toBeLessThanOrEqual(100);
  });
});

describe('agreementFromSpread', () => {
  it('scala correttamente', () => {
    expect(agreementFromSpread(0, 3)).toBe(1);
    expect(agreementFromSpread(3, 3)).toBeLessThan(0.4);
    expect(agreementFromSpread(null, 3)).toBeNull();
  });
});
