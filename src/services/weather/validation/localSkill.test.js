import { describe, it, expect } from 'vitest';
import { createLocalSkillStore, makeRegimeSkillFn } from './localSkill.js';

describe('createLocalSkillStore', () => {
  it('usa il prior finche\' non ci sono abbastanza campioni (shrinkage)', () => {
    const store = createLocalSkillStore({ minSamples: 10 });
    store.record({ sourceId: 'ecmwf_ifs025', variable: 'temperature', region: 'lombardia', regime: 'CLEAR_STABLE', forecast: 20.1, observed: 20 });
    expect(store.score('ecmwf_ifs025', 'temperature', 'lombardia', 'CLEAR_STABLE')).toBe(0.7);
  });

  it('un modello preciso sale sopra il prior, uno scadente scende', () => {
    const store = createLocalSkillStore({ minSamples: 5 });
    for (let i = 0; i < 40; i++) {
      store.record({ sourceId: 'good', variable: 'temperature', region: 'lombardia', regime: 'CLEAR_STABLE', forecast: 20.1, observed: 20 });
      store.record({ sourceId: 'bad', variable: 'temperature', region: 'lombardia', regime: 'CLEAR_STABLE', forecast: 27, observed: 20 });
    }
    const good = store.score('good', 'temperature', 'lombardia', 'CLEAR_STABLE');
    const bad = store.score('bad', 'temperature', 'lombardia', 'CLEAR_STABLE');
    expect(good).toBeGreaterThan(0.7);
    expect(bad).toBeLessThan(0.7);
  });

  it('separa per regione/regime/orizzonte', () => {
    const store = createLocalSkillStore({ minSamples: 3 });
    for (let i = 0; i < 10; i++) {
      store.record({ sourceId: 'icon_d2', variable: 'precipitation', region: 'lombardia', regime: 'CONVECTIVE', horizonBucket: 'now', forecast: 0.2, observed: 0.1 });
    }
    const trained = store.score('icon_d2', 'precipitation', 'lombardia', 'CONVECTIVE', 'now');
    const untrained = store.score('icon_d2', 'precipitation', 'sicilia', 'CLEAR_STABLE', 'long');
    expect(trained).not.toBe(untrained);
    expect(untrained).toBe(0.7);
    expect(store.snapshot()['icon_d2|precipitation|lombardia|CONVECTIVE|now'].samples).toBe(10);
  });

  it('makeRegimeSkillFn si adatta alla firma del motore', () => {
    const store = createLocalSkillStore({ minSamples: 2 });
    for (let i = 0; i < 10; i++) store.record({ sourceId: 'x', variable: 'temperature', region: 'r', regime: 'FRONTAL', horizonBucket: 'short', forecast: 20, observed: 20 });
    const fn = makeRegimeSkillFn(store, { region: 'r', regime: 'FRONTAL', horizonBucket: 'short' });
    expect(fn('x', 'temperature', 0.5)).toBeGreaterThan(0.5);
  });
});
