import { describe, it, expect } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { normalizeOpenMeteoPayload } from './normalizeModelData.js';
import { runQualityControl } from '../qualityControl/qualityControl.js';
import { synthesizeDerivedItalian } from './synthesizeItalian.js';
import { modelIds } from '../sources/weatherSources.js';

describe('synthesizeDerivedItalian', () => {
  it('sintetizza le Stime Italia derivate dai modelli reali (non piu\' escluse)', () => {
    const qc = runQualityControl(normalizeOpenMeteoPayload(buildRaw(modelIds(), { hours: 12 }), { horizonHours: 12 }));
    expect(qc.sources.treb_meteo?.hasAny).toBeFalsy();
    expect(qc.sources.aeronautica_militare?.hasAny).toBeFalsy();

    const synthesized = synthesizeDerivedItalian(qc.sources);
    expect(synthesized).toContain('treb_meteo');
    expect(synthesized).toContain('aeronautica_militare');

    for (const id of ['treb_meteo', 'aeronautica_militare']) {
      const source = qc.sources[id];
      expect(source.hasAny).toBe(true);
      expect(source.availability.temperature).toBeGreaterThan(0);
      expect(Array.isArray(source.values.temperature)).toBe(true);
      expect(source.values.temperature.some((v) => Number.isFinite(v))).toBe(true);
    }
  });

  it('senza ingredienti non inventa valori (nessun crash)', () => {
    const sources = { treb_meteo: { id: 'treb_meteo', values: {}, hasAny: false, variables: ['temperature'] } };
    expect(() => synthesizeDerivedItalian(sources)).not.toThrow();
    const synthesized = synthesizeDerivedItalian({ treb_meteo: { id: 'treb_meteo', values: {}, hasAny: false, variables: ['temperature'] } });
    expect(synthesized).toEqual([]);
  });
});
