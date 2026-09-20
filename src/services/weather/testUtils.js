// Utility condivise per i test del motore avanzato.
// Costruisce payload Open-Meteo sintetici con le STESSE chiavi reali, senza rete.

function pad(n) {
  return String(n).padStart(2, '0');
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

export function buildTimes(hours = 72, startIso = '2026-01-01T00:00') {
  const base = new Date(`${startIso}:00Z`);
  const out = [];
  for (let i = 0; i < hours; i++) {
    const d = new Date(base.getTime() + i * 3600000);
    out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00`);
  }
  return out;
}

/**
 * Payload grezzo sintetico per una lista di ID modello.
 * @param {string[]} modelIds
 * @param {{hours?:number, temp?:number, modelSpread?:number, rain?:boolean, storm?:boolean, snow?:boolean}} [opts]
 */
export function buildRaw(modelIds, opts = {}) {
  const hours = opts.hours ?? 72;
  const temp = opts.temp ?? 20;
  const modelSpread = opts.modelSpread ?? 0.6;
  const time = buildTimes(hours, opts.startIso);
  const hourly = { time };

  modelIds.forEach((model, index) => {
    const offset = (index - (modelIds.length - 1) / 2) * modelSpread;
    const set = (field, fn) => {
      hourly[`${field}_${model}`] = time.map((_, i) => fn(i));
    };

    set('temperature_2m', (i) => round1(temp + offset + Math.sin(i / 6) * 2));
    set('apparent_temperature', (i) => round1(temp + offset + Math.sin(i / 6) * 2 - 1));
    set('relative_humidity_2m', (i) => Math.round(60 + offset * 3 + Math.cos(i / 5) * 10));
    set('precipitation', (i) => {
      if (opts.rain) return i >= 6 && i <= 10 ? round1(2 + index * 0.1) : 0;
      if (opts.storm) return i === 8 ? round1(6 + index * 0.1) : 0;
      if (opts.snow) return i >= 10 && i <= 14 ? round1(1.5 + index * 0.1) : 0;
      return 0;
    });
    set('precipitation_probability', (i) => {
      if (opts.rain && i >= 5 && i <= 11) return Math.min(100, 60 + index * 2);
      if (opts.storm && i >= 7 && i <= 9) return Math.min(100, 70 + index * 2);
      if (opts.snow && i >= 9 && i <= 15) return Math.min(100, 65 + index * 2);
      if (opts.precipProb != null) return opts.precipProb;
      return 10;
    });
    set('weather_code', (i) => {
      if (opts.storm && i === 8) return 95;
      if (opts.snow && i >= 10 && i <= 14) return 71;
      if (opts.rain && i >= 6 && i <= 10) return 61;
      return 0;
    });
    set('cloud_cover', (i) => (opts.cloud != null ? opts.cloud : Math.round(40 + Math.sin(i / 4) * 20)));
    set('wind_speed_10m', () => round1(12 + offset + (opts.windy ? 25 : 0)));
    set('wind_direction_10m', () => 225);
    set('wind_gusts_10m', (i) => round1(25 + offset + (opts.windy ? 40 : 0) + Math.sin(i / 3) * 5));
    set('pressure_msl', () => round1(1013 + offset));
    set('snowfall', (i) => (opts.snow && i >= 10 && i <= 14 ? round1(1 + index * 0.1) : 0));
    set('visibility', () => 20000);
    set('uv_index', () => 3);
    set('cape', (i) => (opts.storm && i >= 7 && i <= 9 ? 1200 + index * 50 : 100));
    set('freezing_level_height', () => 2500);
    set('rain', (i) => (opts.rain && i >= 6 && i <= 10 ? 1 : 0));
    set('showers', () => 0);
  });

  return {
    hourly,
    current: {
      temperature_2m: temp,
      relative_humidity_2m: 62,
      apparent_temperature: temp - 1,
      precipitation: 0,
      weather_code: 1,
      pressure_msl: 1013,
      wind_speed_10m: 12,
      wind_gusts_10m: 24,
      cloud_cover: opts.cloud != null ? opts.cloud : 40,
    },
    daily: { time: [time[0].slice(0, 10)] },
  };
}
