import { describe, it, expect } from 'vitest';
import { mae, brier, contingency, reliabilityCurve, compareEngines } from './backtestMetrics.js';

describe('backtestMetrics', () => {
  it('mae e brier su coppie forecast/osservazione', () => {
    expect(mae([{ forecast: 10, observed: 12 }, { forecast: 20, observed: 18 }])).toBe(2);
    expect(mae([])).toBeNull();
    expect(brier([{ probability: 1, observed: 1 }, { probability: 0, observed: 0 }])).toBe(0);
  });

  it('contingency calcola False Rain / Hit / Miss', () => {
    const pairs = [
      { probability: 0.9, observed: 1 }, // hit
      { probability: 0.8, observed: 0 }, // false alarm
      { probability: 0.1, observed: 1 }, // miss
      { probability: 0.05, observed: 0 }, // correct negative
    ];
    const m = contingency(pairs, 0.5);
    expect(m.hits).toBe(1);
    expect(m.falseAlarms).toBe(1);
    expect(m.misses).toBe(1);
    expect(m.correctNegatives).toBe(1);
    expect(m.falseRainForecastRate).toBeCloseTo(0.5, 3);
    expect(m.hitRate).toBeCloseTo(0.5, 3);
  });

  it('reliabilityCurve produce bin calibrati', () => {
    const curve = reliabilityCurve([
      { probability: 0.05, observed: 0 },
      { probability: 0.95, observed: 1 },
    ]);
    expect(curve).toHaveLength(2);
    expect(curve[0].samples).toBe(1);
  });

  it('compareEngines dimostra il miglioramento (o lo nega) con i numeri', () => {
    const observed = [1, 1, 0, 0, 1, 0, 1, 0];
    const legacy = [0.9, 0.8, 0.7, 0.6, 0.85, 0.55, 0.8, 0.5]; // troppa pioggia
    const advanced = [0.85, 0.9, 0.05, 0.1, 0.8, 0.05, 0.75, 0.1]; // piu' calibrato
    const comparison = compareEngines({ observed, legacy, advanced });
    expect(comparison.samples).toBe(8);
    expect(comparison.advanced.falseRainForecastRate).toBeLessThanOrEqual(comparison.legacy.falseRainForecastRate);
    expect(comparison.delta.brier).toBeLessThanOrEqual(0);
  });

  it('senza dati non inventa nulla', () => {
    expect(compareEngines({ observed: [], legacy: [], advanced: [] })).toBeNull();
    expect(contingency([])).toBeNull();
  });
});
