import { describe, it, expect } from 'vitest';
import { processMultiModelPayload, MODEL_KEYS, MODEL_METADATA, weightFor } from './statisticalEngine.js';
import { buildRaw } from './weather/testUtils.js';

describe('registry esteso e pesatura geografica', () => {
  it('il pool modelli del motore statistico ha pesi che sommano a 1', () => {
    expect(MODEL_KEYS.length).toBeGreaterThanOrEqual(40);
    const sum = MODEL_KEYS.reduce((acc, k) => acc + (MODEL_METADATA[k].weight || 0), 0);
    expect(sum).toBeCloseTo(1, 5);
  });

  it('ogni modello ha colore e peso per la UI (bandiera solo per gli enti reali)', () => {
    for (const k of MODEL_KEYS) {
      const m = MODEL_METADATA[k];
      if (m.derived) expect(m.flag).toBe('');
      else expect(m.flag).toBeTruthy();
      expect(m.color).toMatch(/^#/);
      expect(m.weight).toBeGreaterThan(0);
    }
  });

  it('la posizione cambia il peso: modelli alpini piu\' pesanti a Milano che a New York', () => {
    const models = ['ecmwf_ifs025', 'icon_d2', 'italia_meteo_arpae_icon_2i'];
    processMultiModelPayload(buildRaw(models, { hours: 6 }), { location: { latitude: 45.46, longitude: 9.19 } });
    const milan = models.map((m) => weightFor(m, 'temp'));

    processMultiModelPayload(buildRaw(models, { hours: 6 }), { location: { latitude: 40.71, longitude: -74 } });
    const newYork = models.map((m) => weightFor(m, 'temp'));

    const idxD2 = models.indexOf('icon_d2');
    const idxIt = models.indexOf('italia_meteo_arpae_icon_2i');
    expect(milan[idxD2]).toBeGreaterThan(newYork[idxD2]);
    expect(milan[idxIt]).toBeGreaterThan(newYork[idxIt]);
  });

  it('senza posizione i pesi restano quelli base * skill', () => {
    processMultiModelPayload(buildRaw(['ecmwf_ifs025'], { hours: 3 }));
    expect(weightFor('ecmwf_ifs025', 'temp')).toBeCloseTo(MODEL_METADATA.ecmwf_ifs025.weight * 1.3, 6);
  });

  it('il consenso non lancia con una posizione non valida', () => {
    const bad = { get latitude() { throw new Error('boom'); }, get longitude() { return 9; } };
    expect(() => processMultiModelPayload(buildRaw(['ecmwf_ifs025', 'icon_d2'], { hours: 3 }), { location: bad })).not.toThrow();
  });
});
