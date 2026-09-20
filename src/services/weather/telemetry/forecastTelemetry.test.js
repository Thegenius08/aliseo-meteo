// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  recordForecastTelemetry,
  getForecastTelemetry,
  clearForecastTelemetry,
  telemetrySummary,
} from './forecastTelemetry.js';

beforeEach(() => {
  clearForecastTelemetry();
});

describe('forecastTelemetry', () => {
  it('registra i campi tecnici con timestamp', () => {
    recordForecastTelemetry({
      engineUsed: 'advanced', sourcesAvailable: 42, sourcesUsed: 40,
      confidence: 87, jevUsed: true, jevLatency: 180, fallbackUsed: false,
    });
    const list = getForecastTelemetry();
    expect(list).toHaveLength(1);
    expect(list[0].engineUsed).toBe('advanced');
    expect(list[0].timestamp).toBeTruthy();
  });

  it('NON salva dati personali (solo campi ammessi)', () => {
    recordForecastTelemetry({ engineUsed: 'legacy', location: { lat: 45 }, email: 'x@y.z', note: 'via Roma' });
    const record = getForecastTelemetry()[0];
    expect(record.location).toBeUndefined();
    expect(record.email).toBeUndefined();
    expect(record.note).toBeUndefined();
  });

  it('limita il buffer a 50 record', () => {
    for (let i = 0; i < 60; i++) recordForecastTelemetry({ engineUsed: i % 2 ? 'advanced' : 'legacy', confidence: i });
    expect(getForecastTelemetry()).toHaveLength(50);
  });

  it('riassume fallback rate e confidence media', () => {
    recordForecastTelemetry({ engineUsed: 'advanced', confidence: 90, jevUsed: true });
    recordForecastTelemetry({ engineUsed: 'legacy', confidence: 70, fallbackUsed: true });
    const summary = telemetrySummary();
    expect(summary.runs).toBe(2);
    expect(summary.advanced).toBe(1);
    expect(summary.legacy).toBe(1);
    expect(summary.jevUsed).toBe(1);
    expect(summary.fallbackRate).toBe(0.5);
    expect(summary.avgConfidence).toBe(80);
  });

  it('pulisce il buffer', () => {
    recordForecastTelemetry({ engineUsed: 'advanced' });
    clearForecastTelemetry();
    expect(getForecastTelemetry()).toHaveLength(0);
  });
});
