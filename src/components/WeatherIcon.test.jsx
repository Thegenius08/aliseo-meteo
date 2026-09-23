// @vitest-environment jsdom
// Blocca a livello COMPONENTE le regole icona richieste:
// mai sole di notte, mai luna di giorno, mai animazioni/colori del sole
// sulle nuvole. Usa display reale (alba 06:30 / tramonto 19:45 locali).
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import WeatherIcon from './WeatherIcon';
import { resolveWeatherDisplay } from '../services/weather/display/weatherDisplay';

const RISE = '2026-09-23T06:30';
const SET = '2026-09-23T19:45';
const at = (hhmm) => `2026-09-23T${hhmm}`;

function html(code, time) {
  const display = resolveWeatherDisplay({ code, time: at(time), sunrise: RISE, sunset: SET });
  return renderToString(React.createElement(WeatherIcon, { display }));
}

describe('WeatherIcon (condizione + giorno/notte, mai incoerenti)', () => {
  it('sereno alle 02:00 → luna (mai sole, mai ambra)', () => {
    const h = html(0, '02:00');
    expect(h).toContain('text-indigo-300');
    expect(h).not.toContain('text-amber-400');
    expect(h).not.toContain('animate-spin-slow');
  });

  it('sereno alle 14:00 → sole', () => {
    const h = html(0, '14:00');
    expect(h).toContain('text-amber-400');
    expect(h).toContain('animate-spin-slow');
  });

  it('poco nuvoloso alle 23:00 → luna + nuvole (mai sole, mai ambra)', () => {
    const h = html(2, '23:00');
    expect(h).toContain('text-slate-300');
    expect(h).not.toContain('text-amber-300');
    expect(h).not.toContain('animate-spin-slow');
  });

  it('poco nuvoloso alle 11:00 → sole + nuvole', () => {
    const h = html(2, '11:00');
    expect(h).toContain('text-amber-300');
    expect(h).not.toContain('animate-spin-slow');
  });

  it('nuvoloso di notte e di giorno → nuvole neutre, mai gialle, mai sole', () => {
    for (const t of ['01:00', '13:00']) {
      const h = html(3, t);
      expect(h).toContain('text-slate-300');
      expect(h).not.toContain('text-amber-400');
      expect(h).not.toContain('animate-spin-slow');
    }
  });

  it('pioggia di notte → variante notturna, pioggia di giorno → diurna', () => {
    const night = html(61, '03:00');
    expect(night).toContain('text-sky-400');
    expect(night).not.toContain('text-amber-400');
    expect(night).not.toContain('animate-spin-slow');
    const day = html(63, '16:00');
    expect(day).toContain('text-sky-400');
    expect(day).not.toContain('text-amber-400');
  });

  it('temporale e neve: mai colori del sole, mai rotazione sole', () => {
    for (const [code, time, color] of [[95, '20:00', 'text-purple-400'], [95, '10:00', 'text-purple-400'], [73, '22:00', 'text-cyan-200']]) {
      const h = html(code, time);
      expect(h).toContain(color);
      expect(h).not.toContain('animate-spin-slow');
    }
  });
});
