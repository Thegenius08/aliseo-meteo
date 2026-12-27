import { describe, it, expect } from 'vitest';
import { adaptForecast, confidenceDescriptor } from './forecastAdapter.js';

function legacyConsensus() {
  return {
    current: {
      temperature: 10,
      humidity: 50,
      weatherCode: 2,
      models: { a: { temperature: 10 }, b: { temperature: 11 } },
      outliers: [],
      tempStdDev: 1.1,
      confidence: { score: 70, label: 'Incertezza Moderata' },
    },
    hourly: [
      { time: '2026-01-01T00:00', temperature: 10, precipitation: 0, precipitationProbability: 10, windSpeed: 5, weatherCode: 2, tempStdDev: 1 },
      { time: '2026-01-01T01:00', temperature: 11, precipitation: 0, precipitationProbability: 20, windSpeed: 6, weatherCode: 2, tempStdDev: 1 },
      { time: '2026-01-02T00:00', temperature: 9, precipitation: 0, precipitationProbability: 5, windSpeed: 4, weatherCode: 1, tempStdDev: 1 },
    ],
    daily: [
      { time: '2026-01-01T00:00', tempMax: 12, tempMin: 8, sunrise: '2026-01-01T07:00', uvIndexMax: 2, maxTempStdDev: 1, minTempStdDev: 1 },
      { time: '2026-01-02T00:00', tempMax: 11, tempMin: 7, sunrise: '2026-01-02T07:01', uvIndexMax: 2, maxTempStdDev: 1, minTempStdDev: 1 },
    ],
    raw: { marker: true },
  };
}

function advancedForecast() {
  return {
    engine: 'advanced',
    hourly: [
      { time: '2026-01-01T00:00', temperature: 12, apparentTemperature: 11, relativeHumidity: 55, precipitation: 1, precipitationProbability: 60, windSpeed: 8, windGusts: 20, windDirection: 200, cloudCover: 80, visibility: 5000, pressureMsl: 1005, snowfall: 0, cape: 500, freezingLevel: 2000, uvIndex: 1, weatherCode: 61, layers: { temperature: { finalForecast: 12 } } },
      { time: '2026-01-01T01:00', temperature: 13, apparentTemperature: 12, relativeHumidity: 60, precipitation: 1, precipitationProbability: 70, windSpeed: 9, windGusts: 22, windDirection: 210, cloudCover: 85, visibility: 4000, pressureMsl: 1004, snowfall: 0, cape: 600, freezingLevel: 2000, uvIndex: 1, weatherCode: 63 },
      { time: '2026-01-02T00:00', temperature: 14, apparentTemperature: 13, relativeHumidity: 50, precipitation: 0, precipitationProbability: 20, windSpeed: 5, windGusts: 12, windDirection: 180, cloudCover: 40, visibility: 10000, pressureMsl: 1010, snowfall: 0, cape: 200, freezingLevel: 2200, uvIndex: 3, weatherCode: 1 },
    ],
    confidence: { score: 87, factors: { modelAgreement: 0.8 } },
    diagnostics: { sourcesAvailable: 42, sourcesUsed: 40, jev: { applied: true, cache: 'miss', latencyMs: 180 } },
  };
}

describe('adaptForecast', () => {
  it('unifica advanced e legacy mantenendo il formato della UI', () => {
    const unified = adaptForecast({ consensus: legacyConsensus(), advanced: advancedForecast(), minutely15: [{ time: 'x' }] });
    expect(unified.engine).toBe('advanced');
    // temperature/percepita correnti dall'advanced
    expect(unified.current.temperature).toBe(12);
    expect(unified.current.apparentTemperature).toBe(11);
    expect(unified.current.humidity).toBe(55);
    // confidence avanzata esposta nel formato atteso
    expect(unified.current.confidence.score).toBe(87);
    expect(unified.current.confidence.label).toBe('Alta');
    expect(unified.current.forecastConfidence).toBe(87);
    // proprietà legacy preservate (modelli/outlier per i componenti)
    expect(unified.current.models).toBeTruthy();
    expect(unified.current.tempStdDev).toBe(1.1);
    // oraria sovrascritta dall'advanced, stessa lunghezza
    expect(unified.hourly).toHaveLength(3);
    expect(unified.hourly[0].temperature).toBe(12);
    expect(unified.hourly[0].precipitation).toBe(1);
    expect(unified.hourly[1].weatherCode).toBe(63);
    // raw e minutely15 preservati
    expect(unified.raw).toEqual({ marker: true });
    expect(unified.minutely15).toEqual([{ time: 'x' }]);
  });

  it('deriva le previsioni giornaliere dall\'advanced', () => {
    const unified = adaptForecast({ consensus: legacyConsensus(), advanced: advancedForecast() });
    const day1 = unified.daily.find((d) => d.time.startsWith('2026-01-01'));
    expect(day1.tempMax).toBe(13);
    expect(day1.tempMin).toBe(12);
    expect(day1.precipitationSum).toBe(2);
    // metadati legacy (alba, uv) mantenuti per i componenti
    expect(day1.sunrise).toBe('2026-01-01T07:00');
    expect(day1.engine).toBe('advanced');
  });

  it('ora corrente da diagnostics.nowIndex (18:00), non mezzanotte', () => {
    // Regressione: il motore mette nowIndex in diagnostics, l'adapter leggeva
    // advanced.nowIndex (inesistente) e ricadeva sempre sull'indice 0.
    const hourly = Array.from({ length: 24 }, (_, i) => ({
      time: `2026-01-01T${String(i).padStart(2, '0')}:00`,
      temperature: i, // temperatura = ora, per riconoscere lo slot scelto
      weatherCode: 1,
    }));
    const advanced = {
      engine: 'advanced',
      hourly,
      confidence: { score: 80, factors: {} },
      diagnostics: { sourcesAvailable: 20, nowIndex: 18 },
    };
    const consensus = { current: { temperature: 99 }, hourly: [], daily: [] };
    const unified = adaptForecast({ consensus, advanced });
    expect(unified.current.temperature).toBe(18);
    expect(unified.current.time).toBe('2026-01-01T18:00');
    expect(unified.current.forecastValidTime).toBe('2026-01-01T18:00');
  });

  it('senza advanced restituisce il legacy INTATTO (fallback)', () => {
    const consensus = legacyConsensus();
    const unified = adaptForecast({ consensus, advanced: null, advancedFallback: 'advanced_error' });
    expect(unified.engine).toBe('legacy');
    expect(unified.current).toBe(consensus.current);
    expect(unified.hourly).toBe(consensus.hourly);
    expect(unified.advancedFallback).toBe('advanced_error');
  });

  it('advanced vuoto/incompleto -> legacy', () => {
    const unified = adaptForecast({ consensus: legacyConsensus(), advanced: { hourly: [] } });
    expect(unified.engine).toBe('legacy');
  });
});

describe('confidenceDescriptor', () => {
  it('mappa i valori in Alta/Media/Bassa', () => {
    expect(confidenceDescriptor(95, 42).label).toBe('Alta');
    expect(confidenceDescriptor(82, 42).label).toBe('Alta');
    expect(confidenceDescriptor(70, 42).label).toBe('Media');
    expect(confidenceDescriptor(40, 42).label).toBe('Bassa');
  });
});
