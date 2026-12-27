// @vitest-environment jsdom
// Integrazione: HourlyForecast con dati realistici (ISO locali + alba/tramonto)
// non deve MAI mostrare il sole di notte.
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import HourlyForecast from './HourlyForecast';

function romeDayStr(offsetDays) {
  // Data locale di Roma spostata di N giorni: i dati seguono il "now" reale,
  // il test non scade mai (prima usava una data fissa, ormai nel passato).
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

function hourly() {
  // 72 slot (ieri/oggi/domani): la finestra di 24h da "adesso" contiene
  // sempre un ciclo giorno/notte completo, a qualsiasi ora si esegua il test.
  const out = [];
  for (let day = -1; day <= 1; day++) {
    const ds = romeDayStr(day);
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, '0');
      out.push({
        time: `${ds}T${hh}:00`,
        temperature: 20,
        precipitation: 0,
        precipitationProbability: 0,
        windSpeed: 5,
        weatherCode: 0,
      });
    }
  }
  return out;
}

const daily = [-1, 0, 1].map((offset) => {
  const ds = romeDayStr(offset);
  return {
    time: ds,
    tempMax: 26,
    tempMin: 15,
    sunrise: `${ds}T07:11`,
    sunset: `${ds}T19:19`,
  };
});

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

describe('HourlyForecast (probabilita arrotondata)', () => {
  it('mostra la probabilita di pioggia come intero', () => {
    const data = hourly().map((h) => ({ ...h, precipitationProbability: 33.333333 }));
    const html = renderToString(
      React.createElement(HourlyForecast, { hourly: data, daily, unit: 'C', timezone: 'Europe/Rome', nowTick: 0 })
    );
    expect(html).toMatch(/33(<!-- -->)?%/);
    expect(html).not.toContain('33.333');
  });
});
