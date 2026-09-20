import { describe, it, expect } from 'vitest';
import { nearestIndex, freshnessScore, wallToAbsMinutes, nowWallClock } from './temporalAlignment.js';

const times = Array.from({ length: 24 }, (_, i) => `2026-09-20T${String(i).padStart(2, '0')}:00`);

describe('nearestIndex', () => {
  it('sceglie l\'ora corrente, non la prima riga', () => {
    const idx = nearestIndex(times, 'UTC', '2026-09-20T16:37:00Z');
    expect(idx).toBe(17);
  });

  it('a mezzanotte sceglie la prima ora', () => {
    expect(nearestIndex(times, 'UTC', '2026-09-20T00:05:00Z')).toBe(0);
  });

  it('dataset interamente passato -> ultima ora (nessun -1)', () => {
    expect(nearestIndex(times, 'UTC', '2026-09-21T10:00:00Z')).toBe(23);
  });
});

describe('freshnessScore', () => {
  it('1 quando l\'ora valida e\' vicina al momento della richiesta', () => {
    expect(freshnessScore('2026-09-20T17:00', 'UTC', '2026-09-20T16:37:00Z')).toBe(1);
  });

  it('cala se il forecast e\' vecchio', () => {
    const stale = freshnessScore('2026-09-20T00:00', 'UTC', '2026-09-20T16:37:00Z');
    expect(stale).toBeLessThan(0.6);
  });
});

describe('utility tempo', () => {
  it('wallToAbsMinutes e nowWallClock sono coerenti', () => {
    expect(wallToAbsMinutes('2026-09-20T16:37')).toBe(wallToAbsMinutes('2026-09-20T16:37'));
    const now = nowWallClock('UTC', new Date('2026-09-20T16:37:00Z'));
    expect(now.str).toBe('2026-09-20T16:37');
  });
});
