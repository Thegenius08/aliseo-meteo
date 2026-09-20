import { describe, it, expect } from 'vitest';
import { createJevCache, buildJevCacheKey } from './jevCache.js';

describe('buildJevCacheKey', () => {
  it('arrotonda le coordinate e usa il bucket orario', () => {
    const a = buildJevCacheKey({ latitude: 41.89191, longitude: 12.51134, forecastTime: '2026-01-01T12:00', analysisType: 'forecast', payloadVersion: 1 });
    const b = buildJevCacheKey({ latitude: 41.89199, longitude: 12.51101, forecastTime: '2026-01-01T12:30', analysisType: 'forecast', payloadVersion: 1 });
    expect(a).toBe(b);
  });

  it('cambia con tipo di analisi o versione del payload', () => {
    const base = { latitude: 41.89, longitude: 12.51, forecastTime: '2026-01-01T12:00' };
    const a = buildJevCacheKey(base);
    const b = buildJevCacheKey({ ...base, analysisType: 'daily' });
    const c = buildJevCacheKey({ ...base, payloadVersion: 2 });
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });
});

describe('createJevCache', () => {
  it('miss poi hit', () => {
    const cache = createJevCache();
    const key = 'k';
    expect(cache.get(key)).toBeNull();
    cache.set(key, { source: 'jev' });
    expect(cache.get(key)).toEqual({ source: 'jev' });
  });

  it('rispetta il TTL (configurabile)', () => {
    let now = 1000;
    const cache = createJevCache({ ttlMs: 500, now: () => now });
    cache.set('k', 1);
    now = 1400;
    expect(cache.get('k')).toBe(1);
    now = 1600;
    expect(cache.get('k')).toBeNull();
  });

  it('non cresce oltre maxSize', () => {
    const cache = createJevCache({ maxSize: 2 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.size).toBe(2);
    expect(cache.get('a')).toBeNull();
  });
});
