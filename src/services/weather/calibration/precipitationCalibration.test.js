import { describe, it, expect } from 'vitest';
import { calibratePrecipitationStep, buildEvidenceExplanation } from './precipitationCalibration.js';

const clearState = { dryScore: 0.95, radarState: 'dry', nowcastState: 'dry', dryComponents: [{ name: 'cloud', dry: 0.97, weight: 0.25 }, { name: 'radar', dry: 1, weight: 0.2 }, { name: 'nowcast', dry: 1, weight: 0.2 }, { name: 'observation', dry: 1, weight: 0.2 }, { name: 'nwp', dry: 0.75, weight: 0.15 }] };
const wetState = { dryScore: 0.1, radarState: 'wet', nowcastState: 'wet', dryComponents: [{ name: 'radar', dry: 0, weight: 0.2 }, { name: 'observation', dry: 0, weight: 0.2 }] };

describe('calibratePrecipitationStep', () => {
  it('caso sereno: sopprime fortemente la probabilita (non media cieca)', () => {
    const out = calibratePrecipitationStep({
      probabilityStats: { median: 25, mean: 28, rawMean: 30 },
      amountStats: { median: 0.5 },
      currentState: clearState,
      regime: 'CLEAR_STABLE',
      horizonHours: 2,
      cape: 50,
    });
    expect(out.weightedProbability).toBe(25);
    expect(out.drySuppression).toBeGreaterThan(0.7);
    expect(out.calibratedProbability).toBeLessThan(10);
    expect(out.calibratedProbability).toBeLessThan(out.weightedProbability);
    expect(out.rawProbability).toBe(30);
    expect(out.reason).toMatch(/dry/i);
  });

  it('caso convettivo: prudenza, soppressione ridotta', () => {
    const clear = calibratePrecipitationStep({ probabilityStats: { median: 25 }, currentState: clearState, regime: 'CLEAR_STABLE', horizonHours: 2, cape: 50 });
    const conv = calibratePrecipitationStep({ probabilityStats: { median: 25 }, currentState: clearState, regime: 'CONVECTIVE', horizonHours: 2, cape: 1800 });
    expect(conv.calibratedProbability).toBeGreaterThan(clear.calibratedProbability);
  });

  it('a orizzonte lungo la soppressione e attenuata', () => {
    const near = calibratePrecipitationStep({ probabilityStats: { median: 25 }, currentState: clearState, regime: 'CLEAR_STABLE', horizonHours: 1 });
    const far = calibratePrecipitationStep({ probabilityStats: { median: 25 }, currentState: clearState, regime: 'CLEAR_STABLE', horizonHours: 72 });
    expect(near.calibratedProbability).toBeLessThan(far.calibratedProbability);
  });

  it('con evidenze bagnate non sopprime', () => {
    const out = calibratePrecipitationStep({ probabilityStats: { median: 70 }, currentState: wetState, regime: 'PRECIPITATING', horizonHours: 2 });
    expect(out.drySuppression).toBeLessThan(0.1);
    expect(out.calibratedProbability).toBeGreaterThan(60);
  });

  it('senza statistiche ritorna null (nessun valore inventato)', () => {
    const out = calibratePrecipitationStep({ probabilityStats: null });
    expect(out.calibratedProbability).toBeNull();
    expect(out.weightedProbability).toBeNull();
  });
});

describe('buildEvidenceExplanation', () => {
  it('cita SOLO le evidenze realmente disponibili (mai radar/nowcast assenti)', () => {
    const reason = buildEvidenceExplanation(
      [{ name: 'cloud', dry: 1 }, { name: 'observation', dry: 1 }, { name: 'nwp', dry: 0.8 }],
      { drySuppression: 0.5 }
    );
    expect(reason).toMatch(/dry evidence/i);
    expect(reason).toContain('observations');
    expect(reason).toContain('model agreement');
    expect(reason).not.toMatch(/radar/);
    expect(reason).not.toMatch(/nowcast/);
  });

  it('include radar/nowcast solo se presenti tra le componenti', () => {
    const reason = buildEvidenceExplanation(
      [{ name: 'observation', dry: 1 }, { name: 'radar', dry: 1 }, { name: 'nowcast', dry: 1 }],
      { drySuppression: 0.6 }
    );
    expect(reason).toContain('radar');
    expect(reason).toContain('nowcast');
  });
});
