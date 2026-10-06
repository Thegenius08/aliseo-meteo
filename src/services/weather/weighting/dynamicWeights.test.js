import { describe, it, expect } from 'vitest';
import { computeVariableWeights, resolutionWeight, independenceFactor } from './dynamicWeights.js';
import { REGIONS } from '../sources/weatherSources.js';
import { createModelSkillStore } from '../validation/modelSkill.js';

const sources = {
  ecmwf_ifs025: { hasAny: true, providerType: 'nwp', resolution: 25, reliability: 0.95, defaultWeight: 0.95, coverage: REGIONS.global, availability: { temperature: 1, precipitation: 1 } },
  icon_d2: { hasAny: true, providerType: 'nwp', resolution: 2, reliability: 0.9, defaultWeight: 0.9, coverage: REGIONS.central_europe, availability: { temperature: 1, precipitation: 1 } },
  cma_grapes_global: { hasAny: true, providerType: 'nwp', resolution: 15, reliability: 0.72, defaultWeight: 0.72, coverage: REGIONS.global, availability: { temperature: 1 } },
  metno_seamless: { hasAny: true, providerType: 'nwp', resolution: 2, reliability: 0.84, defaultWeight: 0.84, coverage: REGIONS.scandinavia, availability: { precipitation: 1 } },
  empty: { hasAny: true, providerType: 'nwp', resolution: 10, reliability: 0.8, defaultWeight: 0.8, coverage: REGIONS.global, availability: { temperature: 0 } },
};

const location = { latitude: 45.46, longitude: 9.19 }; // Milano

describe('computeVariableWeights', () => {
  it('normalizza i pesi a somma 1', () => {
    const { weights } = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 6 });
    const sum = Object.values(weights).reduce((s, w) => s + w, 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it('esclude le fonti senza dato utile per la variabile', () => {
    const { weights } = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 6 });
    expect(weights.empty).toBeUndefined();
    expect(weights.metno_seamless).toBeUndefined(); // non ha temperature
  });

  it('pesa diversamente per variabile (specializzazione)', () => {
    const temp = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 12 }).weights;
    const precip = computeVariableWeights({ sources, variable: 'precipitation', location, horizonHours: 12 }).weights;
    // icon_d2 e' specialista di pioggia: il suo peso relativo cresce
    expect(precip.icon_d2 / precip.ecmwf_ifs025).toBeGreaterThan(temp.icon_d2 / temp.ecmwf_ifs025);
  });

  it('dipende dalla posizione: la fonte scandinava pesa poco a Milano', () => {
    const { weights } = computeVariableWeights({ sources, variable: 'precipitation', location, horizonHours: 12 });
    expect(weights.metno_seamless).toBeLessThan(weights.icon_d2);
  });

  it('restituisce le motivazioni per la dashboard', () => {
    const result = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 6 });
    expect(result.top.length).toBeGreaterThan(0);
    expect(result.top[0].reason).toBeTruthy();
    expect(result.reasonById.ecmwf_ifs025).toContain('copertura');
  });

  it('lo skill store influenza i pesi', () => {
    const skillStore = createModelSkillStore();
    for (let i = 0; i < 50; i++) {
      skillStore.record({ sourceId: 'cma_grapes_global', variable: 'temperature', leadHours: 6, forecast: 30, observed: 20 });
    }
    const withoutSkill = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 6 }).weights;
    const withSkill = computeVariableWeights({ sources, variable: 'temperature', location, horizonHours: 6, skill: skillStore.score }).weights;
    expect(withSkill.cma_grapes_global).toBeLessThan(withoutSkill.cma_grapes_global);
  });
});

describe('resolutionWeight', () => {
  it('premia la risoluzione fine ma con rendimenti decrescenti', () => {
    expect(resolutionWeight({ resolution: 2 })).toBeGreaterThan(resolutionWeight({ resolution: 25 }));
    expect(resolutionWeight({ resolution: 25 })).toBeGreaterThan(1);
    expect(resolutionWeight({ resolution: 25 })).toBeLessThan(1.1);
  });
});

describe('independenceFactor (anti-doppio-conteggio)', () => {
  it('una fonte non derivata resta indipendente (1)', () => {
    expect(independenceFactor({ id: 'ecmwf' }, {})).toBe(1);
  });

  it('una fonte derivata da componenti presenti viene scontata (< 1)', () => {
    const sources = {
      icon_eu: { hasAny: true },
      ecmwf_ifs025: { hasAny: true },
      italia_meteo_arpae_icon_2i: { hasAny: true },
    };
    const derived = { derivedFrom: ['italia_meteo_arpae_icon_2i', 'icon_eu', 'ecmwf_ifs025'] };
    const f = independenceFactor(derived, sources);
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(1);
  });

  it('se le componenti NON sono presenti, la derivata aggiunge informazione (1)', () => {
    const derived = { derivedFrom: ['italia_meteo_arpae_icon_2i', 'icon_eu', 'ecmwf_ifs025'] };
    expect(independenceFactor(derived, {})).toBe(1);
  });
});
