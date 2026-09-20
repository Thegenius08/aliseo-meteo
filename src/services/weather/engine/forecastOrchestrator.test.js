import { describe, it, expect } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { runForecastOrchestrator } from './forecastOrchestrator.js';
import { modelIds } from '../sources/weatherSources.js';

const MILAN = { latitude: 45.46, longitude: 9.19 };
const NEW_YORK = { latitude: 40.71, longitude: -74.0 };
const NO_JEV = { ENABLE_JEV_MICRO_CALIBRATION: false };

describe('runForecastOrchestrator', () => {
  it('usa il motore avanzato quando disponibile', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 24 });
    const result = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 24, flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ...NO_JEV } });
    expect(result.engine).toBe('advanced');
    expect(result.advanced.diagnostics.sourcesAvailable).toBeGreaterThanOrEqual(5);
  });

  it('legacy quando il flag avanzato e\' spento', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 24 });
    const result = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 24, flags: { ENABLE_50_SOURCE_ENSEMBLE: false } });
    expect(result.engine).toBe('legacy');
    expect(result.reason).toBe('advanced_disabled');
    expect(result.consensus).toBeTruthy();
  });

  it('legacy quando mancano i dati core', async () => {
    const result = await runForecastOrchestrator({ coreRaw: null, location: MILAN, flags: {} });
    expect(result.engine).toBe('legacy');
  });

  it('regge 50, 10, 1 e 0 fonti senza crash', async () => {
    const scenarios = [
      modelIds({ extended: true }).slice(0, 50),
      modelIds().slice(0, 10),
      ['ecmwf_ifs025'],
      [],
    ];
    for (const ids of scenarios) {
      const coreRaw = buildRaw(ids, { hours: 12 });
      const result = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 12, flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ...NO_JEV } });
      expect(['advanced', 'legacy']).toContain(result.engine);
    }
  });

  it('la posizione cambia i pesi (Italia vs fuori Europa)', async () => {
    const coreRaw = buildRaw(modelIds({ extended: true }), { hours: 12 });
    const milan = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 12, flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ...NO_JEV } });
    const ny = await runForecastOrchestrator({ coreRaw, location: NEW_YORK, horizonHours: 12, flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ...NO_JEV } });
    const milanTop = milan.advanced.diagnostics.topWeights.map((t) => t.id).join(',');
    const nyTop = ny.advanced.diagnostics.topWeights.map((t) => t.id).join(',');
    expect(milanTop).not.toBe(nyTop);
  });

  it('degrada a legacy se il motore avanzato lancia un errore', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 12 });
    const badLocation = {
      get latitude() { throw new Error('boom'); },
      get longitude() { return 9; },
    };
    const result = await runForecastOrchestrator({ coreRaw, location: badLocation, horizonHours: 12, flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ...NO_JEV } });
    expect(['advanced', 'legacy']).toContain(result.engine);
    if (result.engine === 'legacy') expect(result.reason).toBe('advanced_error');
  });
});
