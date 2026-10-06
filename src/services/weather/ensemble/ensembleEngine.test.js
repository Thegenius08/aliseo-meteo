import { describe, it, expect } from 'vitest';
import { weightedStats, pointsFromSources, ensembleAt, agreementFromStats, robustPrecipitationValue } from './ensembleEngine.js';

describe('weightedStats', () => {
  it('calcola media ponderata, mediana e percentili ordinati', () => {
    const stats = weightedStats([
      { value: 10, weight: 1 },
      { value: 20, weight: 2 },
      { value: 30, weight: 1 },
    ]);
    expect(stats.mean).toBeCloseTo(20, 5);
    expect(stats.p10).toBeLessThanOrEqual(stats.p50);
    expect(stats.p50).toBeLessThanOrEqual(stats.p90);
    expect(stats.count).toBe(3);
  });

  it('rispetta i pesi (una fonte a peso alto domina)', () => {
    const stats = weightedStats([
      { value: 0, weight: 9 },
      { value: 100, weight: 1 },
    ]);
    expect(stats.mean).toBeCloseTo(10, 5);
  });

  it('spread 0 con valori identici', () => {
    const stats = weightedStats([{ value: 5, weight: 1 }, { value: 5, weight: 1 }]);
    expect(stats.spread).toBe(0);
  });

  it('nessun punto valido -> null', () => {
    expect(weightedStats([])).toBeNull();
    expect(weightedStats([{ value: null, weight: 1 }])).toBeNull();
  });
});

describe('pointsFromSources', () => {
  it('estrae solo i valori finiti con peso > 0', () => {
    const sources = {
      a: { values: { temperature: [10, 11] } },
      b: { values: { temperature: [null, 12] } },
      c: { values: { temperature: [13, 13] } },
    };
    const points = pointsFromSources(sources, 'temperature', 0, { a: 1, b: 1, c: 0 });
    expect(points).toHaveLength(1);
    expect(points[0].sourceId).toBe('a');
    expect(ensembleAt(sources, 'temperature', 1, { a: 1, b: 1, c: 1 }).count).toBe(3);
  });

  it('una fonte esclusa dal set di pesi NON rientra col defaultWeight', () => {
    // `b` e' esclusa (assente dai pesi): non deve partecipare anche se ha un
    // defaultWeight alto. Solo `a` entra.
    const sources = {
      a: { values: { temperature: [10] }, defaultWeight: 0.5 },
      b: { values: { temperature: [40] }, defaultWeight: 0.95 },
    };
    const points = pointsFromSources(sources, 'temperature', 0, { a: 1 });
    expect(points.map((p) => p.sourceId)).toEqual(['a']);
  });
});

describe('agreementFromStats', () => {
  it('accordo alto con spread piccolo, basso con spread grande', () => {
    expect(agreementFromStats({ spread: 0.1 }, 3)).toBeGreaterThan(0.9);
    expect(agreementFromStats({ spread: 9 }, 3)).toBeLessThan(0.1);
    expect(agreementFromStats(null, 3)).toBeNull();
  });
});

describe('robustPrecipitationValue (accumulo robusto)', () => {
  const statsOf = (values) => weightedStats(values.map((v) => ({ value: v, weight: 1 })));

  it('pioggia nulla -> 0', () => {
    expect(robustPrecipitationValue(statsOf([0, 0, 0]))).toBe(0);
  });

  it('consenso concorde -> coincide con la media', () => {
    const r = robustPrecipitationValue(statsOf([2, 2, 2]));
    expect(r).toBeCloseTo(2, 1);
  });

  it('singolo outlier: NON trascina il consenso (resta vicino alla mediana)', () => {
    const s = statsOf([1, 2, 20]);
    const robust = robustPrecipitationValue(s);
    expect(robust).toBeLessThan(4);
    expect(robust).toBeGreaterThanOrEqual(1);
    expect(robust).toBeLessThan(s.mean); // la media sarebbe ~7.67
  });

  it('due outlier su ensemble piccolo: ancora robusta', () => {
    const s = statsOf([1, 1.5, 2, 20, 21]);
    const robust = robustPrecipitationValue(s);
    expect(robust).toBeLessThan(6);
  });

  it('forte disaccordo -> sotto la media', () => {
    const s = statsOf([0, 0, 12]);
    expect(robustPrecipitationValue(s)).toBeLessThan(s.mean);
  });

  it('pioggia intensa CONCORDE non viene tagliata', () => {
    const s = statsOf([18, 20, 22, 19, 21, 20, 18, 22, 20, 19, 21, 20]);
    const robust = robustPrecipitationValue(s);
    expect(robust).toBeGreaterThan(18);
    expect(robust).toBeLessThanOrEqual(s.mean + 0.5);
  });
});
