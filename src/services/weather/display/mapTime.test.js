import { describe, it, expect } from 'vitest';
import {
  buildTimeWindow,
  formatCursorTime,
  formatCursorLabel,
  snapFrameIndex,
  effectiveFrameTime,
  CURSOR_STEP_MS,
} from './mapTime.js';

const T = (s) => new Date(s).getTime();

describe('mapTime (cursore unificato, nessun timestamp inventato)', () => {
  it('finestra -30m → +12h da NOW (es. 15:00 → 14:30..03:00+1)', () => {
    const now = T('2026-09-23T15:00:00+02:00');
    const { startMs, endMs } = buildTimeWindow(now);
    expect(endMs - startMs).toBe((30 + 12 * 60) * 60 * 1000);
    expect(startMs).toBe(now - 30 * 60 * 1000);
    expect(endMs).toBe(now + 12 * 3600 * 1000);
  });

  it('finestra si ricalcola: 15:00 e 16:00 danno bound diversi', () => {
    const a = buildTimeWindow(T('2026-09-23T15:00:00+02:00'));
    const b = buildTimeWindow(T('2026-09-23T16:00:00+02:00'));
    expect(b.startMs - a.startMs).toBe(3600000);
    expect(b.endMs - a.endMs).toBe(3600000);
  });

  it('label: ora attuale / passato / futuro', () => {
    const now = T('2026-09-23T15:00:00+02:00');
    expect(formatCursorLabel(now, now, 'Europe/Rome')).toBe('15:00 · Ora attuale');
    expect(formatCursorLabel(now - 30 * 60000, now, 'Europe/Rome')).toBe('14:30 · -30m');
    expect(formatCursorLabel(now + 90 * 60000, now, 'Europe/Rome')).toBe('16:30 · +1h 30m');
    expect(formatCursorLabel(now + 3 * 3600000, now, 'Europe/Rome')).toBe('18:00 · +3h');
  });

  it('oltre mezzanotte mostra anche la data', () => {
    const now = T('2026-09-23T18:42:00+02:00');
    const label = formatCursorLabel(now + 12 * 3600000, now, 'Europe/Rome');
    expect(label).toMatch(/06:42/);
    expect(label.length).toBeGreaterThan('06:42 · +12h'.length);
  });

  it('dopo mezzanotte: finestra e label coerenti (con data, giorno diverso)', () => {
    const now = T('2026-09-24T00:20:00+02:00');
    const { startMs } = buildTimeWindow(now);
    const label = formatCursorTime(startMs, now, 'Europe/Rome');
    expect(label).toMatch(/23:50/);
    expect(label.length).toBeGreaterThan('23:50'.length);
  });

  it('snap: frame reale piu vicino senza superare (mai futuro inventato)', () => {
    const frames = [{ time: '2026-09-23T11:00:00Z' }, { time: '2026-09-23T11:10:00Z' }, { time: '2026-09-23T11:20:00Z' }];
    expect(snapFrameIndex(frames, T('2026-09-23T11:15:00Z'))).toBe(1);
    expect(snapFrameIndex(frames, T('2026-09-23T12:00:00Z'))).toBe(2);
    expect(snapFrameIndex(frames, T('2026-09-23T10:00:00Z'))).toBe(0);
    expect(snapFrameIndex([], 123)).toBe(-1);
    expect(effectiveFrameTime(frames, T('2026-09-23T11:15:00Z'))).toBe(T('2026-09-23T11:10:00Z'));
    expect(effectiveFrameTime([], 1)).toBeNull();
  });

  it('accetta anche timestamp numerici (frame radar)', () => {
    const frames = [{ time: 1000 }, { time: 2000 }];
    expect(snapFrameIndex(frames, 1500)).toBe(0);
    expect(effectiveFrameTime(frames, 2500)).toBe(2000);
  });

  it('step cursore 5 minuti', () => {
    expect(CURSOR_STEP_MS).toBe(5 * 60 * 1000);
  });
});
