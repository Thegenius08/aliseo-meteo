import { describe, it, expect } from 'vitest';
import { classifyRegime, regimeStability, drySignalHorizonWeight, WEATHER_REGIMES } from './regimeClassifier.js';

describe('classifyRegime', () => {
  it('CLEAR_STABLE con cielo sereno e dryScore alto', () => {
    expect(classifyRegime({ currentState: { dryScore: 0.95, cloudCover: 3 }, forecast0: { cloudCover: 3, precipitation: 0, precipitationProbability: 10 } })).toBe('CLEAR_STABLE');
  });
  it('PARTLY_CLOUDY con poche nuvole', () => {
    expect(classifyRegime({ currentState: { dryScore: 0.6, cloudCover: 30 }, forecast0: { cloudCover: 30, precipitation: 0, precipitationProbability: 10 } })).toBe('PARTLY_CLOUDY');
  });
  it('CONVECTIVE con temporale/CAPE alto', () => {
    expect(classifyRegime({ currentState: { stormSignal: true }, forecast0: { precipitation: 1.5, weatherCode: 95, cape: 1500 } })).toBe('CONVECTIVE');
  });
  it('SNOW, FOG, HEAT, COLD, HIGH_WIND', () => {
    expect(classifyRegime({ forecast0: { snowfall: 0.5 } })).toBe('SNOW');
    expect(classifyRegime({ forecast0: { visibility: 300 } })).toBe('FOG');
    expect(classifyRegime({ forecast0: { temperature: 37 } })).toBe('HEAT');
    expect(classifyRegime({ forecast0: { temperature: -15 } })).toBe('COLD');
    expect(classifyRegime({ currentState: { windGusts: 85 } })).toBe('HIGH_WIND');
  });
  it('FRONTAL con nuvolosita alta, vento e precipitazione', () => {
    expect(classifyRegime({ currentState: { cloudCover: 90, windGusts: 45 }, forecast0: { precipitation: 2 } })).toBe('FRONTAL');
  });
  it('tutti i regimi sono dichiarati', () => {
    expect(WEATHER_REGIMES).toContain('CLEAR_STABLE');
    expect(WEATHER_REGIMES).toContain('TRANSITION');
  });
});

describe('regimeStability', () => {
  it('alta nei casi semplici, bassa nei convettivi', () => {
    expect(regimeStability('CLEAR_STABLE')).toBeGreaterThan(regimeStability('CLOUDY_STABLE'));
    expect(regimeStability('CLOUDY_STABLE')).toBeGreaterThan(regimeStability('CONVECTIVE'));
  });
});

describe('drySignalHorizonWeight', () => {
  it('forte a breve, debole oltre i giorni', () => {
    expect(drySignalHorizonWeight(1)).toBeGreaterThan(drySignalHorizonWeight(24));
    expect(drySignalHorizonWeight(24)).toBeGreaterThan(drySignalHorizonWeight(100));
    expect(drySignalHorizonWeight(200)).toBeLessThan(0.2);
  });
});
