import { describe, it, expect, vi } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { normalizeOpenMeteoPayload } from '../normalization/normalizeModelData.js';
import { runQualityControl } from '../qualityControl/qualityControl.js';
import { runAdvancedEnsemble } from './advancedEnsembleEngine.js';
import { runForecastOrchestrator } from './forecastOrchestrator.js';
import { modelIds } from '../sources/weatherSources.js';
import { createJevCache } from '../../jev/jevCache.js';
import { createJevCircuitBreaker } from '../../jev/jevCircuitBreaker.js';

const MILAN = { latitude: 45.46, longitude: 9.19 };

function qc(raw, horizon = 12) {
  return runQualityControl(normalizeOpenMeteoPayload(raw, { horizonHours: horizon }));
}

function nowcast(dry) {
  return {
    hasAny: true,
    values: {
      precipitation: Array(12).fill(dry ? 0 : 0.5),
      weather_code: Array(12).fill(dry ? 0 : 61),
    },
    reliability: 0.74,
    defaultWeight: 0.18,
    variables: [],
    coverage: { type: 'global' },
    providerType: 'nowcast',
    resolution: 2,
  };
}

function baseInput(overrides = {}) {
  return {
    location: MILAN,
    horizonHours: 12,
    flags: { ENABLE_JEV_MICRO_CALIBRATION: true },
    jevTransport: vi.fn(async () => { throw new Error('jev offline'); }),
    jevCache: createJevCache(),
    jevBreaker: createJevCircuitBreaker({ failureThreshold: 99 }),
    now: () => 1000,
    ...overrides,
  };
}

describe('clearSkyNoRainCalibration', () => {
  it('riconosce CLEAR_STABLE e riduce la probabilita di pioggia dalla calibrazione', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.3, cloud: 3, precipProb: 25 });
    const sources = { ...qc(raw).sources, nowcast_minutely15: nowcast(true) };
    const result = await runAdvancedEnsemble(baseInput({
      sources,
      times: qc(raw).times,
      observations: { temperature: 20, cloudCover: 3, relativeHumidity: 40, precipitation: 0, windSpeed: 5, windGusts: 10, pressureMsl: 1020 },
    }));

    expect(result.diagnostics.regime).toBe('CLEAR_STABLE');
    const p0 = result.hourly[0].precipitationProbability;
    const weighted = result.diagnostics.precipitationDebug0.weightedProbability;
    expect(p0).toBeLessThan(weighted);
    expect(p0).toBeLessThan(10);
    // JEV saltato sui casi semplici (risparmio token)
    expect(result.diagnostics.jev.skipped).toBe(true);
    expect(result.diagnostics.jev.applied).toBe(false);
    // confidence coerente con un caso semplice e stabile
    expect(result.confidence.score).toBeGreaterThanOrEqual(65);
  });
});

describe('radar/nowcast vs NWP', () => {
  it('DRY RADAR + DRY NOWCAST sopprime la probabilita NWP', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.3, cloud: 5, precipProb: 45 });
    const sources = { ...qc(raw).sources, nowcast_minutely15: nowcast(true) };
    const result = await runAdvancedEnsemble(baseInput({
      sources,
      times: qc(raw).times,
      observations: { temperature: 20, cloudCover: 5, precipitation: 0 },
    }));
    expect(result.hourly[0].precipitationProbability).toBeLessThan(20);
  });

  it('RAIN RADAR + DRY NWP alza la probabilita a brevissimo termine', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.3, cloud: 60, precipProb: 10 });
    const sources = { ...qc(raw).sources, nowcast_minutely15: nowcast(false) };
    const result = await runAdvancedEnsemble(baseInput({
      sources,
      times: qc(raw).times,
      observations: { temperature: 18, cloudCover: 60, precipitation: 0.5 },
    }));
    expect(result.hourly[0].precipitationProbability).toBeGreaterThan(30);
    expect(result.diagnostics.currentState.radarState).toBe('wet');
  });
});

describe('accordi e divergenze', () => {
  it('forte accordo -> modelAgreement alto', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.2, cloud: 20, precipProb: 20 });
    const result = await runAdvancedEnsemble(baseInput({
      sources: qc(raw).sources, times: qc(raw).times, observations: {},
    }));
    expect(result.diagnostics.modelAgreement).toBeGreaterThan(0.7);
  });

  it('forte divergenza -> modelAgreement basso', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 9, cloud: 50, precipProb: 40 });
    const result = await runAdvancedEnsemble(baseInput({
      sources: qc(raw).sources, times: qc(raw).times, observations: {},
    }));
    expect(result.diagnostics.modelAgreement).toBeLessThan(0.6);
  });
});

describe('cambio regime e robustezza fonti', () => {
  it('regime cambia tra CLEAR_STABLE e CONVECTIVE', async () => {
    const clearRaw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.3, cloud: 3, precipProb: 20 });
    const clear = await runAdvancedEnsemble(baseInput({
      sources: { ...qc(clearRaw).sources, nowcast_minutely15: nowcast(true) },
      times: qc(clearRaw).times,
      observations: { cloudCover: 3, precipitation: 0 },
    }));
    const stormRaw = buildRaw(modelIds(), { hours: 12, storm: true, cloud: 90 });
    // Sposta il temporale vicino all'istante corrente (regime "adesso").
    for (const key of Object.keys(stormRaw.hourly)) {
      if (key.startsWith('weather_code_')) stormRaw.hourly[key][0] = 95;
    }
    stormRaw.current.weather_code = 95;
    const storm = await runAdvancedEnsemble(baseInput({
      sources: qc(stormRaw).sources,
      times: qc(stormRaw).times,
      observations: { temperature: 26, cloudCover: 90, precipitation: 1, cape: 2000 },
    }));
    expect(clear.diagnostics.regime).toBe('CLEAR_STABLE');
    expect(storm.diagnostics.regime).toBe('CONVECTIVE');
  });

  it('JEV offline: advanced continua senza JEV', async () => {
    const raw = buildRaw(modelIds(), { hours: 12, modelSpread: 0.5, cloud: 60, precipProb: 30 });
    const result = await runAdvancedEnsemble(baseInput({
      sources: qc(raw).sources, times: qc(raw).times, observations: {},
    }));
    expect(result.engine).toBe('advanced');
    expect(result.diagnostics.jev.applied).toBe(false);
    expect(typeof result.hourly[0].temperature).toBe('number');
  });

  it('in Italia le fonti italiane hanno il peso maggiore in assoluto', async () => {
    const raw = buildRaw(modelIds({ extended: true }).slice(0, 30), { hours: 12, cloud: 30, precipProb: 20 });
    const result = await runForecastOrchestrator({
      coreRaw: raw,
      location: { latitude: 45.46, longitude: 9.19, country_code: 'IT' },
      horizonHours: 12,
      flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    const top = result.advanced.diagnostics.topWeights.slice(0, 3).map((t) => t.id);
    expect(top[0]).toBe('italia_meteo_arpae_icon_2i');
    expect(top).toContain('treb_meteo');
    expect(top).toContain('aeronautica_militare');
  });

  it('conteggio fonti 40/20/5/1 e 0 -> legacy', async () => {
    const allModels = modelIds({ extended: true });
    for (const n of [40, 20, 5, 1]) {
      const ids = allModels.slice(0, n);
      const raw = buildRaw(ids, { hours: 12, cloud: 40, precipProb: 20 });
      const result = await runForecastOrchestrator({
        coreRaw: raw, location: MILAN, horizonHours: 12,
        flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false },
      });
      expect(['advanced', 'legacy']).toContain(result.engine);
      if (result.engine === 'advanced') {
        const audit = result.advanced.diagnostics.audit;
        expect(audit.requested).toBeLessThanOrEqual(audit.eligible);
        expect(audit.invariantViolated).toBe(false);
        expect(audit.used).toBeLessThanOrEqual(audit.valid);
        expect(audit.valid).toBeLessThanOrEqual(audit.successful);
        expect(audit.successful).toBeLessThanOrEqual(audit.requested);
      }
    }
    const empty = await runForecastOrchestrator({
      coreRaw: buildRaw([], { hours: 12 }), location: MILAN, horizonHours: 12,
      flags: { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    expect(empty.engine).toBe('legacy');
    expect(empty.reason).toBe('insufficient_sources');
  });
});
