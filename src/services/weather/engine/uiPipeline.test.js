import { describe, it, expect, vi } from 'vitest';
import { buildRaw } from '../testUtils.js';
import { runForecastOrchestrator } from './forecastOrchestrator.js';
import { adaptForecast } from '../adapter/forecastAdapter.js';
import { modelIds } from '../sources/weatherSources.js';

const MILAN = { latitude: 45.46, longitude: 9.19 };
const NO_JEV = { ENABLE_50_SOURCE_ENSEMBLE: true, ENABLE_JEV_MICRO_CALIBRATION: false };

function runToUi(result, coreRaw) {
  return adaptForecast({
    consensus: result.consensus,
    advanced: result.engine === 'advanced' ? result.advanced : null,
    raw: coreRaw,
    advancedFallback: result.engine !== 'advanced' ? result.reason : null,
  });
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

describe('pipeline orchestrator -> UI', () => {
  it('Advanced -> UI: formato unificato con tutti i campi principali', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 24 });
    const result = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 24, flags: NO_JEV });
    const ui = runToUi(result, coreRaw);
    expect(ui.engine).toBe('advanced');
    expect(typeof ui.current.temperature).toBe('number');
    expect(typeof ui.current.apparentTemperature).toBe('number');
    expect(typeof ui.current.humidity).toBe('number');
    expect(typeof ui.current.windSpeed).toBe('number');
    expect(typeof ui.current.windGusts).toBe('number');
    expect(typeof ui.current.pressureMsl).toBe('number');
    expect(typeof ui.current.cloudCover).toBe('number');
    expect(typeof ui.current.confidence.score).toBe('number');
    expect(ui.hourly.length).toBeGreaterThan(0);
    expect(typeof ui.hourly[0].temperature).toBe('number');
    expect(typeof ui.hourly[0].precipitationProbability).toBe('number');
    expect(ui.daily.length).toBeGreaterThan(0);
    expect(typeof ui.daily[0].tempMax).toBe('number');
    // proprietà legacy necessarie ai componenti esistenti
    expect(ui.current.models).toBeTruthy();
    expect(Array.isArray(ui.current.outliers)).toBe(true);
    expect(ui.raw).toBe(coreRaw);
  });

  it('Advanced + JEV -> UI (micro-calibrazione applicata)', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 24 });
    const transport = vi.fn(async () => validCalibration());
    const result = await runForecastOrchestrator({
      coreRaw, location: MILAN, horizonHours: 24,
      flags: { ENABLE_50_SOURCE_ENSEMBLE: true },
      jevTransport: transport,
      now: () => 1000,
    });
    const ui = runToUi(result, coreRaw);
    expect(ui.engine).toBe('advanced');
    expect(ui.advanced.diagnostics.jev.applied).toBe(true);
    expect(typeof ui.current.forecastConfidence).toBe('number');
  });

  it('Advanced failure -> Legacy -> UI (nessun errore mostrato)', async () => {
    const coreRaw = buildRaw(modelIds(), { hours: 12 });
    const badLocation = { get latitude() { throw new Error('boom'); }, get longitude() { return 9; } };
    const result = await runForecastOrchestrator({ coreRaw, location: badLocation, horizonHours: 12, flags: NO_JEV });
    expect(result.engine).toBe('legacy');
    const ui = runToUi(result, coreRaw);
    expect(ui.engine).toBe('legacy');
    expect(typeof ui.current.temperature).toBe('number');
    expect(ui.advancedFallback).toBeTruthy();
  });

  it('0 fonti -> insufficient_sources -> Legacy/cache -> UI', async () => {
    const coreRaw = buildRaw([], { hours: 12 });
    const result = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 12, flags: NO_JEV });
    expect(result.engine).toBe('legacy');
    expect(result.reason).toBe('insufficient_sources');
    const ui = runToUi(result, coreRaw);
    expect(ui.engine).toBe('legacy');
  });

  it('cambio posizione -> pesi diversi tra le due localita\'', async () => {
    const coreRaw = buildRaw(modelIds({ extended: true }), { hours: 12 });
    const milan = await runForecastOrchestrator({ coreRaw, location: MILAN, horizonHours: 12, flags: NO_JEV });
    const ny = await runForecastOrchestrator({ coreRaw, location: { latitude: 40.71, longitude: -74 }, horizonHours: 12, flags: NO_JEV });
    const milanTop = milan.advanced.diagnostics.topWeights.map((t) => t.id).join(',');
    const nyTop = ny.advanced.diagnostics.topWeights.map((t) => t.id).join(',');
    expect(milanTop).not.toBe(nyTop);
  });
});
