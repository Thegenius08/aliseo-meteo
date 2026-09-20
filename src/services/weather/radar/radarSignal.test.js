import { describe, it, expect } from 'vitest';
import { deriveRadarSignal, radarTopSignal } from './radarSignal.js';

function nowcast(precipitation) {
  return { hasAny: true, values: { precipitation } };
}

describe('deriveRadarSignal', () => {
  it('non disponibile senza fonte nowcast', () => {
    const radar = deriveRadarSignal(null);
    expect(radar.available).toBe(false);
    expect(radar.signal).toBe('unavailable');
    expect(radarTopSignal(radar)).toBeNull();
  });

  it('nessuna pioggia nei prossimi 15 minuti', () => {
    const radar = deriveRadarSignal(nowcast([0, 0, 0, 0]));
    expect(radar.available).toBe(true);
    expect(radar.signal).toBe('no_rain');
    expect(radarTopSignal(radar)).toBeNull();
  });

  it('pioggia imminente: onset e intensita\'', () => {
    const radar = deriveRadarSignal(nowcast([0, 0, 0.6, 1.4, 0.2]));
    expect(radar.signal).toBe('rain_in_30min');
    expect(radar.onsetMinutes).toBe(30);
    expect(radar.intensity).toBe('heavy');
    expect(radar.wetFraction).toBeGreaterThan(0);
    expect(radarTopSignal(radar)).toEqual({ type: 'radar', signal: 'rain_in_30min' });
  });

  it('pioggia in corso', () => {
    const radar = deriveRadarSignal(nowcast([0.4, 0.2, 0]));
    expect(radar.signal).toBe('rain_now');
    expect(radar.onsetMinutes).toBe(0);
    expect(radar.intensity).toBe('moderate');
  });

  it('canale precipitazioni assente -> non disponibile', () => {
    const radar = deriveRadarSignal({ hasAny: true, values: {} });
    expect(radar.available).toBe(false);
    expect(radar.signal).toBe('no_precipitation_channel');
  });
});
