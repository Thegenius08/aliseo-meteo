// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  isNativeApp,
  getNativeStatus,
  scheduleNativeNotifications,
  requestNotificationPermission,
  cancelNativeNotifications,
  nativeCall,
  NativeMethods,
} from './nativeBridge.js';

beforeEach(() => {
  delete window.AliseoNative;
});

describe('nativeBridge (assenza del ponte = web/PWA)', () => {
  it('senza ponte non è app nativa', () => {
    expect(isNativeApp()).toBe(false);
  });

  it('getNativeStatus degrada senza errori', async () => {
    const status = await getNativeStatus();
    expect(status.isNative).toBe(false);
    expect(status.notificationsAvailable).toBe(false);
    expect(status.authorization).toBe('unsupported');
  });

  it('lo scheduling è un no-op sicuro', async () => {
    expect(await scheduleNativeNotifications([{ id: 'x' }])).toEqual({ scheduled: 0 });
    await expect(cancelNativeNotifications()).resolves.toBeUndefined();
  });

  it('la richiesta permesso ritorna unsupported', async () => {
    expect(await requestNotificationPermission()).toBe('unsupported');
  });

  it('nativeCall lancia se il ponte manca', async () => {
    await expect(nativeCall(NativeMethods.GET_INFO)).rejects.toThrow('native_unavailable');
  });

  it('rifiuta metodi non in allowlist', async () => {
    window.AliseoNative = { isAvailable: true, call: async () => ({}) };
    await expect(nativeCall('evil.exec')).rejects.toThrow('native_method_not_allowed');
  });

  it('con un ponte finto inoltra i metodi consentiti', async () => {
    window.AliseoNative = {
      isAvailable: true,
      call: async (method, params) => ({ method, received: params }),
    };
    const res = await nativeCall(NativeMethods.NOTIF_SCHEDULE, { events: [] });
    expect(res.method).toBe('notifications.schedule');
  });
});
