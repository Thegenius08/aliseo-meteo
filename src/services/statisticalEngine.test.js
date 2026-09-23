import { describe, it, expect } from 'vitest';
import {
  MODEL_KEYS,
  MODEL_METADATA,
  mean,
  median,
  weightedMean,
  standardDeviation,
  computeWeatherCodeConsensus,
  detectOutliers,
  processMultiModelPayload,
  detectPrecipitationEvents,
} from './statisticalEngine.js';

describe('matematica di base', () => {
  it('mean ignora valori non numerici', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(mean([1, null, 3, undefined])).toBe(2);
    expect(mean([])).toBe(0);
  });

  it('median gestisce pari e dispari', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('weightedMean rispetta i pesi', () => {
    const r = weightedMean([{ value: 10, weight: 3 }, { value: 20, weight: 1 }]);
    expect(r).toBe(12.5);
  });

  it('standardDeviation è 0 con valori identici', () => {
    expect(standardDeviation([5, 5, 5])).toBe(0);
    expect(standardDeviation([2, 4])).toBeCloseTo(1, 5);
  });
});

describe('consenso codici meteo', () => {
  it('sceglie il codice col peso maggiore', () => {
    const code = computeWeatherCodeConsensus([
      { code: 61, weight: 0.1 }, { code: 61, weight: 0.2 }, { code: 0, weight: 0.05 },
    ]);
    expect(code).toBe(61);
  });

  it('ritorna 0 senza voti validi', () => {
    expect(computeWeatherCodeConsensus([])).toBe(0);
  });
});

describe('rilevamento outlier', () => {
  it('isola il modello molto distante dalla mediana', () => {
    const outliers = detectOutliers([
      { modelKey: 'ecmwf_ifs025', value: 20 },
      { modelKey: 'icon_eu', value: 20.2 },
      { modelKey: 'gfs_seamless', value: 20.1 },
      { modelKey: 'jma_seamless', value: 28 },
    ]);
    expect(outliers).toHaveLength(1);
    expect(outliers[0].modelKey).toBe('jma_seamless');
  });

  it('non segnala nulla con pochi modelli', () => {
    expect(detectOutliers([{ modelKey: 'a', value: 1 }, { modelKey: 'b', value: 9 }])).toEqual([]);
  });
});

describe('metadata modelli', () => {
  it('i pesi sommano a 1.0 (invariante del consenso)', () => {
    const sum = MODEL_KEYS.reduce((a, k) => a + MODEL_METADATA[k].weight, 0);
    expect(sum).toBeCloseTo(1, 6);
  });

  it('ogni modello ha i campi richiesti dalla UI', () => {
    for (const k of MODEL_KEYS) {
      const m = MODEL_METADATA[k];
      expect(m.name).toBeTruthy();
      expect(m.flag).toBeTruthy();
      expect(m.color).toMatch(/^#/);
      expect(m.weight).toBeGreaterThan(0);
    }
  });
});

describe('processMultiModelPayload', () => {
  const payload = {
    hourly: {
      time: ['2026-01-01T12:00', '2026-01-01T13:00'],
      temperature_2m_icon_eu: [10, 11],
      temperature_2m_ecmwf_ifs025: [12, 13],
      temperature_2m_italia_meteo_arpae_icon_2i: [11, 12],
      precipitation_icon_eu: [0, 2],
      precipitation_ecmwf_ifs025: [0, 0],
      precipitation_probability_icon_eu: [10, 80],
      precipitation_probability_ecmwf_ifs025: [5, 20],
      weather_code_icon_eu: [0, 61],
      weather_code_ecmwf_ifs025: [0, 3],
      cloud_cover: [10, 90],
    },
    daily: {
      time: ['2026-01-01'],
      temperature_2m_max_icon_eu: [15], temperature_2m_max_ecmwf_ifs025: [16],
      temperature_2m_min_icon_eu: [5], temperature_2m_min_ecmwf_ifs025: [6],
      precipitation_sum_icon_eu: [3], precipitation_sum_ecmwf_ifs025: [0],
      precipitation_probability_max_icon_eu: [80], precipitation_probability_max_ecmwf_ifs025: [20],
      weather_code_icon_eu: [61], weather_code_ecmwf_ifs025: [3],
    },
    current: { temperature_2m: 11, weather_code: 61, is_day: 1 },
  };

  it('alba/tramonto da chiavi per-modello (risposta models= senza daily.sunrise)', () => {
    // Con models= espliciti Open-Meteo restituisce SOLO sunrise_<modello>:
    // senza fallback l'intera UI giorno/notte collassa su "giorno".
    const raw = {
      ...payload,
      daily: {
        ...payload.daily,
        sunrise_icon_eu: ['2026-01-01T07:30'],
        sunset_icon_eu: ['2026-01-01T17:10'],
        uv_index_max_icon_eu: [2],
      },
    };
    delete raw.daily.sunrise;
    delete raw.daily.sunset;
    const out = processMultiModelPayload(raw);
    expect(out.daily[0].sunrise).toBe('2026-01-01T07:30');
    expect(out.daily[0].sunset).toBe('2026-01-01T17:10');
    expect(out.daily[0].uvIndexMax).toBe(2);
  });

  it('produce consenso orario e giornaliero senza crash', () => {
    const out = processMultiModelPayload(payload);
    expect(out.hourly).toHaveLength(2);
    expect(out.daily).toHaveLength(1);
    expect(typeof out.hourly[0].temperature).toBe('number');
    expect(out.hourly[0].confidence.score).toBeGreaterThan(0);
  });

  it('la probabilità di pioggia è calibrata tra i modelli', () => {
    const out = processMultiModelPayload(payload);
    // ora 1: 80% e 20% dichiarati + frazione modelli bagnati -> valore intermedio
    expect(out.hourly[1].precipitationProbability).toBeGreaterThan(20);
    expect(out.hourly[1].precipitationProbability).toBeLessThan(80);
  });

  it('conta i modelli davvero presenti: 3 reali + 2 sintesi italiane', () => {
    const out = processMultiModelPayload(payload);
    const withData = Object.values(out.hourly[0].models).filter(
      (m) => m.temperature !== undefined && m.temperature !== null
    );
    // icon_eu, ecmwf_ifs025, italia_meteo + treb_meteo e aeronautica_militare
    // (le 2 fonti italiane sono sintetizzate da ICON-EU/ECMWF: è voluto)
    expect(withData.length).toBe(5);
  });

  it('payload nullo -> null (nessun crash)', () => {
    expect(processMultiModelPayload(null)).toBeNull();
  });
});

describe('detectPrecipitationEvents', () => {
  it('trova un evento imminente di pioggia', () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const hourly = [];
    for (let h = 0; h < 24; h++) {
      const d = new Date(now.getTime() + h * 3600000);
      const wet = h === 2;
      hourly.push({
        time: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`,
        precipitation: wet ? 3 : 0,
        precipitationProbability: wet ? 90 : 5,
        weatherCode: wet ? 61 : 0,
        models: { a: { precipitation: wet ? 3 : 0, precipitationProbability: wet ? 90 : 5 } },
      });
    }
    const events = detectPrecipitationEvents(hourly, null, 'UTC', 48);
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].type).toBe('rain');
    expect(events[0].totalMm).toBeGreaterThan(0);
  });

  it('senza pioggia non produce eventi', () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const hourly = Array.from({ length: 24 }, (_, h) => {
      const d = new Date(now.getTime() + h * 3600000);
      return {
        time: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`,
        precipitation: 0, precipitationProbability: 0, weatherCode: 0, models: {},
      };
    });
    expect(detectPrecipitationEvents(hourly, null, 'UTC', 48)).toEqual([]);
  });
});
