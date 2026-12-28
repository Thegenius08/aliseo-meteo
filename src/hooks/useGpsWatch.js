import { useEffect, useRef } from 'react';
import { reverseGeocode, saveActiveLocation, isAutoGpsEnabled, setAutoGpsEnabled } from '../services/weatherApi';
import {
  shouldAutoStartGps,
  queryGeolocationState,
  getLocationSetup,
  recordGpsFix,
  recordGpsDenied,
} from '../services/permissions';

// Movimento oltre il quale vale la pena aggiornare località e ricaricare il meteo
const MOVE_DEG = 0.01; // ~1.1 km
// Sotto questa distanza e entro 10 minuti riusiamo il nome già noto (rate-limit geocoder)
const GEOCODE_DEG = 0.045; // ~5 km
const GEOCODE_TTL_MS = 10 * 60 * 1000;

/**
 * Follow GPS continuo e rispettoso dei permessi.
 *
 * Regole (il browser resta l'unica fonte di verità):
 * - parte da solo SOLO se il follow è attivo e lo stato reale lo consente
 *   ('granted', o su Safari senza Permissions API solo se in passato abbiamo
 *   ricevuto fix reali);
 * - con 'prompt' non fa nulla: la richiesta avviene solo su tap dell'utente;
 * - con 'denied' si ferma e non riprova;
 * - se l'utente sceglie una città a mano (follow spento) non parte affatto;
 * - a ogni ritorno in foreground fa una lettura singola (i mobile sospendono
 *   il watch in background) dopo aver ricontrollato lo stato reale.
 *
 * @param {object} location località attiva (per il confronto distanza)
 * @param {(loc: object) => void} onLocation aggiorna la località attiva
 */
export default function useGpsWatch(location, onLocation) {
  const locationRef = useRef(location);

  // Il watcher deve leggere sempre l'ultima località senza ripartire a ogni cambio
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return undefined;
    let isCancelled = false;
    let watchId = null;
    let permStatus = null;
    const lastReverse = { lat: null, lon: null, loc: null, at: 0 };

    function stopWatch() {
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          // ignora
        }
        watchId = null;
      }
    }

    async function applyPosition(latitude, longitude) {
      if (isCancelled || !isAutoGpsEnabled()) return;
      const prev = locationRef.current;
      const latDiff = Math.abs((prev?.latitude ?? 999) - latitude);
      const lonDiff = Math.abs((prev?.longitude ?? 999) - longitude);
      // Fermo: nessun refetch inutile
      if (prev?.isGps && latDiff <= MOVE_DEG && lonDiff <= MOVE_DEG) return;

      let loc = null;
      const geoLatDiff = Math.abs((lastReverse.lat ?? 999) - latitude);
      const geoLonDiff = Math.abs((lastReverse.lon ?? 999) - longitude);
      const freshEnough = Date.now() - lastReverse.at < GEOCODE_TTL_MS;

      if (lastReverse.loc && geoLatDiff <= GEOCODE_DEG && geoLonDiff <= GEOCODE_DEG && freshEnough) {
        loc = { ...lastReverse.loc, latitude, longitude, isGps: true };
      } else {
        try {
          loc = await reverseGeocode(latitude, longitude);
        } catch {
          return;
        }
        if (!loc || isCancelled || !isAutoGpsEnabled()) return;
        loc.isGps = true;
        lastReverse.lat = latitude;
        lastReverse.lon = longitude;
        lastReverse.loc = loc;
        lastReverse.at = Date.now();
      }

      if (isCancelled || !isAutoGpsEnabled()) return;
      locationRef.current = loc;
      onLocation(loc);
      saveActiveLocation(loc);
    }

    function onPosition(pos) {
      // Fix reale dal browser: permesso confermato, follow attivo, setup registrato
      setAutoGpsEnabled(true);
      recordGpsFix();
      applyPosition(pos.coords.latitude, pos.coords.longitude);
    }

    function onError(err) {
      if (err && err.code === 1) {
        // Diniego reale: stop definitivo, niente altri tentativi automatici
        setAutoGpsEnabled(false);
        recordGpsDenied();
        stopWatch();
      }
    }

    function startWatch() {
      if (watchId !== null || isCancelled) return;
      try {
        watchId = navigator.geolocation.watchPosition(onPosition, onError, {
          enableHighAccuracy: false, // cella/wifi: batteria ok, ~1 km basta al meteo
          // maximumAge 0: policy BigDataCloud (posizione corrente, niente cache)
          maximumAge: 0,
          timeout: 20000,
        });
      } catch {
        // geolocalizzazione non disponibile
      }
    }

    async function ensureStarted() {
      if (isCancelled) return;
      const { start } = await shouldAutoStartGps(isAutoGpsEnabled());
      if (isCancelled) return;
      if (start) startWatch();

      // Permesso cambiato dalle impostazioni del browser mentre l'app è viva
      try {
        if (navigator.permissions?.query) {
          permStatus = await navigator.permissions.query({ name: 'geolocation' });
          if (isCancelled) return;
          permStatus.onchange = () => {
            if (isCancelled) return;
            if (permStatus.state === 'granted' && isAutoGpsEnabled()) startWatch();
            if (permStatus.state === 'denied') {
              setAutoGpsEnabled(false);
              recordGpsDenied();
              stopWatch();
            }
          };
        }
      } catch {
        // Safari senza Permissions API: vale la regola del setup registrato
      }
    }

    async function refreshOnce() {
      if (isCancelled || !isAutoGpsEnabled()) return;
      // Ricontrolla lo stato reale prima di leggere: niente popup a sorpresa
      const geoState = await queryGeolocationState();
      if (isCancelled) return;
      if (geoState === 'denied') {
        stopWatch();
        return;
      }
      if (geoState === 'prompt') return;
      if (geoState === 'unknown' && !getLocationSetup().completed) return;
      navigator.geolocation.getCurrentPosition(onPosition, onError, {
        enableHighAccuracy: false,
        maximumAge: 0, // vedi sopra: policy BigDataCloud
        timeout: 15000,
      });
    }

    ensureStarted();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshOnce();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (permStatus) permStatus.onchange = null;
      stopWatch();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
