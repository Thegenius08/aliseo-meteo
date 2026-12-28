import { describe, it, expect, vi, afterEach } from 'vitest';
import { isSameLocation, fetchMinutely15, fetchAirQuality, getCurrentGpsPosition } from './weatherApi.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isSameLocation (preferiti/recenti coerenti)', () => {
  const milan = { id: 3173435, latitude: 45.4643, longitude: 9.1895 };
  const milanGps = { id: 'gps_45.465_9.19', latitude: 45.465, longitude: 9.19 };
  const rome = { id: 3169070, latitude: 41.8919, longitude: 12.5113 };

  it('stesso ID = stessa localita', () => {
    expect(isSameLocation(milan, { ...milan, latitude: 0, longitude: 0 })).toBe(true);
  });

  it('ID diverso ma coordinate vicine (GPS) = stessa localita', () => {
    expect(isSameLocation(milan, milanGps)).toBe(true);
  });

  it('localita diverse o input mancanti = false', () => {
    expect(isSameLocation(milan, rome)).toBe(false);
    expect(isSameLocation(milan, null)).toBe(false);
    expect(isSameLocation({ latitude: 45.46 }, { longitude: 9.19 })).toBe(false);
    // ID entrambi assenti non deve risultare "uguale" da solo.
    expect(isSameLocation({ latitude: 45.46, longitude: 9.19 }, { latitude: 41.89, longitude: 12.51 })).toBe(false);
  });
});

describe('fetchMinutely15 / fetchAirQuality: timeout ed eleggibilita', () => {
  it('minutely15 chiede solo modelli eleggibili per la posizione, con signal di timeout', async () => {
    const urls = [];
    global.fetch = vi.fn(async (url, options) => {
      urls.push({ url: String(url), signal: options?.signal });
      return { ok: true, text: async () => '{"minutely_15":{"time":[]}}' };
    });
    // New York: ItaliaMeteo 2km (solo Italia) non deve essere richiesto.
    await fetchMinutely15(40.7128, -74.006, 'America/New_York');
    expect(urls[0].url).toContain('models=');
    expect(urls[0].url).not.toContain('italia_meteo_arpae_icon_2i');
    expect(urls[0].signal).toBeTruthy();

    urls.length = 0;
    await fetchMinutely15(45.4643, 9.1895, 'Europe/Rome');
    expect(urls[0].url).toContain('italia_meteo_arpae_icon_2i');
  });

  it('aria: passa un signal di timeout a fetch', async () => {
    let seenSignal = null;
    global.fetch = vi.fn(async (url, options) => {
      seenSignal = options?.signal;
      return { ok: true, text: async () => '{"current":{"european_aqi":30}}' };
    });
    const aqi = await fetchAirQuality(45.46, 9.19, 'Europe/Rome');
    expect(aqi.european_aqi).toBe(30);
    expect(seenSignal).toBeTruthy();
  });
});

describe('getCurrentGpsPosition: maximumAge 0 (policy BigDataCloud)', () => {
  it('chiede la posizione corrente, mai una in cache, anche nel retry', async () => {
    const seen = [];
    let calls = 0;
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (ok, err, options) => {
          seen.push(options);
          calls += 1;
          if (calls === 1) err({ code: 3 }); // timeout: scatta il retry
          else ok({ coords: { latitude: 45.46, longitude: 9.19 } });
        },
      },
    });
    const pos = await getCurrentGpsPosition();
    expect(pos.coords.latitude).toBe(45.46);
    expect(seen).toHaveLength(2);
    expect(seen.every((o) => o.maximumAge === 0)).toBe(true);
    vi.unstubAllGlobals();
  });
});
