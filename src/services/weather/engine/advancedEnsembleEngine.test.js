import { describe, it, expect, vi } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { normalizeOpenMeteoPayload } from '../normalization/normalizeModelData.js';
import { runQualityControl } from '../qualityControl/qualityControl.js';
import { runAdvancedEnsemble } from './advancedEnsembleEngine.js';
import { createJevCache } from '../../jev/jevCache.js';
import { createJevCircuitBreaker } from '../../jev/jevCircuitBreaker.js';

const MODELS = ['ecmwf_ifs025', 'icon_eu', 'icon_d2', 'gfs_seamless', 'jma_seamless'];
const MILAN = { latitude: 45.46, longitude: 9.19 };

function qcSources(raw, horizon = 24) {
  return runQualityControl(normalizeOpenMeteoPayload(raw, { horizonHours: horizon }));
}

function validCalibration() {
  return {
    model: 'jev-1.13.0',
    answers: {
      temperatureCorrection: { type: 'score', score: 2.5 },
      precipitationCorrection: { type: 'score', score: 3 },
      windCorrection: { type: 'score', score: 1 },
      confidenceAdjustment: { type: 'score', score: 2 },
    },
    usage: { input_tokens: 190, output_tokens: 6 },
  };
}

describe('runAdvancedEnsemble', () => {
  it('produce previsione finale con tutti i livelli intermedi', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 24 }));
    const result = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 24,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    expect(result.engine).toBe('advanced');
    expect(result.hourly).toHaveLength(24);
    const first = result.hourly[0];
    expect(first.layers.temperature).toHaveProperty('ensembleRaw');
    expect(first.layers.temperature).toHaveProperty('ensembleWeighted');
    expect(first.layers.temperature).toHaveProperty('biasCorrected');
    expect(first.layers.temperature).toHaveProperty('jevCorrection');
    expect(first.layers.temperature).toHaveProperty('finalForecast');
    expect(result.confidence.score).toBeGreaterThanOrEqual(0);
    expect(result.confidence.score).toBeLessThanOrEqual(100);
    expect(result.diagnostics.sourcesAvailable).toBeGreaterThanOrEqual(5);
    expect(result.diagnostics.topWeights.length).toBeGreaterThan(0);
  });

  it('applica la micro-calibrazione Jev quando disponibile', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 24 }));
    const transport = vi.fn(async () => validCalibration());
    const result = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 24,
      flags: {},
      jevTransport: transport,
      jevCache: createJevCache(),
      jevBreaker: createJevCircuitBreaker({ failureThreshold: 99 }),
      now: () => 1000,
    });
    expect(result.diagnostics.jev.applied).toBe(true);
    expect(transport).toHaveBeenCalledTimes(1);
    const layer = result.hourly[0].layers.temperature;
    expect(layer.finalForecast).toBeCloseTo(layer.biasCorrected + layer.jevCorrection, 3);
  });

  it('payload Jev allineato all ora corrente (nowIndex), non a indice 0', async () => {
    // Pioggia solo alle ore 6-10; "adesso" = ora 8. A indice 0 precip = 0.
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 24, rain: true }));
    let sentPayload = null;
    const transport = vi.fn(async (payload) => { sentPayload = payload; return validCalibration(); });
    await runAdvancedEnsemble({
      sources, times, location: { ...MILAN, timezone: 'UTC' }, horizonHours: 24,
      flags: {},
      jevTransport: transport,
      jevCache: createJevCache(),
      jevBreaker: createJevCircuitBreaker({ failureThreshold: 99 }),
      requestTime: '2026-01-01T08:00:00Z',
      now: () => 1000,
    });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(sentPayload.ensemble.precipitation).toBeGreaterThan(0);
  });

  it('ENABLE_JEV=false disabilita anche la micro-calibrazione', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 24, rain: true }));
    const transport = vi.fn(async () => validCalibration());
    const result = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 24,
      flags: { ENABLE_JEV: false },
      jevTransport: transport,
      jevCache: createJevCache(),
      jevBreaker: createJevCircuitBreaker({ failureThreshold: 99 }),
      now: () => 1000,
    });
    expect(transport).not.toHaveBeenCalled();
    expect(result.diagnostics.jev.applied).toBe(false);
  });

  it('degrada senza Jev e senza crash', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 12 }));
    const failing = vi.fn(async () => { throw new Error('offline'); });
    const result = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 12,
      flags: {}, jevTransport: failing,
      jevCache: createJevCache(),
      jevBreaker: createJevCircuitBreaker({ failureThreshold: 99 }),
      now: () => 1000,
    });
    expect(result.engine).toBe('advanced');
    expect(result.diagnostics.jev.applied).toBe(false);
    expect(result.hourly[0].layers.temperature.finalForecast).toBeTypeOf('number');
  });

  it('rileva eventi temporaleschi', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 24, storm: true }));
    const result = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 24,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    expect(result.events.some((e) => e.type === 'storm' || e.type === 'hail')).toBe(true);
  });

  it('con zero fonti non lancia eccezioni', async () => {
    const { sources, times } = qcSources(buildRaw([], { hours: 12 }));
    const result = await runAdvancedEnsemble({ sources, times, location: MILAN, horizonHours: 12, flags: { ENABLE_JEV_MICRO_CALIBRATION: false } });
    expect(result.engine).toBe('advanced');
    expect(result.hourly).toHaveLength(12);
    expect(result.hourly[0].temperature).toBeNull();
  });

  it('il nowcast a 15 minuti NON entra nell’ensemble orario (niente disallineamento)', async () => {
    const { sources, times } = qcSources(buildRaw(MODELS, { hours: 12 }));
    const withNowcast = {
      ...sources,
      nowcast_minutely15: {
        hasAny: true,
        // Valore assurdo: se entrasse nella serie oraria, sposterebbe la temperatura.
        values: { temperature: Array(96).fill(99), precipitation: Array(96).fill(9) },
        reliability: 0.74,
        defaultWeight: 0.9,
        coverage: { type: 'global' },
        providerType: 'nowcast',
        resolution: 2,
        timeStepMinutes: 15,
      },
    };
    const base = await runAdvancedEnsemble({
      sources, times, location: MILAN, horizonHours: 12,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    const withNc = await runAdvancedEnsemble({
      sources: withNowcast, times, location: MILAN, horizonHours: 12,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    // Serie oraria identica: il nowcast 15' resta fuori dall'ensemble orario.
    expect(withNc.hourly[0].temperature).toBe(base.hourly[0].temperature);
    expect(withNc.hourly[3].temperature).toBe(base.hourly[3].temperature);
  });

  it('produce una confidence PER ORA (0..100), più bassa con forte disaccordo', async () => {
    const low = qcSources(buildRaw(MODELS, { hours: 24, modelSpread: 0.3 }));
    const high = qcSources(buildRaw(MODELS, { hours: 24, modelSpread: 3 }));
    const rLow = await runAdvancedEnsemble({
      sources: low.sources, times: low.times, location: MILAN, horizonHours: 24,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    const rHigh = await runAdvancedEnsemble({
      sources: high.sources, times: high.times, location: MILAN, horizonHours: 24,
      flags: { ENABLE_JEV_MICRO_CALIBRATION: false },
    });
    for (const h of rLow.hourly) {
      expect(typeof h.confidence).toBe('number');
      expect(h.confidence).toBeGreaterThanOrEqual(0);
      expect(h.confidence).toBeLessThanOrEqual(100);
    }
    // Con modelli più discordi la confidence della prima ora non deve aumentare.
    expect(rLow.hourly[0].confidence).toBeGreaterThanOrEqual(rHigh.hourly[0].confidence);
  });
});
