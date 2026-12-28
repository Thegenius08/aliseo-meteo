// @vitest-environment jsdom
// Regressioni audit live 28 dic 2026 (Monza/Lasnigo/Cesano Maderno):
// conteggio fonti unico, etichetta accordo unica, umidita' intera non
// duplicata, pressione etichettata sul livello del mare, UV massimo diurno
// reale (mai il fallback inventato 4), rischio/anomalia non contraddittori.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import WeatherDetails from './WeatherDetails';
import ConsensusStrip from './ConsensusStrip';
import PrecipNowcast from './PrecipNowcast';
import { resolveSourceCount, countActiveSources } from '../services/sources';

const current = {
  temperature: 4, humidity: 84.917, windSpeed: 2, windGusts: 5,
  windDirection: 23, surfacePressure: 996, pressureMsl: 1021,
};
const daily = [{ time: '2026-12-28', sunrise: '2026-12-28T08:03', sunset: '2026-12-28T16:44', uvIndexMax: 1.2 }];

describe('conteggio fonti unico (33 vs 50)', () => {
  it('usa le fonti usate dal consenso, non il pool disponibile', () => {
    const wd = { advanced: { diagnostics: { audit: { used: 33 }, sourcesUsed: 33, sourcesAvailable: 50 } } };
    expect(resolveSourceCount(wd)).toBe(33);
    expect(countActiveSources(wd)).toBe(33);
  });
  it('nowcast dichiara lo stesso conteggio senza "tutte le N fonti"', () => {
    const html = renderToString(React.createElement(PrecipNowcast, {
      hourly: [{ time: '2026-12-28T12:00', precipitation: 0, precipitationProbability: 0 }], minutely15: null, timezone: 'Europe/Rome', sourceCount: 33,
    }));
    expect(html).toContain('Consenso di 33 fonti');
    expect(html).not.toContain('50 fonti');
  });
});

describe('WeatherDetails (umidita, pressione, UV)', () => {
  it('umidita intera una sola volta, pressione alta da 1021 hPa al mare', () => {
    const html = renderToString(React.createElement(WeatherDetails, {
      current, daily, airQuality: null, unit: 'C', isDay: false,
    }));
    expect(html).not.toContain('84.917');
    expect((html.match(/85%/g) || []).length).toBe(1);
    expect(html).toContain('Alta Pressione');
    expect(html).not.toContain('Bassa Pressione');
    expect(html).toContain('1021');
    expect(html).toContain('In superficie');
    expect(html).toContain('996');
  });

  it('UV: legge uvIndexMax reale e di notte chiarisce che e il massimo diurno', () => {
    const html = renderToString(React.createElement(WeatherDetails, {
      current, daily, airQuality: null, unit: 'C', isDay: false,
    }));
    expect(html).toContain('1,2');
    expect(html).toContain('Basso');
    expect(html).not.toContain('Moderato');
    expect(html).toContain('ora è notte, indice UV attuale 0');
  });

  it('UV mancante: nessun valore inventato', () => {
    const html = renderToString(React.createElement(WeatherDetails, {
      current, daily: [{ ...daily[0], uvIndexMax: undefined }], airQuality: null, unit: 'C', isDay: true,
    }));
    expect(html).toContain('Non Disp.');
    expect(html).not.toContain('Moderato');
  });
});

describe('ConsensusStrip (accordo e rischio)', () => {
  it('69/100 = Media, rischio nessuno + anomalia senza contraddizione', () => {
    const html = renderToString(React.createElement(ConsensusStrip, {
      confidence: { score: 69, label: 'Media' },
      current: { tempStdDev: 1.9 },
      sourceCount: 33,
      decision: { model_agreement: 'medium', severe_weather_risk: 'none', anomaly: true },
      onOpen: () => {},
    }));
    expect(html).toContain('Media');
    expect(html).toContain('69/100');
    expect(html).toContain('Rischio meteo severo');
    expect(html).toContain('senza rischio severo');
    expect(html).not.toContain('Nessuno · anomalia rilevata');
    expect(html).not.toContain('Moderata');
  });
});


import { SectionErrorBoundary } from './ErrorBoundary';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

describe('SectionErrorBoundary (crash allo scorrimento)', () => {
  it('un errore nella sezione mappa non uccide il resto della pagina', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const Boom = () => { throw new Error('chunk mappa non caricato'); };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const origError = console.error;
    console.error = () => {};
    try {
      await act(async () => {
        root.render(
          React.createElement('div', null,
            React.createElement('p', null, 'Home visibile'),
            React.createElement(SectionErrorBoundary, { name: 'mappa' }, React.createElement(Boom)),
          )
        );
      });
    } finally {
      console.error = origError;
    }
    expect(container.textContent).toContain('Home visibile');
    expect(container.textContent).toContain('Sezione mappa non disponibile');
    expect(container.textContent).toContain('Riprova');
    expect(container.textContent).not.toContain('Qualcosa è andato storto');
    await act(async () => { root.unmount(); });
    container.remove();
  });
});
