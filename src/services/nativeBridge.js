// Ponte sicuro verso le funzionalità native iOS.
//
// Il codice nativo (WKWebView) inietta `window.AliseoNative` (vedi
// xtool/Sources/Aliseo/NativeShim.swift). Sul web/PWA il ponte NON esiste:
// tutte le funzioni degradano senza errori, così l'app resta identica online.
//
// Metodi consentiti (allowlist lato nativo, vedi NativeBridge.swift):
//   native.getInfo
//   notifications.getStatus / requestPermission / schedule / cancelAll / openSettings
//   liveActivity.getStatus / start / update / end

export const NativeMethods = {
  GET_INFO: 'native.getInfo',
  NOTIF_STATUS: 'notifications.getStatus',
  NOTIF_REQUEST: 'notifications.requestPermission',
  NOTIF_SCHEDULE: 'notifications.schedule',
  NOTIF_CANCEL_ALL: 'notifications.cancelAll',
  NOTIF_OPEN_SETTINGS: 'notifications.openSettings',
  LIVE_ACTIVITY_STATUS: 'liveActivity.getStatus',
  LIVE_ACTIVITY_START: 'liveActivity.start',
  LIVE_ACTIVITY_UPDATE: 'liveActivity.update',
  LIVE_ACTIVITY_END: 'liveActivity.end',
};

/** Ritorna l'oggetto ponte nativo o null (web/PWA). */
export function getNativeBridge() {
  if (typeof window === 'undefined') return null;
  const bridge = window.AliseoNative;
  return bridge && bridge.isAvailable ? bridge : null;
}

export function isNativeApp() {
  return !!getNativeBridge();
}

/** Chiamata generica al ponte. Lancia se il ponte non esiste. */
export async function nativeCall(method, params = {}) {
  const bridge = getNativeBridge();
  if (!bridge) throw new Error('native_unavailable');
  if (!Object.values(NativeMethods).includes(method)) {
    throw new Error('native_method_not_allowed');
  }
  return bridge.call(method, params);
}

/**
 * Stato consolidato delle funzionalità native.
 * Sul web: { isNative:false, notificationsAvailable:false, ... }.
 */
export async function getNativeStatus() {
  if (!isNativeApp()) {
    return {
      isNative: false,
      platform: 'web',
      notificationsAvailable: false,
      liveActivitySupported: false,
      authorization: 'unsupported',
    };
  }
  try {
    const [info, status] = await Promise.all([
      nativeCall(NativeMethods.GET_INFO),
      nativeCall(NativeMethods.NOTIF_STATUS),
    ]);
    return {
      isNative: true,
      platform: info?.platform || 'ios',
      systemVersion: info?.systemVersion || null,
      model: info?.model || null,
      notificationsAvailable: info?.notificationsAvailable !== false,
      liveActivitySupported: !!info?.liveActivitySupported,
      authorization: status?.authorization || 'unknown',
    };
  } catch {
    return {
      isNative: true,
      platform: 'ios',
      notificationsAvailable: false,
      liveActivitySupported: false,
      authorization: 'unknown',
    };
  }
}

/** Richiede il permesso (solo su azione esplicita dell'utente). */
export async function requestNotificationPermission() {
  if (!isNativeApp()) return 'unsupported';
  try {
    const res = await nativeCall(NativeMethods.NOTIF_REQUEST);
    return res?.authorization || 'unknown';
  } catch {
    return 'error';
  }
}

/** Programma gli eventi (già calcolati dal planner) come notifiche locali. */
export async function scheduleNativeNotifications(events) {
  if (!isNativeApp() || !Array.isArray(events)) return { scheduled: 0 };
  try {
    const res = await nativeCall(NativeMethods.NOTIF_SCHEDULE, { events });
    return { scheduled: res?.scheduled ?? 0 };
  } catch {
    return { scheduled: 0 };
  }
}

export async function cancelNativeNotifications() {
  if (!isNativeApp()) return;
  try {
    await nativeCall(NativeMethods.NOTIF_CANCEL_ALL);
  } catch {
    // ignora: nessuna notifica da annullare
  }
}

export async function openNotificationSettings() {
  if (!isNativeApp()) return;
  try {
    await nativeCall(NativeMethods.NOTIF_OPEN_SETTINGS);
  } catch {
    // ignora
  }
}

export async function getLiveActivityStatus() {
  if (!isNativeApp()) return { supported: false, active: false, reason: 'unsupported' };
  try {
    return await nativeCall(NativeMethods.LIVE_ACTIVITY_STATUS);
  } catch {
    return { supported: false, active: false, reason: 'error' };
  }
}

/** Sottoscrive gli eventi nativo -> web (es. tap su notifica). */
export function onNativeEvent(callback) {
  if (typeof window === 'undefined') return () => {};
  const previous = window.onAliseoNative;
  window.onAliseoNative = (message) => {
    try {
      if (previous) previous(message);
    } catch {
      // ignora errori del gestore precedente
    }
    if (message && typeof message.event === 'string') {
      callback(message.event, message.payload || {});
    }
  };
  return () => {
    window.onAliseoNative = previous;
  };
}
