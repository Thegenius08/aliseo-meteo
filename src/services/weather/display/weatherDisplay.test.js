import { describe, it, expect } from 'vitest';
import {
  wallMinutes,
  isDayAtWall,
  fallbackDayFromWall,
  timePhaseAt,
  backgroundClassFor,
  resolveWeatherDisplay,
  validateDisplay,
  shouldShowJevBadge,
} from './weatherDisplay.js';

const RISE = '2026-09-23T06:30';
const SET = '2026-09-23T19:45';
const at = (hhmm) => `2026-09-23T${hhmm}`;

function expectCoherent(display) {
  expect(validateDisplay(display)).toEqual([]);
  return display;
}

describe('weatherDisplay (fonte di verita unica)', () => {
  it('1. giorno + sereno', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 0, time: at('13:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(true);
    expect(d.icon).toBe('Sun');
    expect(d.label).toMatch(/Sereno/);
    expect(d.background).toBe('bg-weather-sunny');
    expect(d.effects.rain).toBe(false);
  });

  it('2. notte + sereno', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 0, time: at('23:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.icon).toBe('Moon');
    expect(d.background).toBe('bg-weather-clear-night');
  });

  it('3. giorno + nuvoloso', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 3, time: at('10:00'), sunrise: RISE, sunset: SET }));
    expect(d.icon).toBe('Cloud');
    expect(d.background).toBe('bg-weather-cloudy');
    expect(d.isCloudy).toBe(true);
  });

  it('4. notte + nuvoloso', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 3, time: at('22:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.icon).toBe('Cloud');
    expect(d.background).toBe('bg-weather-cloudy');
  });

  it('4b. notte + parzialmente nuvoloso: luna con nubi, sfondo notturno', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 2, time: at('22:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.icon).toBe('CloudMoon');
    expect(d.background).toBe('bg-weather-clear-night');
  });

  it('5. giorno + pioggia', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 63, time: at('15:00'), sunrise: RISE, sunset: SET }));
    expect(d.isRain).toBe(true);
    expect(d.effects.rain).toBe(true);
    expect(d.background).toBe('bg-weather-rainy');
    expect(d.icon).not.toBe('Sun');
  });

  it('6. notte + pioggia', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 61, time: at('02:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.icon).toBe('CloudRain');
    expect(d.background).toBe('bg-weather-rainy');
    expect(d.label).toMatch(/Pioggia/);
  });

  it('7. giorno + temporale', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 95, time: at('16:00'), sunrise: RISE, sunset: SET }));
    expect(d.isStorm).toBe(true);
    expect(d.effects.storm).toBe(true);
    expect(d.background).toBe('bg-weather-stormy');
  });

  it('8. notte + temporale', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 99, time: at('03:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.background).toBe('bg-weather-stormy');
    expect(d.icon).toBe('CloudHail');
  });

  it('9. giorno + neve', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 73, time: at('11:00'), sunrise: RISE, sunset: SET }));
    expect(d.isSnow).toBe(true);
    expect(d.effects.snow).toBe(true);
    expect(d.background).toBe('bg-weather-snowy');
  });

  it('10. notte + neve', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 71, time: at('01:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.background).toBe('bg-weather-snowy');
  });

  it('11. nebbia di giorno', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 45, time: at('09:00'), sunrise: RISE, sunset: SET }));
    expect(d.isFog).toBe(true);
    expect(d.icon).toBe('CloudFog');
    expect(d.background).toBe('bg-weather-foggy');
  });

  it('12. nebbia di notte', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 48, time: at('04:00'), sunrise: RISE, sunset: SET }));
    expect(d.isDay).toBe(false);
    expect(d.background).toBe('bg-weather-foggy');
  });

  it('13. alba', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 1, time: at('06:40'), sunrise: RISE, sunset: SET }));
    expect(d.timePhase).toBe('sunrise');
    expect(d.background).toBe('bg-weather-sunrise');
  });

  it('14. tramonto', () => {
    const d = expectCoherent(resolveWeatherDisplay({ code: 1, time: at('19:30'), sunrise: RISE, sunset: SET }));
    expect(d.timePhase).toBe('sunset');
    expect(d.background).toBe('bg-weather-sunset');
  });

  it('15. cambio giorno/notte nelle ore: stessa code, icone diverse ma coerenti', () => {
    const hours = ['17:00', '18:30', '19:00', '20:30', '22:00'].map((h) =>
      resolveWeatherDisplay({ code: 2, time: at(h), sunrise: RISE, sunset: SET }));
    for (const d of hours) expect(validateDisplay(d)).toEqual([]);
    expect(hours[0].isDay).toBe(true);
    expect(hours[hours.length - 1].isDay).toBe(false);
    // mai sole di notte, mai luna di giorno pieno per code sereno
    const nightOnes = hours.filter((d) => d.isNight);
    expect(nightOnes.length).toBeGreaterThan(0);
    for (const d of nightOnes) expect(['Sun', 'SunDim', 'CloudSun']).not.toContain(d.icon);
  });

  it('timezone/device indipendente: stringhe wall-clock, mai getHours del device', () => {
    // 02:00 locali con alba 06:30 = notte, in qualunque fuso sia il telefono
    expect(isDayAtWall(at('02:00'), RISE, SET)).toBe(false);
    expect(isDayAtWall(at('12:00'), RISE, SET)).toBe(true);
    expect(isDayAtWall(at('06:30'), RISE, SET)).toBe(true);
    expect(isDayAtWall(at('19:45'), RISE, SET)).toBe(false);
  });

  it('validazione intercetta stati impossibili', () => {
    expect(validateDisplay({ isNight: true, icon: 'Sun', condition: 'clear', effects: {}, background: 'bg-weather-sunny' }).length).toBeGreaterThan(0);
    expect(validateDisplay({ isNight: false, icon: 'Sun', condition: 'clear', effects: {}, background: 'bg-weather-clear-night', timePhase: 'day' }).length).toBeGreaterThan(0);
    expect(validateDisplay({ isNight: false, icon: 'CloudRain', condition: 'rain', isRain: true, effects: { rain: true }, background: 'bg-weather-rainy', timePhase: 'day' })).toEqual([]);
  });

  it('badge JEV solo con applied=true reale', () => {
    expect(shouldShowJevBadge({ diagnostics: { jev: { applied: true } } })).toBe(true);
    expect(shouldShowJevBadge({ diagnostics: { jev: { applied: false, reason: 'skipped_simple_stable' } } })).toBe(false);
    expect(shouldShowJevBadge({ diagnostics: { jev: null } })).toBe(false);
    expect(shouldShowJevBadge(null)).toBe(false);
    expect(shouldShowJevBadge(undefined)).toBe(false);
  });

  it('timePhaseAt copre dusk e unknown', () => {
    expect(timePhaseAt(300, 390, 1185)).toBe('night');
    expect(timePhaseAt(380, 390, 1185)).toBe('sunrise');
    expect(timePhaseAt(700, 390, 1185)).toBe('day');
    expect(timePhaseAt(1180, 390, 1185)).toBe('sunset');
    expect(timePhaseAt(1250, 390, 1185)).toBe('dusk');
    expect(timePhaseAt(null, 390, 1185)).toBe('unknown');
  });

  it('wallMinutes rifiuta input non validi', () => {
    expect(wallMinutes(null)).toBeNull();
    expect(wallMinutes('2026-09-23')).toBeNull();
    expect(wallMinutes('2026-09-23T25:00')).toBeNull();
    expect(wallMinutes('2026-09-23T09:15')).toBe(555);
  });

  it('backgroundClassFor: forti condizioni vincono sulla fase', () => {
    expect(backgroundClassFor({ condition: 'rain', timePhase: 'night', isDay: false })).toBe('bg-weather-rainy');
    expect(backgroundClassFor({ condition: 'storm', timePhase: 'day', isDay: true })).toBe('bg-weather-stormy');
  });

  it('senza alba/tramonto: la notte NON mostra il sole (fallback dall\'ora)', () => {
    // Regressione: prima il fallback era sempre "giorno" -> sole di notte.
    const night = expectCoherent(resolveWeatherDisplay({ code: 0, time: at('23:00') }));
    expect(night.isDay).toBe(false);
    expect(night.icon).toBe('Moon');
    const partlyNight = expectCoherent(resolveWeatherDisplay({ code: 2, time: at('23:00') }));
    expect(partlyNight.icon).toBe('CloudMoon');
    const day = expectCoherent(resolveWeatherDisplay({ code: 0, time: at('12:00') }));
    expect(day.isDay).toBe(true);
    expect(day.icon).toBe('Sun');
  });

  it('fallbackDayFromWall: 06-20 = giorno, altrimenti notte', () => {
    expect(fallbackDayFromWall(at('05:59'))).toBe(false);
    expect(fallbackDayFromWall(at('06:00'))).toBe(true);
    expect(fallbackDayFromWall(at('19:59'))).toBe(true);
    expect(fallbackDayFromWall(at('20:00'))).toBe(false);
    expect(fallbackDayFromWall(at('23:00'))).toBe(false);
  });
});
