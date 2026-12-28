// @vitest-environment jsdom
// Regressioni batch notturno 28 dic 2026 (M1-M8, U1-U9): niente valori
// inventati senza dato, conteggi reali, guard NaN, QC range.
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import ConsensusGauge from './ConsensusGauge';
import ConsensusSheet from './sheets/ConsensusSheet';
import WeatherDetails from './WeatherDetails';
import PrecipNowcast from './PrecipNowcast';
import ModelComparison from './ModelComparison';
import CurrentWeather from './CurrentWeather';
import Footer from './Footer';
import { processMultiModelPayload, weightedMean, computeWeatherCodeConsensus, computeConfidenceScore } from '../services/statisticalEngine';
import { fetchMultiModelForecast, isValidLocation } from '../services/weatherApi';
import { adaptForecast } from '../services/weather/adapter/forecastAdapter';
import { synthesizeDerivedItalian } from '../services/weather/normalization/synthesizeItalian';
import { formatSourceCount, resolveSourceCount } from '../services/sources';
import { distanceKm } from '../services/weather/weighting/geographicWeights';
import { uncertaintyFor } from '../services/uncertainty';
import { formatTemp, formatWind, formatPrecipitation, formatHour, formatDecimalIt, getWindDirection, getUVDescription, getAQIDescription } from '../utils/formatters';
import { resolveWeatherDisplay } from '../services/weather/display/weatherDisplay';

afterEach(() => vi.restoreAllMocks());

describe('motore M1-M8', () => {
  it('M1 fetchMultiModelForecast passa location con country_code', async () => {
    const payload = { hourly: { time: ['2026-01-01T12:00'], temperature_2m_ecmwf_ifs025: [20] }, daily: { time: [] }, current: { time: '2026-01-01T12:00' } };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => JSON.stringify(payload) })));
    const out = await fetchMultiModelForecast(-33.86, 151.21, 'Australia/Sydney', { country_code: 'AU' });
    expect(out.current.temperature).toBe(20);
    expect(fetch).toHaveBeenCalled();
  });
  it('M2 payload vuoto: current null, confidence 0, niente mezzanotte', () => {
    const out = processMultiModelPayload({ hourly: { time: ['2026-01-01T00:00'] }, daily: { time: [] } });
    expect(out.current.humidity).toBeNull();
    expect(out.current.pressureMsl).toBeNull();
    expect(out.current.cloudCover).toBeNull();
    expect(out.current.windDirection).toBeNull();
    expect(out.current.confidence.score).toBe(0);
    expect(out.current.time).toBeNull();
    expect(out.current.tempStdDev).toBeNull();
  });
  it('M3 adapter unione date + fallback legacy aggregati null/parziale', () => {
    const consensus = { current: {}, hourly: [{ time: '2026-01-01T00:00', temperature: 10, precipitation: null }],
      daily: [1,2,3].map((d) => ({ time: `2026-01-0${d}T00:00`, tempMax: 15, tempMin: 5, precipitationSum: 9, precipitationProbabilityMax: 80 })) };
    const advanced = { hourly: [{ time: '2026-01-01T00:00', temperature: 11, precipitation: 1 }], confidence: { score: 80 }, diagnostics: {} };
    const out = adaptForecast({ consensus, advanced });
    expect(out.daily).toHaveLength(3);
    expect(out.daily[0].precipitationSum).toBe(9); // parziale non sovrascrive completo
    expect(out.daily[2].precipitationSum).toBe(9);
  });
  it('M4 adapter duplicati DST per occorrenza, niente fallback indice', () => {
    const consensus = { current: {}, daily: [], hourly: [
      { time: '2026-10-25T02:00', temperature: 1 }, { time: '2026-10-25T02:00', temperature: 2 }, { time: '2026-10-25T03:00', temperature: 3 }] };
    const advanced = { confidence: { score: 80 }, diagnostics: {}, hourly: [
      { time: '2026-10-25T02:00', temperature: 10 }, { time: '2026-10-25T02:00', temperature: 20 }] };
    const out = adaptForecast({ consensus, advanced });
    expect(out.hourly.map((h) => h.temperature)).toEqual([10, 20, 3]);
  });
  it('M5 QC clamp legacy+adapter', () => {
    const out = processMultiModelPayload({
      hourly: { time: ['2026-01-01T12:00'], temperature_2m_ecmwf_ifs025: [20], precipitation_probability_ecmwf_ifs025: [150], cloud_cover_ecmwf_ifs025: [140], wind_speed_10m_ecmwf_ifs025: [-5], precipitation_ecmwf_ifs025: [-2] },
      daily: { time: ['2026-01-01'], temperature_2m_max_ecmwf_ifs025: [5], temperature_2m_min_ecmwf_ifs025: [10], precipitation_probability_max_ecmwf_ifs025: [150], wind_speed_10m_max_ecmwf_ifs025: [-3], precipitation_sum_ecmwf_ifs025: [-1] },
      current: { time: '2026-01-01T12:00' } });
    expect(out.hourly[0].precipitationProbability).toBeLessThanOrEqual(100);
    expect(out.hourly[0].cloudCover).toBe(100);
    expect(out.hourly[0].windSpeed).toBe(0);
    expect(out.daily[0].tempMax).toBeGreaterThanOrEqual(out.daily[0].tempMin);
    expect(out.daily[0].precipitationProbabilityMax).toBe(100);
    const ad = adaptForecast({ consensus: { current: {}, hourly: [{ time: '2026-01-01T00:00' }], daily: [] },
      advanced: { confidence: { score: 150 }, diagnostics: {}, hourly: [{ time: '2026-01-01T00:00', precipitationProbability: 150, cloudCover: -5, windSpeed: -1, confidence: 150 }] } });
    expect(ad.hourly[0].precipitationProbability).toBe(100);
    expect(ad.hourly[0].cloudCover).toBe(0);
    expect(ad.hourly[0].confidence).toBe(100);
    expect(ad.current.confidence.score).toBe(100);
  });
  it('M6 direzione vento circolare 350+10 -> ~0', () => {
    const sources = {
      icon_eu: { values: { windDirection: [350], temperature: [10] }, hasAny: true },
      ecmwf_ifs025: { values: { windDirection: [10], temperature: [10] }, hasAny: true },
    };
    synthesizeDerivedItalian(sources);
    const dir = sources.treb_meteo.values.windDirection[0];
    expect(Math.min(dir, 360 - dir)).toBeLessThan(5);
  });
  it('M7 pesi 0/negativi/NaN esclusi, confidence NaN sicura, fonti 0/NaN', () => {
    expect(weightedMean([{ value: 10, weight: 0 }, { value: 20, weight: 1 }])).toBe(20);
    expect(weightedMean([{ value: 10, weight: -1 }, { value: 20, weight: NaN }])).toBe(0);
    expect(computeWeatherCodeConsensus([{ code: 0, weight: 0 }, { code: 61, weight: 1 }])).toBe(61);
    expect(computeConfidenceScore(NaN, NaN, 5).score).toBeLessThanOrEqual(100);
    expect(computeConfidenceScore(0, 0, 0).score).toBe(0);
    expect(formatSourceCount(0)).toBe('0 fonti');
    expect(formatSourceCount(1)).toBe('1 fonte');
    expect(resolveSourceCount({ current: { models: { ecmwf_ifs025: { temperature: NaN } } } })).toBe(0);
    expect(uncertaintyFor(NaN)).toBeNull();
  });
  it('M8 antimeridiano + isValidLocation', () => {
    expect(distanceKm(0, 179, 0, -179)).toBeLessThan(300);
    expect(isValidLocation({ name: 'X', latitude: 999, longitude: 0 })).toBe(false);
    expect(isValidLocation({ name: 'X', latitude: NaN, longitude: 0 })).toBe(false);
    expect(isValidLocation({ name: 'X', latitude: 45, longitude: 181 })).toBe(false);
    expect(isValidLocation({ name: 'X', latitude: 45, longitude: 9 })).toBe(true);
  });
});

describe('UI U1-U9', () => {
  it('U1 gauge senza score: niente 94%', () => {
    const html = renderToString(<ConsensusGauge confidence={null} stdDev={null} sourceCount={0} />);
    expect(html).not.toContain('94%');
    expect(html).toContain('Dato non disponibile');
    expect(html).not.toContain('±null');
  });
  it('U1 WeatherDetails senza dati: niente default inventati, PM /m³', () => {
    const html = renderToString(<WeatherDetails current={{}} daily={[{}]} airQuality={{ pm2_5: 5, pm10: null }} />);
    for (const bad of ['06:20', '20:15', '62%', '>1013<']) expect(html).not.toContain(bad);
    expect(html).toContain('µg/m³');
    expect(html).toContain('Dato non disponibile');
  });
  it('U1 nowcast hourly vuoto + weatherCode mancante non Sereno', () => {
    const html = renderToString(<PrecipNowcast hourly={[]} minutely15={null} />);
    expect(html).not.toContain('Niente pioggia');
    expect(html).toContain('Dato non disponibile');
    expect(resolveWeatherDisplay({ code: null }).label).toBe('Dato non disponibile');
    const hero = renderToString(<CurrentWeather location={{ name: 'X' }} current={{}} daily={[{}]} />);
    expect(hero).not.toContain('Cielo Sereno');
    expect(hero).toContain('aria-pressed');
    expect(hero).toContain('Aggiorna previsioni');
  });
  it('U1/U8 ConsensusSheet senza dati niente allineamento, stdDev null no crash', () => {
    const html = renderToString(<ConsensusSheet open onClose={() => {}} current={{ tempStdDev: null }} daily={[]} hourly={[]} unit="C" sourceCount={0} />);
    expect(html).not.toContain('allineamento completo');
    expect(html).toContain('Dato non disponibile');
  });
  it('U2 ModelComparison activeCount 0, niente check senza temperatura, pioggia null', () => {
    const html = renderToString(<ModelComparison current={{ temperature: 10, models: {} }} activeCount={0} />);
    expect(html).toContain('Confronto <!-- -->0<!-- --> Fonti');
    expect(html).not.toContain('null%');
    const footer = renderToString(<Footer version="x" sourceCount={33} />);
    expect(footer).toContain('pool core configurato');
  });
  it('U3 liquid-glass light non bianco, subtle alpha >=0.5', () => {
    const css = fs.readFileSync('src/components/glass/liquid-glass.css', 'utf8');
    const light = css.split('@media (prefers-color-scheme: light)')[1];
    expect(light).not.toContain('255, 255, 255, 0.55');
    for (const m of css.matchAll(/--glass-background-subtle: rgba\([^)]*,\s*(0\.\d+)\)/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(0.5);
    }
  });
  it('U4/U5/U6/U7/U9 sorgenti: dialog mappa, focus ref, grafici null, overflow', () => {
    const map = fs.readFileSync('src/components/WeatherMap.jsx', 'utf8');
    expect(map).toContain("role: 'dialog'");
    expect(map).toContain('overflow-y-auto');
    expect(map).toContain("e.key === 'Escape'");
    expect(map).not.toContain('windSpeed={current?.windSpeed || 14}');
    expect(map).toContain('aria-label={isPlaying');
    const sheet = fs.readFileSync('src/components/Sheet.jsx', 'utf8');
    expect(sheet).toContain('onCloseRef');
    expect(sheet).toContain('}, [open]);');
    const charts = fs.readFileSync('src/components/ForecastCharts.jsx', 'utf8');
    expect(charts).toContain('spanGaps');
    expect(charts).not.toContain('21 Centri');
    expect(charts).toContain('overflow-x-auto');
    const daily = fs.readFileSync('src/components/DailyForecast.jsx', 'utf8');
    expect(daily).toContain('tabular-nums');
    expect(daily).toContain('min-w-0');
  });
  it('U8 formatter guard Infinity/date, decimali virgola', () => {
    expect(formatTemp(Infinity)).toBe('--');
    expect(formatWind(NaN)).toBe('--');
    expect(formatPrecipitation(null)).toBe('—');
    expect(formatPrecipitation(1.25)).toBe('1,3 mm');
    expect(formatHour('non-una-data')).toBe('');
    expect(formatDecimalIt(1.5)).toBe('1,5');
    expect(getWindDirection(NaN)).toBe('N/D');
    expect(getUVDescription(NaN).label).toBe('Non Disp.');
    expect(getAQIDescription(Infinity).label).toBe('N/D');
  });
});
