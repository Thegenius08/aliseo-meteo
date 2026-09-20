import { describe, it, expect } from 'vitest';
import { geohash, buildGeographicKey, createGeographicCache } from './geographicCache.js';

describe('geohash', () => {
  it('produce hash stabili e piu\' precisi all\'aumentare dei caratteri', () => {
    const a = geohash(45.4642, 9.19, 5);
    const b = geohash(45.4642, 9.19, 5);
    expect(a).toBe(b);
    expect(a.length).toBe(5);
    expect(geohash(45.4642, 9.19, 7).length).toBe(7);
  });

  it('punti vicini condividono il prefisso', () => {
    const a = geohash(45.46, 9.19, 5);
    const b = geohash(45.47, 9.2, 5);
    expect(a.slice(0, 3)).toBe(b.slice(0, 3));
  });
});

describe('buildGeographicKey', () => {
  it('dipende da posizione, tempo, orizzonte e versione', () => {
    const base = { latitude: 45.46, longitude: 9.19, forecastTime: '2026-01-01T12:00', horizonHours: 24, payloadVersion: 1 };
    expect(buildGeographicKey(base)).toBe(buildGeographicKey({ ...base }));
    expect(buildGeographicKey(base)).not.toBe(buildGeographicKey({ ...base, horizonHours: 48 }));
    expect(buildGeographicKey(base)).not.toBe(buildGeographicKey({ ...base, payloadVersion: 2 }));
    expect(buildGeographicKey(base)).not.toBe(buildGeographicKey({ ...base, forecastTime: '2026-01-01T13:00' }));
  });
});

describe('createGeographicCache', () => {
  it('miss poi hit con TTL configurabile', () => {
    let now = 0;
    const cache = createGeographicCache({ ttlMs: 100, now: () => now });
    expect(cache.get('k')).toBeNull();
    cache.set('k', { ok: true });
    expect(cache.get('k')).toEqual({ ok: true });
    now = 200;
    expect(cache.get('k')).toBeNull();
  });
});
