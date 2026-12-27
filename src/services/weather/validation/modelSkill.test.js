import { describe, it, expect } from 'vitest';
import { createModelSkillStore, windowForLead } from './modelSkill.js';

describe('windowForLead', () => {
  it('mappa l\'orizzonte sulle finestre richieste', () => {
    expect(windowForLead(2)).toBe(1);
    expect(windowForLead(48)).toBe(3);
    expect(windowForLead(120)).toBe(7);
    expect(windowForLead(400)).toBe(30);
    expect(windowForLead(1000)).toBe(90);
    expect(windowForLead(5000)).toBe(365);
  });
});

describe('createModelSkillStore', () => {
  it('senza dati reali usa il prior di affidabilita', () => {
    const store = createModelSkillStore();
    expect(store.score('mai_visto', 'temperature', 0.8)).toBe(0.8);
  });

  it('un modello accurato ottiene skill piu\' alto di uno scadente', () => {
    const store = createModelSkillStore();
    for (let i = 0; i < 40; i++) {
      store.record({ sourceId: 'good', variable: 'temperature', leadHours: 6, forecast: 20.2, observed: 20 });
      store.record({ sourceId: 'bad', variable: 'temperature', leadHours: 6, forecast: 28, observed: 20 });
    }
    expect(store.score('good', 'temperature', 0.5)).toBeGreaterThan(store.score('bad', 'temperature', 0.5));
    expect(store.score('good', 'temperature', 0.5)).toBeGreaterThan(0.9);
  });

  it('ignora campioni non validi', () => {
    const store = createModelSkillStore();
    expect(store.record({ sourceId: 'x', variable: 'temperature', forecast: NaN, observed: 1 })).toBe(false);
    expect(store.record({ sourceId: 'x', variable: 'temperature', forecast: 1, observed: null })).toBe(false);
  });

  it('snapshot riporta i campioni raccolti', () => {
    const store = createModelSkillStore();
    store.record({ sourceId: 'a', variable: 'temperature', leadHours: 6, forecast: 20, observed: 20 });
    expect(store.snapshot().a.samples).toBe(1);
  });

  it('MAE e RMSE sono metriche distinte e corrette', () => {
    const store = createModelSkillStore();
    // Errori: 0 e 2 -> MAE = 1, RMSE = sqrt(2) ~= 1.414 (non uguali!)
    store.record({ sourceId: 'm', variable: 'temperature', leadHours: 6, forecast: 20, observed: 20 });
    store.record({ sourceId: 'm', variable: 'temperature', leadHours: 6, forecast: 22, observed: 20 });
    const snap = store.snapshot().m;
    expect(snap.mae24h).toBeCloseTo(1, 10);
    expect(snap.rmse24h).toBeCloseTo(Math.SQRT2, 10);
    expect(snap.mae1h).toBeUndefined();
    expect(snap.variables.temperature.mae).toBeCloseTo(1, 10);
    expect(snap.variables.temperature.rmse).toBeCloseTo(Math.SQRT2, 10);
  });

  it('anti-overfitting: con pochissimi campioni lo score resta vicino al prior', () => {
    const store = createModelSkillStore({ minSamples: 10 });
    // Un singolo campione impreciso NON deve far crollare lo score.
    store.record({ sourceId: 'k', variable: 'temperature', leadHours: 6, forecast: 26, observed: 20 });
    const s1 = store.score('k', 'temperature', 0.7);
    expect(s1).toBeGreaterThan(0.6); // ritirato verso il prior 0.7
    // Con molti campioni coerenti e precisi lo score si allontana dal prior (sale).
    for (let i = 0; i < 40; i++) {
      store.record({ sourceId: 'k', variable: 'temperature', leadHours: 6, forecast: 20.2, observed: 20 });
    }
    const s2 = store.score('k', 'temperature', 0.7);
    expect(s2).toBeGreaterThan(s1);
  });
});
