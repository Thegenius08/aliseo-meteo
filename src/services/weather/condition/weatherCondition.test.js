import { describe, it, expect } from 'vitest';
import { classifyWeatherCondition } from './weatherCondition.js';
import { resolveWeatherDisplay, validateDisplay } from '../display/weatherDisplay.js';

const base = { weatherCode: 0, isDay: true };

describe('classifyWeatherCondition — incoerenze alla radice', () => {
  it('cielo sereno, probabilità bassa -> sereno (non pioggia)', () => {
    const c = classifyWeatherCondition({ ...base, precipitation: 0, precipitationProbability: 10, cloudCover: 5, temperature: 22 });
    expect(c.type).toBe('clear');
    expect(c.label).toMatch(/Sereno/);
    expect(c.precipType).toBe(null);
  });

  it('probabilità ALTA ma quantità nulla -> NON dichiara pioggia', () => {
    const c = classifyWeatherCondition({ ...base, weatherCode: 3, precipitation: 0, precipitationProbability: 80, cloudCover: 90, temperature: 18 });
    expect(c.type).not.toBe('rain');
    expect(c.type).not.toBe('storm');
    expect(c.possiblePrecip).toBe(true);
    expect(c.label).toMatch(/possibili piogge/i);
  });

  it('codice "sereno" ma quantità di pioggia reale -> pioggia (vince la misura)', () => {
    const c = classifyWeatherCondition({ ...base, weatherCode: 0, precipitation: 3, precipitationProbability: 90, cloudCover: 95, temperature: 15 });
    expect(c.type).toBe('rain');
    expect(c.precipAmount).toBe(3);
  });

  it('codice pioggia ma quantità nulla e probabilità bassa -> asciutto coerente', () => {
    const c = classifyWeatherCondition({ ...base, weatherCode: 61, precipitation: 0, precipitationProbability: 20, cloudCover: 70, temperature: 12 });
    expect(c.type).not.toBe('rain');
    expect(c.possiblePrecip).toBe(false);
  });

  it('pioggia debole vs intensa (intensità + icona)', () => {
    const light = classifyWeatherCondition({ ...base, weatherCode: 61, precipitation: 1, cloudCover: 90, temperature: 14 });
    const heavy = classifyWeatherCondition({ ...base, weatherCode: 65, precipitation: 12, cloudCover: 95, temperature: 14 });
    expect(light.intensity).toBe('light');
    expect(heavy.intensity).toBe('heavy');
    expect(light.icon).toBe('CloudRain');
    expect(heavy.icon).toBe('CloudRainWind');
    expect(heavy.label).toMatch(/intensa/i);
  });

  it('temporale solo con codice temporalesco (o CAPE alto + pioggia)', () => {
    expect(classifyWeatherCondition({ ...base, weatherCode: 95, precipitation: 5, temperature: 20 }).type).toBe('storm');
    expect(classifyWeatherCondition({ ...base, weatherCode: 51, precipitation: 0.4, temperature: 20 }).type).toBe('rain');
    const cape = classifyWeatherCondition({ ...base, weatherCode: 80, precipitation: 4, precipitationProbability: 70, cape: 2000, temperature: 25 });
    expect(cape.type).toBe('storm');
  });

  it('neve, mista e pioggia con temperatura vicina a zero', () => {
    expect(classifyWeatherCondition({ ...base, precipitation: 1, snowfall: 2, temperature: -1 }).type).toBe('snow');
    expect(classifyWeatherCondition({ ...base, precipitation: 1, temperature: -2 }).type).toBe('snow');
    const mixed = classifyWeatherCondition({ ...base, precipitation: 1, temperature: 1.5 });
    expect(mixed.precipType).toBe('mixed');
    expect(mixed.type).toBe('rain'); // canvas pioggia, ma tipologia mista
    const mild = classifyWeatherCondition({ ...base, precipitation: 1, temperature: 6 });
    expect(mild.type).toBe('rain');
  });

  it('copertura alta senza precipitazione -> nuvoloso, mai pioggia', () => {
    const overcast = classifyWeatherCondition({ ...base, precipitation: 0, precipitationProbability: 15, cloudCover: 95, temperature: 16 });
    expect(overcast.type).toBe('cloudy');
    expect(overcast.label).toMatch(/Coperto|Nuvoloso/);
    const partly = classifyWeatherCondition({ ...base, precipitation: 0, precipitationProbability: 10, cloudCover: 45, temperature: 18 });
    expect(partly.type).toBe('partly-cloudy');
  });

  it('nebbia solo con codice nebbia e senza precipitazione', () => {
    expect(classifyWeatherCondition({ ...base, weatherCode: 45, precipitation: 0, cloudCover: 95, temperature: 8 }).type).toBe('fog');
  });

  it('giorno/notte non altera la condizione effettiva', () => {
    const day = classifyWeatherCondition({ weatherCode: 0, precipitation: 0, cloudCover: 5, temperature: 20, isDay: true });
    const night = classifyWeatherCondition({ weatherCode: 0, precipitation: 0, cloudCover: 5, temperature: 14, isDay: false });
    expect(day.type).toBe(night.type);
    expect(day.icon).toBe('Sun');
    expect(night.icon).toBe('Moon');
  });

  it('senza campi fisici usa la classificazione del provider (codice)', () => {
    const c = classifyWeatherCondition({ weatherCode: 63, isDay: true });
    expect(c.source).toBe('code');
    expect(c.type).toBe('rain');
  });

  it('deterministico: stesso input -> stesso output', () => {
    const input = { weatherCode: 80, precipitation: 3, precipitationProbability: 70, cloudCover: 80, temperature: 24, isDay: true };
    expect(classifyWeatherCondition(input)).toEqual(classifyWeatherCondition({ ...input }));
  });
});

describe('resolveWeatherDisplay — coerenza icona/testo/animazione', () => {
  it('un codice sereno con pioggia misurata non mostra sole', () => {
    const d = resolveWeatherDisplay({ code: 0, isDay: true, precipitation: 4, precipitationProbability: 90, cloudCover: 95, temperature: 15 });
    expect(d.condition).toBe('rain');
    expect(d.effects.rain).toBe(true);
    expect(d.effects.storm).toBe(false);
    expect(d.icon).not.toBe('Sun');
    expect(validateDisplay(d)).toEqual([]);
  });

  it('probabilità alta senza quantità non attiva l’animazione pioggia', () => {
    const d = resolveWeatherDisplay({ code: 61, isDay: true, precipitation: 0, precipitationProbability: 85, cloudCover: 90, temperature: 17 });
    expect(d.condition).not.toBe('rain');
    expect(d.effects.rain).toBe(false);
    expect(validateDisplay(d)).toEqual([]);
  });
});

describe('proprietà: coerenza globale su combinazioni di input', () => {
  it('descrizione/icona/effetti non sono mai in contraddizione', () => {
    const codes = [0, 1, 2, 3, 45, 51, 61, 63, 65, 71, 73, 75, 80, 82, 95, 99];
    const amounts = [null, 0, 0.3, 3, 12];
    const clouds = [null, 5, 45, 80, 100];
    const temps = [null, -5, 0, 1.5, 12, 25];
    let checked = 0;
    for (const code of codes) {
      for (const precip of amounts) {
        for (const cloud of clouds) {
          for (const temp of temps) {
            for (const isDay of [true, false]) {
              const d = resolveWeatherDisplay({
                code, isDay, precipitation: precip, precipitationProbability: 50,
                cloudCover: cloud, temperature: temp,
              });
              // Nessuna violazione di stato impossibile.
              expect(validateDisplay(d)).toEqual([]);
              // Effetti allineati al tipo canonico.
              expect(d.effects.rain).toBe(d.condition === 'rain' || d.condition === 'storm');
              expect(d.effects.snow).toBe(d.condition === 'snow');
              expect(d.effects.storm).toBe(d.condition === 'storm');
              // Di notte nessuna icona diurna.
              if (d.isNight) expect(['Sun', 'SunDim', 'CloudSun']).not.toContain(d.icon);
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
