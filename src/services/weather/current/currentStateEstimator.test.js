import { describe, it, expect } from 'vitest';
import { estimateCurrentState } from './currentStateEstimator.js';

describe('estimateCurrentState', () => {
  it('riconosce un caso sereno e asciutto (dryScore alto)', () => {
    const state = estimateCurrentState({
      observations: { temperature: 20, cloudCover: 3, relativeHumidity: 40, precipitation: 0, windSpeed: 5, windGusts: 10, pressureMsl: 1020 },
      nowcastSource: { hasAny: true, values: { precipitation: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
      radarSignal: { available: true, signal: 'no_rain' },
      ensembleAt0: { temperature: { median: 20.2 }, precipitationProbability: { mean: 12 }, cloudCover: { median: 3 }, cape: { mean: 50 } },
    });
    expect(state.dryScore).toBeGreaterThan(0.85);
    expect(state.radarState).toBe('dry');
    expect(state.nowcastState).toBe('dry');
    expect(state.stormSignal).toBe(false);
    expect(state.rainNow).toBe(0);
  });

  it('non dichiara asciutto quando il radar vede pioggia', () => {
    const state = estimateCurrentState({
      observations: { temperature: 18, cloudCover: 95, precipitation: 1.2 },
      nowcastSource: { hasAny: true, values: { precipitation: [2.5, 1.5, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
      radarSignal: { available: true, signal: 'rain_now' },
      ensembleAt0: { precipitationProbability: { mean: 80 }, cloudCover: { median: 95 } },
    });
    expect(state.dryScore).toBeLessThan(0.4);
    expect(state.radarState).toBe('wet');
    expect(state.nowcastState).toBe('wet');
    expect(state.rainNow).toBeGreaterThan(1);
    expect(state.stormSignal).toBe(true);
  });

  it('somma la pioggia recente del nowcast (30m/1h/3h)', () => {
    const state = estimateCurrentState({
      nowcastSource: { hasAny: true, values: { precipitation: [0.2, 0.3, 0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, 0] } },
      radarSignal: { available: true, signal: 'rain_now' },
      observations: {},
      ensembleAt0: {},
    });
    expect(state.rainLast30m).toBeCloseTo(0.5, 2);
    expect(state.rainLast1h).toBeCloseTo(0.7, 2);
  });
});
