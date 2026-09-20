import { describe, it, expect } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { modelIds } from '../sources/weatherSources.js';
import { runForecastOrchestrator } from './forecastOrchestrator.js';

const LISSONE = { latitude: 45.61, longitude: 9.26, country_code: 'IT', timezone: 'Europe/Rome' };

describe('scenario del report (Lissone 45.61, 9.26)', () => {
  it('conteggi coerenti, unavailable != dry, timestamp separati', async () => {
    const raw = buildRaw(modelIds(), { hours: 48, cloud: 10, precipProb: 10, startIso: '2026-09-20T00:00' });
    const result = await runForecastOrchestrator({
      coreRaw: raw,
      location: LISSONE,
      horizonHours: 48,
      flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false },
      requestTime: '2026-09-20T14:37:00Z',
    });

    expect(result.engine).toBe('advanced');
    const d = result.advanced.diagnostics;
    const a = d.audit;

    // Invariante del ciclo di vita
    expect(a.invariantViolated).toBe(false);
    expect(a.used).toBeLessThanOrEqual(a.valid);
    expect(a.valid).toBeLessThanOrEqual(a.successful);
    expect(a.successful).toBeLessThanOrEqual(a.requested);
    expect(a.requested).toBeLessThanOrEqual(a.eligible);
    expect(a.eligible).toBeLessThanOrEqual(a.configured);
    expect(a.requested).toBe(a.successful + a.failed);
    expect(a.excluded).toBe(a.eligible - a.used);

    // radar/nowcast NON disponibili nel test -> mai usati come prova di asciutto
    expect(d.currentState.radarState).toBe('unavailable');
    expect(d.currentState.nowcastState).toBe('unavailable');
    expect(d.currentState.dryScores.radar).toBeNull();
    expect(d.currentState.dryScores.nowcast).toBeNull();
    expect(d.precipitationDebug0.reason).not.toMatch(/radar/i);
    expect(d.precipitationDebug0.reason).not.toMatch(/nowcast/i);

    // Timestamp: run del modello != ora valida != istante della richiesta
    expect(d.timestamps.requestTime).toBe('2026-09-20T14:37:00.000Z');
    expect(d.timestamps.forecastValidTime).toBe('2026-09-20T17:00');
    expect(d.timestamps.modelRunTime).toBeNull();
    expect(d.nowIndex).toBe(17);
  });

  it('in Italia le fonti italiane restano le più pesate anche a Lissone', async () => {
    const raw = buildRaw(modelIds({ extended: true }).slice(0, 30), { hours: 24, cloud: 30, precipProb: 20, startIso: '2026-09-20T00:00' });
    const result = await runForecastOrchestrator({
      coreRaw: raw, location: LISSONE, horizonHours: 24,
      flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false },
      requestTime: '2026-09-20T16:37:00Z',
    });
    expect(result.advanced.diagnostics.topWeights[0].id).toBe('italia_meteo_arpae_icon_2i');
  });
});
