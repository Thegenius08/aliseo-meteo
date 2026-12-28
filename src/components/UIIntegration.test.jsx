// @vitest-environment jsdom
// Prova che i COMPONENTI UI consumano davvero il forecast avanzato (non solo che
// l'engine lo esponga). Non duplica i test esistenti: qui si verifica la resa.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { adaptForecast } from '../services/weather/adapter/forecastAdapter.js';
import CurrentWeather from './CurrentWeather';
import ConsensusStrip from './ConsensusStrip';
import { resolveSourceCount } from '../services/sources';

function legacyConsensus() {
  return {
    current: { temperature: 3, humidity: 40, weatherCode: 1, isDay: true, models: { a: { temperature: 3 } }, outliers: [], tempStdDev: 1, confidence: { score: 55, label: 'Media' } },
    hourly: [
      { time: '2026-01-01T00:00', temperature: 3, precipitation: 0, precipitationProbability: 10, windSpeed: 5, weatherCode: 1 },
      { time: '2026-01-01T01:00', temperature: 4, precipitation: 0, precipitationProbability: 10, windSpeed: 5, weatherCode: 1 },
    ],
    daily: [{ time: '2026-01-01T00:00', tempMax: 8, tempMin: 2, sunrise: '2026-01-01T07:00' }],
    raw: { marker: true },
  };
}

function advancedForecast() {
  return {
    engine: 'advanced',
    hourly: [
      { time: '2026-01-01T00:00', temperature: 12, apparentTemperature: 11, relativeHumidity: 55, precipitation: 0, precipitationProbability: 20, windSpeed: 8, windGusts: 20, windDirection: 200, cloudCover: 60, visibility: 9000, pressureMsl: 1008, snowfall: 0, cape: 300, freezingLevel: 2200, uvIndex: 2, weatherCode: 3, layers: { temperature: { finalForecast: 12 } } },
      { time: '2026-01-01T01:00', temperature: 13, apparentTemperature: 12, relativeHumidity: 58, precipitation: 0, precipitationProbability: 25, windSpeed: 9, windGusts: 22, windDirection: 210, cloudCover: 65, visibility: 8000, pressureMsl: 1007, snowfall: 0, cape: 350, freezingLevel: 2200, uvIndex: 2, weatherCode: 3 },
    ],
    confidence: { score: 87, factors: { modelAgreement: 0.8 } },
    diagnostics: { sourcesAvailable: 42, sourcesUsed: 40, jev: { applied: true, cache: 'miss', latencyMs: 180 } },
  };
}

function cleanHtml(html) {
  // React marca i confini tra nodi di testo con <!-- -->: li rimuoviamo per
  // confrontare il testo visibile reale.
  return html.replace(/<!--.*?-->/g, '');
}

describe('UI consuma il forecast avanzato', () => {
  it('CurrentWeather mostra temperatura e confidence avanzate', () => {
    const ui = adaptForecast({ consensus: legacyConsensus(), advanced: advancedForecast() });
    const html = cleanHtml(renderToString(React.createElement(CurrentWeather, {
      location: { name: 'Milano', admin1: 'Lombardia', country: 'Italia', country_code: 'IT' },
      current: ui.current,
      daily: ui.daily,
      unit: 'C',
      sourceCount: resolveSourceCount(ui),
    })));
    // temperatura avanzata (12°C), non quella legacy (3°C)
    expect(html).toContain('12°C');
    // confidence avanzata (87) mostrata come verdetto
    expect(html).toContain('87%');
    expect(html).toContain('Alta'); // stessa etichetta della ConsensusStrip
    // max giornaliero derivato dall'advanced (13°C), non il legacy (8°C)
    expect(html).toContain('13°C');
    // conteggio unico: fonti usate (40), non pool disponibile (42)
    expect(html).toContain('Consenso 40 Fonti');
  });

  it('ConsensusStrip mostra "Forecast Confidence" con stato e valore avanzati', () => {
    const ui = adaptForecast({ consensus: legacyConsensus(), advanced: advancedForecast() });
    const html = cleanHtml(renderToString(React.createElement(ConsensusStrip, {
      confidence: ui.current.confidence,
      current: ui.current,
      sourceCount: 42,
      onOpen: () => {},
    })));
    expect(html).toContain('Forecast Confidence');
    expect(html).toContain('87/100');
    expect(html).toContain('Alta');
  });

  it('in fallback legacy la UI mostra i valori legacy (formato invariato)', () => {
    const consensus = legacyConsensus();
    const ui = adaptForecast({ consensus, advanced: null, advancedFallback: 'advanced_error' });
    const html = cleanHtml(renderToString(React.createElement(ConsensusStrip, {
      confidence: ui.current.confidence,
      current: ui.current,
      sourceCount: 4,
      onOpen: () => {},
    })));
    expect(ui.engine).toBe('legacy');
    expect(html).toContain('55/100');
    // nessun dettaglio tecnico del motore nella schermata principale
    expect(html).not.toContain('Advanced');
    expect(html).not.toContain('JEV');
  });

  it('ConsensusStrip mostra la priorità territoriale (italiane più pesate in Italia)', () => {
    const html = cleanHtml(renderToString(React.createElement(ConsensusStrip, {
      confidence: { score: 87 },
      current: {},
      sourceCount: 50,
      onOpen: () => {},
      territorial: {
        homeLabel: 'Italia',
        dominant: 'local',
        dominantLabel: 'locali',
        tiers: { local: { share: 0.39, count: 3 } },
      },
    })));
    expect(html).toContain('Fonti locali');
    expect(html).toContain('Italia');
    expect(html).toContain('39%');
  });
});
