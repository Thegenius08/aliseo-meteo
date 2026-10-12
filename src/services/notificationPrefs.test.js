// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sanitizeNotifPrefs, getNotifPrefs, saveNotifPrefs, resetNotifPrefs } from './notificationPrefs.js';
import { DEFAULT_NOTIF_PREFS } from './weatherNotificationPlanner.js';

describe('sanitizeNotifPrefs', () => {
  it('valori fuori scala vengono riportati nei limiti', () => {
    const clean = sanitizeNotifPrefs({
      enabled: true,
      thresholds: { rainProb: 500, rainAmount: -3, heavyRainAmount: 0, windGust: 999, frostTemp: -100 },
      leadHours: 999,
      quietHours: { enabled: true, start: 30, end: -5 },
    });
    expect(clean.thresholds.rainProb).toBe(100);
    expect(clean.thresholds.rainAmount).toBe(0);
    expect(clean.thresholds.heavyRainAmount).toBe(0.5);
    expect(clean.thresholds.windGust).toBe(200);
    expect(clean.thresholds.frostTemp).toBe(-30);
    expect(clean.leadHours).toBe(72);
    expect(clean.quietHours.start).toBe(23);
    expect(clean.quietHours.end).toBe(0);
  });

  it('mantiene i default per i campi mancanti', () => {
    const clean = sanitizeNotifPrefs({ enabled: true });
    expect(clean.categories).toEqual(DEFAULT_NOTIF_PREFS.categories);
    expect(clean.thresholds).toEqual(DEFAULT_NOTIF_PREFS.thresholds);
  });

  it('ignora input non oggetto', () => {
    expect(sanitizeNotifPrefs(null).enabled).toBe(false);
  });
});

describe('persistenza preferenze', () => {
  it('salva e rilegge (localStorage)', () => {
    resetNotifPrefs();
    saveNotifPrefs({ ...DEFAULT_NOTIF_PREFS, enabled: true, thresholds: { ...DEFAULT_NOTIF_PREFS.thresholds, windGust: 70 } });
    const loaded = getNotifPrefs();
    expect(loaded.enabled).toBe(true);
    expect(loaded.thresholds.windGust).toBe(70);
    resetNotifPrefs();
  });
});
