import { describe, it, expect } from 'vitest';
import {
  eumetTileTemplate,
  eumetTilesForTime,
  eumetProbeUrlForTime,
  candidateFrameTimes,
  formatSatTime,
  observationAgeMin,
  satelliteTimestampLine,
} from './satelliteLayers.js';

describe('satelliteLayers (osservazione EUMETSAT, mai dati inventati)', () => {
  it('template MapLibre con bbox-epsg-3857 e Time sostituibile, senza chiave', () => {
    const t = eumetTileTemplate();
    expect(t).toContain('{bbox-epsg-3857}');
    expect(t).toContain('{Time}');
    expect(t).toContain('mtg_fd:ir105_hrfi');
    expect(t).toContain('width=512');
    expect(t).not.toMatch(/key|token|api_key/i);
    const [u] = eumetTilesForTime('2026-09-23T12:20:00Z');
    expect(u).toContain('2026-09-23T12:20:00Z');
    expect(u).not.toContain('{Time}');
    expect(u.startsWith('https://')).toBe(true);
  });

  it('probe URL su riquadro piccolo con istante encodato', () => {
    const u = eumetProbeUrlForTime('2026-09-23T12:20:00Z');
    expect(u).toContain('width=128');
    expect(u).toContain('time=2026-09-23T12%3A20%3A00Z');
  });

  it('frame candidati: step 10 min a ritroso con margine', () => {
    const now = new Date('2026-09-23T12:07:00Z').getTime();
    const frames = candidateFrameTimes(now, 4);
    expect(frames).toEqual([
      '2026-09-23T11:00:00Z',
      '2026-09-23T11:10:00Z',
      '2026-09-23T11:20:00Z',
      '2026-09-23T11:30:00Z',
    ]);
  });

  it('eta osservazione e riga timestamp onesta', () => {
    const now = new Date('2026-09-23T12:00:00Z').getTime();
    expect(observationAgeMin('2026-09-23T11:30:00Z', now)).toBe(30);
    expect(observationAgeMin('non-una-data', now)).toBeNull();
    const line = satelliteTimestampLine('2026-09-23T11:30:00Z', now, 'UTC');
    expect(line).toContain('11:30');
    expect(line).toContain('30 min fa');
    expect(satelliteTimestampLine(null, now)).toBeNull();
  });

  it('formato ora locale senza eccezioni', () => {
    expect(typeof formatSatTime('2026-09-23T11:30:00Z', 'Europe/Rome')).toBe('string');
    expect(formatSatTime('2026-09-23T11:30:00Z', 'UTC')).toBe('11:30');
  });
});
