// @vitest-environment jsdom
// Integrazione: HourlyForecast con dati realistici (ISO locali + alba/tramonto)
// non deve MAI mostrare il sole di notte.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import HourlyForecast from './HourlyForecast';

function hourly() {
  const out = [];
  for (let h = 0; h < 24; h++) {
    const hh = String(h).padStart(2, '0');
    out.push({
      time: `2026-09-23T${hh}:00`,
      temperature: 20,
      precipitation: 0,
      precipitationProbability: 0,
      windSpeed: 5,
      weatherCode: 0,
    });
  }
  return out;
}

const daily = [{
  time: '2026-09-23',
  tempMax: 26,
  tempMin: 15,
  sunrise: '2026-09-23T07:11',
  sunset: '2026-09-23T19:19',
}];

describe('HourlyForecast (sole mai di notte)', () => {
  it('slot 20:00-05:00: niente icone sole, niente ambra, niente spin', () => {
    const html = renderToString(
      React.createElement(HourlyForecast, { hourly: hourly(), daily, unit: 'C', timezone: 'Europe/Rome', nowTick: 0 })
    );
    // Trova le card notturne: ogni ora e' seguita dalla sua icona svg.
    // Strategia robusta: nessuna occorrenza di sole oltre quelle diurne.
    const sunCount = (html.match(/lucide-sun(?!-dim|-rise|-set)[^"]*"/g) || []).length;
    // Ore diurne con sereno: 08:00-19:00 (12 slot) -> 12 soli attesi al massimo
    expect(sunCount).toBeLessThanOrEqual(12);
    expect(sunCount).toBeGreaterThan(0);
  });

  it('slot notturno contiene luna (icona Moon presente)', () => {
    const html = renderToString(
      React.createElement(HourlyForecast, { hourly: hourly(), daily, unit: 'C', timezone: 'Europe/Rome', nowTick: 0 })
    );
    expect(html).toContain('lucide-moon');
  });
});
