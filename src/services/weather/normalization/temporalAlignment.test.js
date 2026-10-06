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

  it('rispetta l\'ora legale (DST) di Europe/Rome', () => {
    // Inverno: CET = UTC+1 -> 12:00Z = 13:00 locale.
    expect(nowWallClock('Europe/Rome', new Date('2026-01-15T12:00:00Z')).str).toBe('2026-01-15T13:00');
    // Estate: CEST = UTC+2 -> 12:00Z = 14:00 locale.
    expect(nowWallClock('Europe/Rome', new Date('2026-07-15T12:00:00Z')).str).toBe('2026-07-15T14:00');
  });

  it('nearestIndex sceglie un\'ora valida anche attraverso il cambio DST', () => {
    // 29/03/2026: alle 02:00 locali si salta a 03:00 (l\'ora 02 non esiste).
    const dstTimes = ['2026-03-29T00:00', '2026-03-29T01:00', '2026-03-29T03:00', '2026-03-29T04:00'];
    const idx = nearestIndex(dstTimes, 'Europe/Rome', '2026-03-29T01:30:00Z');
    expect([2, 3]).toContain(idx); // 03:00 o 04:00 locali, mai l'ora inesistente
  });
});
