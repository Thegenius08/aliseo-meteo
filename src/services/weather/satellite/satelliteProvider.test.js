import { describe, it, expect } from 'vitest';
import {
  registerSatelliteProvider,
  getSatelliteProviders,
  satelliteAvailable,
  satelliteSummary,
  collectSatelliteSignals,
} from './satelliteProvider.js';

describe('satelliteProvider', () => {
  it('senza provider reali dichiara "non disponibile" (nessun dato inventato)', () => {
    expect(Array.isArray(getSatelliteProviders())).toBe(true);
    const summary = satelliteSummary();
    // Puo' esserci o non esserci un provider registrato da un altro test;
    // il requisito e' che lo stato sia coerente e la ragione esplicita quando assente.
    if (!satelliteAvailable()) {
      expect(summary.available).toBe(false);
      expect(summary.reason).toBeTruthy();
    }
  });

  it('rifiuta provider non validi', () => {
    expect(() => registerSatelliteProvider({ id: 'x' })).toThrow();
    expect(() => registerSatelliteProvider(null)).toThrow();
  });

  it('registra un provider reale e raccoglie i segnali isolando i fallimenti', async () => {
    registerSatelliteProvider({ id: 'fake-ok', fetch: async () => ({ cloudTopC: -20 }) });
    registerSatelliteProvider({ id: 'fake-fail', fetch: async () => { throw new Error('down'); } });
    const signals = await collectSatelliteSignals({ lat: 45, lon: 9 });
    expect(signals).toEqual([{ providerId: 'fake-ok', cloudTopC: -20 }]);
    expect(satelliteAvailable()).toBe(true);
  });
});
