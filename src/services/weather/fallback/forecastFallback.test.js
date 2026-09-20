import { describe, it, expect } from 'vitest';
import { legacyFallback } from './forecastFallback.js';
import { buildRaw } from '../testUtils.js';

describe('legacyFallback', () => {
  it('produce sempre un risultato legacy, anche senza dati', () => {
    const result = legacyFallback(null, 'advanced_disabled');
    expect(result.engine).toBe('legacy');
    expect(result.reason).toBe('advanced_disabled');
  });

  it('con dati reali costruisce il consenso legacy', () => {
    const raw = buildRaw(['ecmwf_ifs025', 'icon_eu', 'gfs_seamless'], { hours: 12 });
    const result = legacyFallback(raw, 'advanced_error');
    expect(result.engine).toBe('legacy');
    expect(result.consensus).toBeTruthy();
    expect(Array.isArray(result.consensus.hourly)).toBe(true);
  });
});
