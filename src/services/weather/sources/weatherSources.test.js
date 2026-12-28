import { describe, it, expect } from 'vitest';
import {
  WEATHER_SOURCES,
  MODEL_SOURCES,
  getSource,
  enabledSources,
  modelIds,
  extendedModelIds,
  isCoreModel,
  coverageContains,
} from './weatherSources.js';

describe('weatherSources registry', () => {
  it('contiene esattamente 50 voci configurate e nessun duplicato', () => {
    expect(WEATHER_SOURCES.length).toBe(50);
    const ids = WEATHER_SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('le derivate sono Stime Italia trasparenti, non enti interrogati', () => {
    const derived = MODEL_SOURCES.filter((s) => s.providerType === 'derived');
    expect(derived).toHaveLength(2);
    for (const d of derived) {
      expect(d.name).toMatch(/^Stima Italia \d \(derivata\)$/);
      expect(d.provider).toBe('Stima Italia (derivata)');
    }
    // Le derivate non vengono mai chieste all'API come modelli.
    expect(modelIds({ extended: true })).not.toContain('treb_meteo');
    expect(modelIds({ extended: true })).not.toContain('aeronautica_militare');
  });

  it('ogni fonte ha i campi obbligatori del registry', () => {
    for (const s of WEATHER_SOURCES) {
      expect(s.id).toBeTruthy();
      expect(s.name).toBeTruthy();
      expect(s.region).toBeTruthy();
      expect(s.providerType).toBeTruthy();
      expect(s.modelType).toBeTruthy();
      expect(Array.isArray(s.variables)).toBe(true);
      expect(typeof s.reliability).toBe('number');
      expect(s.coverage).toBeTruthy();
      expect(typeof s.defaultWeight).toBe('number');
      expect(typeof s.enabled).toBe('boolean');
    }
  });

  it('i modelli NWP reali hanno un ID Open-Meteo e una risoluzione', () => {
    for (const m of MODEL_SOURCES.filter((s) => s.providerType === 'nwp')) {
      expect(m.openMeteoModel).toBeTruthy();
      expect(typeof m.resolution).toBe('number');
      expect(m.apiEndpoint).toContain('open-meteo.com');
    }
  });

  it('modelIds separa core ed estese', () => {
    const core = modelIds();
    const extended = modelIds({ extended: true });
    expect(core.length).toBeGreaterThanOrEqual(19);
    expect(extended.length).toBeGreaterThan(core.length);
    expect(extendedModelIds().length).toBe(extended.length - core.length);
    expect(isCoreModel('ecmwf_ifs025')).toBe(true);
    expect(isCoreModel('jma_msm')).toBe(false);
  });

  it('getSource e le fonti abilitate funzionano', () => {
    expect(getSource('ecmwf_ifs025').provider).toBe('ECMWF');
    expect(getSource('inesistente')).toBeNull();
    expect(enabledSources().every((s) => s.enabled)).toBe(true);
  });

  it('coverageContains distingue globale e bbox', () => {
    expect(coverageContains({ type: 'global' }, 0, 0)).toBe(true);
    const italy = getSource('italia_meteo_arpae_icon_2i').coverage;
    expect(coverageContains(italy, 45.4, 9.1)).toBe(true);
    expect(coverageContains(italy, 52.5, 13.4)).toBe(false);
  });
});
