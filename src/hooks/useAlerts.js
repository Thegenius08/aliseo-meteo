import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deriveAlerts,
  getNotificationPermission,
  requestNotificationPermission,
  alertNotifyKey,
} from '../services/weatherAlerts';
import {
  ensurePushSubscription,
  updatePushLocation,
  disablePush,
  getPushSubscription,
  pushConfigured,
} from '../services/pushClient';
import { notificationCapability } from '../services/iosSupport';
import { recordNotificationSetup, getNotificationState } from '../services/permissions';
import { isAlertsEnabled, setAlertsEnabled } from '../services/weatherApi';

/**
 * Tutta la logica delle allerte, in un posto solo.
 *
 * Garanzie:
 * - il permesso viene RICHIESTO una volta sola, e solo su azione dell'utente;
 * - se è già concesso non si chiede nulla (né all'avvio né a ogni riapertura);
 * - se è negato non si ritenta in automatico;
 * - il push è usato solo se davvero configurato (server HTTPS), altrimenti si
 *   dice chiaramente che gli avvisi restano in-app;
 * - le notifiche di sistema partono solo per eventi alta/estrema, una volta
 *   per zona.
 *
 * @param {object} weatherData consenso già scaricato
 * @param {object} location località attiva
 * @param {object} [decision] decisione del motore (Jev o statistico) per la notifica
 */
export default function useAlerts(weatherData, location, decision = null) {
  const [enabled, setEnabledState] = useState(() => isAlertsEnabled());
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [blocked, setBlocked] = useState(false);
  // 'ios-too-old' | 'ios-needs-install' | 'unsupported' | 'push-not-configured' | null
  const [notice, setNotice] = useState(null);

  // Le allerte derivano dal consenso locale: nessuna chiamata extra, seguono il GPS
  const activeAlerts = useMemo(
    () => deriveAlerts(weatherData, 6, { timezone: location?.timezone }),
    [weatherData, location?.timezone]
  );
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  const toggle = useCallback(async () => {
    if (enabled) {
      setEnabledState(false);
      setAlertsEnabled(false);
      setBlocked(false);
      setNotice(null);
      recordNotificationSetup(false);
      disablePush();
      return;
    }

    const cap = notificationCapability();
    if (cap.level !== 'full') {
      // Nessun permesso da chiedere: banner in-app + guida, flusso comunque concluso
      setEnabledState(true);
      setAlertsEnabled(true);
      setBlocked(false);
      setNotice(cap.reason);
      recordNotificationSetup(true);
      return;
    }

    // Unico punto dell'app dove il permesso viene richiesto: solo su tap
    const perm = await requestNotificationPermission();
    setPermission(perm);
    if (perm === 'granted') {
      setEnabledState(true);
      setAlertsEnabled(true);
      setBlocked(false);
      setNotice(pushConfigured() ? null : 'push-not-configured');
      recordNotificationSetup(true);
      if (pushConfigured()) ensurePushSubscription(locationRef.current);
    } else {
      setEnabledState(false);
      setAlertsEnabled(false);
      setBlocked(true);
      recordNotificationSetup(false);
    }
  }, [enabled]);

  // Riapertura con tutto già concesso: rinnova in silenzio la sottoscrizione
  // push scaduta. Nessuna richiesta di permesso, nessun popup.
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    (async () => {
      try {
        if (getNotificationState() !== 'granted' || !pushConfigured()) return;
        const sub = await getPushSubscription();
        if (!alive || sub) return;
        await ensurePushSubscription(locationRef.current);
      } catch {
        // push non disponibile: restano banner + notifiche ad app aperta
      }
    })();
    return () => {
      alive = false;
    };
  }, [enabled]);

  // Notifica di sistema per gli eventi gravi, una volta per zona
  const shownRef = useRef(new Set());
  useEffect(() => {
    if (!enabled || !location || activeAlerts.length === 0) return;
    if (getNotificationPermission() !== 'granted') return;
    // Jev e' il motore primario della decisione di notifica: se dice di non
    // notificare si resta con i soli banner in-app. Nessuna soppressione quando
    // si sta usando il fallback statistico (source !== 'jev').
    if (decision?.source === 'jev' && decision.notify_user === false) return;
    activeAlerts
      .filter((a) => a.severity !== 'moderata')
      .slice(0, 3)
      .forEach((alert) => {
        const key = alertNotifyKey(alert, location);
        if (shownRef.current.has(key)) return;
        shownRef.current.add(key);
        const title = `⚠️ ${alert.title}`;
        const options = {
          body: alert.description,
          icon: './icons/icon-192.png',
          tag: key,
        };
        // Via service worker: su Android Chrome `new Notification()` lancia
        // TypeError (Illegal constructor); registration.showNotification e'
        // la via supportata. Fallback al costruttore dove non c'e' SW.
        const viaWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, options))
          : Promise.reject(new Error('no service worker'));
        viaWorker.catch(() => {
          try {
            new Notification(title, options);
          } catch {
            // Safari nega le notifiche fuori dalle web-app installate: resta il banner
          }
        });
      });
  }, [activeAlerts, enabled, location, decision]);

  // Il push-server segue gli spostamenti: aggiorna la posizione a ogni nuova zona
  const lastPushLocRef = useRef('');
  useEffect(() => {
    if (!enabled || !location?.latitude || !pushConfigured()) return;
    const key = `${Number(location.latitude).toFixed(1)}_${Number(location.longitude).toFixed(1)}`;
    if (lastPushLocRef.current === key) return;
    lastPushLocRef.current = key;
    updatePushLocation(location);
  }, [enabled, location]);

  // Permesso cambiato dalle impostazioni del browser: rileggi al ritorno in app
  useEffect(() => {
    const sync = () => {
      const perm = getNotificationPermission();
      setPermission(perm);
      if (perm === 'granted') {
        setBlocked(false);
        setNotice(null);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    sync();
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return {
    alertsEnabled: enabled,
    notifPermission: permission,
    alertsBlocked: blocked,
    alertsNotice: notice,
    activeAlerts,
    toggleAlerts: toggle,
    dismissBlocked: () => setBlocked(false),
    dismissNotice: () => setNotice(null),
  };
}
