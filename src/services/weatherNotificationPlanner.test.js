import { describe, it, expect } from 'vitest';
import { planWeatherNotifications, wallToAbsoluteIso, DEFAULT_NOTIF_PREFS } from './weatherNotificationPlanner.js';

const NOW = Date.parse('2026-09-20T12:00:00Z');
const at = (hhmm) => `2026-09-20T${hhmm}`;

function hour(time, extra = {}) {
  return {
    time,
    temperature: 15,
    precipitation: 0,
    precipitationProbability: 0,
    windSpeed: 10,
    windGusts: 20,
    weatherCode: 1,
    ...extra,
  };
}

function plan(hourly, prefsOverride = {}) {
  return planWeatherNotifications({
    weatherData: { hourly },
    prefs: { ...DEFAULT_NOTIF_PREFS, enabled: true, ...prefsOverride },
    nowMs: NOW,
    timezone: 'UTC',
    locationKey: 'roma',
  });
}

describe('wallToAbsoluteIso', () => {
  it('converte l’ora locale della località in istante assoluto (UTC)', () => {
    expect(wallToAbsoluteIso('2026-09-20T13:00', 'UTC')).toBe('2026-09-20T13:00:00.000Z');
  });

  it('tiene conto dell’offset del fuso', () => {
    // Europe/Rome il 20/09 è CEST (UTC+2): 13:00 locali = 11:00Z.
    expect(wallToAbsoluteIso('2026-09-20T13:00', 'Europe/Rome')).toBe('2026-09-20T11:00:00.000Z');
  });
});

describe('planWeatherNotifications', () => {
  it('senza dati non produce eventi', () => {
    expect(plan([])).toEqual([]);
  });

  it('con la funzione disattivata non produce eventi', () => {
    const events = planWeatherNotifications({
      weatherData: { hourly: [hour(at('14:00'), { precipitationProbability: 90 })] },
      prefs: { ...DEFAULT_NOTIF_PREFS, enabled: false },
      nowMs: NOW, timezone: 'UTC', locationKey: 'roma',
    });
    expect(events).toEqual([]);
  });

  it('pioggia in arrivo: un solo evento, con orario corretto', () => {
    const events = plan([
      hour(at('12:30')), // passato/non futuro utile? è dopo NOW ma < +5min? no, +30min
      hour(at('14:00'), { precipitationProbability: 80 }),
      hour(at('15:00'), { precipitationProbability: 85 }),
    ]);
    const rain = events.filter((e) => e.category === 'rain');
    expect(rain).toHaveLength(1);
    expect(rain[0].triggerAt).toBe('2026-09-20T14:00:00.000Z');
    expect(rain[0].id).toBe('aliseo.rain.roma.2026092014');
    expect(rain[0].title).toMatch(/Pioggia/);
  });

  it('pioggia intensa quando l’accumulo supera la soglia', () => {
    const events = plan([hour(at('16:00'), { precipitation: 8 })]);
    expect(events.some((e) => e.category === 'heavyRain')).toBe(true);
  });

  it('temporale quando il weatherCode indica attività elettrica', () => {
    const events = plan([hour(at('17:00'), { weatherCode: 95 })]);
    expect(events.some((e) => e.category === 'storm')).toBe(true);
  });

  it('vento forte oltre la soglia di raffica', () => {
    const events = plan([hour(at('18:00'), { windGusts: 80 })]);
    const wind = events.find((e) => e.category === 'wind');
    expect(wind).toBeTruthy();
    expect(wind.body).toMatch(/80 km\/h/);
  });

  it('gelo quando la temperatura scende sotto la soglia', () => {
    const events = plan([hour(at('23:00'), { temperature: -3 })]);
    expect(events.some((e) => e.category === 'frost')).toBe(true);
  });

  it('rispetta le categorie disattivate', () => {
    const events = plan(
      [hour(at('14:00'), { precipitationProbability: 90 })],
      { categories: { rain: false, heavyRain: false, storm: true, wind: true, frost: true } },
    );
    expect(events.some((e) => e.category === 'rain')).toBe(false);
  });

  it('ignora le ore nel passato', () => {
    const events = plan([hour(at('09:00'), { precipitationProbability: 90 })]);
    expect(events).toEqual([]);
  });

  it('non crea avvisi per dati insufficienti (campi mancanti)', () => {
    const events = plan([{ time: at('14:00') }]); // nessun valore numerico
    expect(events).toEqual([]);
  });

  it('rispetta le ore di silenzio', () => {
    const events = plan(
      [hour(at('23:00'), { precipitation: 8 })],
      { quietHours: { enabled: true, start: 22, end: 7 } },
    );
    expect(events).toEqual([]);
  });

  it('gli id sono deterministici (nessun duplicato al ri-scheduling)', () => {
    const a = plan([hour(at('14:00'), { precipitationProbability: 80 })]);
    const b = plan([hour(at('14:00'), { precipitationProbability: 80 })]);
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
  });
});
