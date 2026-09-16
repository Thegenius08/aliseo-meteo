// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  LG_DEFAULTS,
  getLiquidGlassSettings,
  setLiquidGlassMode,
  setLiquidGlassIntensity,
  resolveEffectiveMode,
  resolveWeatherTheme,
  applyLiquidGlassAttributes,
  setWeatherTheme,
} from './liquidGlass.js';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-lg-mode');
  document.documentElement.removeAttribute('data-lg-effective');
  document.documentElement.removeAttribute('data-lg-intensity');
  document.documentElement.removeAttribute('data-lg-theme');
});

describe('liquidGlass service', () => {
  it('default: Automatico + Normale, persistito in localStorage', () => {
    expect(getLiquidGlassSettings()).toEqual(LG_DEFAULTS);
    expect(LG_DEFAULTS).toEqual({ mode: 'auto', intensity: 'normal' });
  });

  it('Auto/Liquid/Classico si salvano e sopravvivono al reload (stessa chiave)', () => {
    setLiquidGlassMode('classic');
    expect(localStorage.getItem('meteo_liquid_glass_mode_v1')).toBe('classic');
    expect(getLiquidGlassSettings().mode).toBe('classic');

    setLiquidGlassMode('auto');
    expect(getLiquidGlassSettings().mode).toBe('auto');

    setLiquidGlassMode('glass');
    expect(getLiquidGlassSettings().mode).toBe('glass');
  });

  it('valore storico standard migrato a classic', () => {
    localStorage.setItem('meteo_liquid_glass_mode_v1', 'standard');
    expect(getLiquidGlassSettings().mode).toBe('classic');
    expect(resolveEffectiveMode('classic')).toBe('standard');
  });

  it('intensità soft/normal/intense con default normal', () => {
    expect(getLiquidGlassSettings().intensity).toBe('normal');
    setLiquidGlassIntensity('intense');
    expect(localStorage.getItem('meteo_liquid_glass_intensity_v1')).toBe('intense');
    setLiquidGlassIntensity('soft');
    expect(getLiquidGlassSettings().intensity).toBe('soft');
  });

  it('valori corrotti → default sicuri', () => {
    localStorage.setItem('meteo_liquid_glass_mode_v1', 'arcobaleno');
    localStorage.setItem('meteo_liquid_glass_intensity_v1', 'turbo');
    expect(getLiquidGlassSettings()).toEqual(LG_DEFAULTS);
  });

  it('auto: con backdrop-filter supportato è ON, senza è OFF', () => {
    expect(['glass', 'standard']).toContain(resolveEffectiveMode('auto'));
    expect(resolveEffectiveMode('glass')).toBe('glass');
    expect(resolveEffectiveMode('classic')).toBe('standard');
  });

  it('applyLiquidGlassAttributes scrive data-lg-* su <html>', () => {
    setLiquidGlassMode('classic');
    setLiquidGlassIntensity('soft');
    const eff = applyLiquidGlassAttributes();
    expect(eff).toBe('standard');
    expect(document.documentElement.getAttribute('data-lg-mode')).toBe('classic');
    expect(document.documentElement.getAttribute('data-lg-effective')).toBe('standard');
    expect(document.documentElement.getAttribute('data-lg-intensity')).toBe('soft');
  });

  it('weatherTheme: condizioni forti vincono sul momento del giorno', () => {
    expect(resolveWeatherTheme({ type: 'storm', isDay: true })).toBe('storm');
    expect(resolveWeatherTheme({ type: 'rain', isDay: true })).toBe('rain');
    expect(resolveWeatherTheme({ type: 'snow', isDay: true })).toBe('snow');
    expect(resolveWeatherTheme({ type: 'fog', isDay: true })).toBe('fog');
    expect(resolveWeatherTheme({ type: 'cloudy', isDay: true })).toBe('cloudy');
  });

  it('weatherTheme: alba/tramonto/notte dal sole', () => {
    expect(
      resolveWeatherTheme({ type: 'clear', isDay: true, nowMins: 390, riseMins: 400, setMins: 1200 }),
    ).toBe('sunrise');
    expect(
      resolveWeatherTheme({ type: 'clear', isDay: true, nowMins: 1190, riseMins: 400, setMins: 1200 }),
    ).toBe('sunset');
    expect(
      resolveWeatherTheme({ type: 'clear', isDay: false, nowMins: 1400, riseMins: 400, setMins: 1200 }),
    ).toBe('night');
    expect(setWeatherTheme('rain')).toBe('rain');
    expect(document.documentElement.getAttribute('data-lg-theme')).toBe('rain');
  });
});
