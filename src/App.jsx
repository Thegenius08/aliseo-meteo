import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import SearchBar from './components/SearchBar';
import WeatherCanvas from './components/WeatherCanvas';
import CurrentWeather from './components/CurrentWeather';
import ConsensusGauge from './components/ConsensusGauge';
import ModelComparison from './components/ModelComparison';
import HourlyForecast from './components/HourlyForecast';
import DailyForecast from './components/DailyForecast';
import WeatherDetails from './components/WeatherDetails';
import ModelInfoModal from './components/ModelInfoModal';
import AccessibilityModal from './components/AccessibilityModal';
import PrivacyModal from './components/PrivacyModal';
import AlertsBanner from './components/AlertsBanner';
import PrecipNowcast from './components/PrecipNowcast';
import ConsensusStrip from './components/ConsensusStrip';
import ReliabilityStrip from './components/ReliabilityStrip';
import Sheet from './components/Sheet';
import { loadForecastData } from './services/forecastClient';
import { countActiveSources } from './services/sources';

// Code splitting: mappa e grafici viaggiano in chunk separati, la Home resta leggera
const WeatherMap = lazy(() => import('./components/WeatherMap'));
const ForecastCharts = lazy(() => import('./components/ForecastCharts'));

function ViewFallback() {
  return (
    <div className="ds-card p-10 flex flex-col items-center gap-3" role="status" aria-label="Caricamento vista">
      <div className="w-10 h-10 rounded-full border-4 border-sky-400/20 border-t-sky-400 animate-spin" />
      <p className="text-xs text-slate-300 font-bold">Caricamento…</p>
    </div>
  );
}
import {
  deriveAlerts,
  getNotificationPermission,
  requestNotificationPermission,
  alertNotifyKey,
} from './services/weatherAlerts';
import {
  ensurePushSubscription,
  updatePushLocation,
  disablePush,
  getPushSubscription,
} from './services/pushClient';
import { notificationCapability } from './services/iosSupport';
import {
  shouldAutoStartGps,
  queryGeolocationState,
  getLocationSetup,
  recordGpsFix,
  recordGpsDenied,
  recordNotificationSetup,
  getNotificationState,
} from './services/permissions.js';
import {
  resolveQuality,
  applyPerfClass,
  detectDeviceTier,
} from './services/perfQuality';
import {
  getA11ySettings,
  saveA11ySettings,
  resetA11ySettings,
  applyA11ySettings,
  isA11yCustomized,
} from './services/accessibility';
import { detectCustomIcon, applyCustomIconToDocument } from './services/customIcon';
import { KEYS, getPreference, setPreference } from './services/storage.js';
import {
  getSavedActiveLocation,
  saveActiveLocation,
  getStoredFavorites,
  saveStoredFavorites,
  isAutoGpsEnabled,
  setAutoGpsEnabled,
  reverseGeocode,
  isAlertsEnabled,
  setAlertsEnabled,
  fetchCurrentGpsLocation,
  getLastGpsError
} from './services/weatherApi';
import { gpsErrorGuidance } from './services/iosSupport';
import { getWeatherInfo } from './utils/weatherCodes';
import { AlertCircle, Sparkles, MapPin } from 'lucide-react';

/* eslint-disable no-undef */
const version = __APP_VERSION__;



function getTimePartsForZone(timeZone = 'auto') {
  const safeZone = timeZone && timeZone !== 'auto'
    ? timeZone
    : Intl.DateTimeFormat().resolvedOptions().timeZone;

  try {
    const parts = new Intl.DateTimeFormat('it-IT', {
      timeZone: safeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());

    const hour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
    const minute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
    return { hour, minute };
  } catch {
    const now = new Date();
    return { hour: now.getHours(), minute: now.getMinutes() };
  }
}

function minutesFromSolarTime(value, fallback) {
  if (!value) return fallback;
  const match = String(value).match(/T(\d{2}):(\d{2})/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.getHours() * 60 + date.getMinutes();
}

export default function App() {
  const [favorites, setFavorites] = useState(() => getStoredFavorites());
  // Inizializza la località dall'ultima zona attiva memorizzata in LocalStorage
  const [location, setLocation] = useState(() => getSavedActiveLocation());
  // Unità di misura persistita nel registry centrale (default 'C' se assente/corrotta)
  const [unit, setUnit] = useState(() => getPreference(KEYS.UNIT));

  const [weatherData, setWeatherData] = useState(null);
  const [airQuality, setAirQuality] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  // Sheet aperti: 'search' | 'settings' | 'consensus' | null (un livello sopra la Home)
  const [sheet, setSheet] = useState(null);

  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isA11yOpen, setIsA11yOpen] = useState(false);
  const [a11y, setA11y] = useState(() => getA11ySettings());
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  // Icona SOLO da cartella app-icon/: niente picker dentro l'app
  const [customIcon, setCustomIcon] = useState(null);

  // Rileva i PNG in app-icon/ all'avvio e a ogni ritorno in app:
  // basta appoggiare i file (e ricaricare) per vederli subito ovunque
  useEffect(() => {
    let alive = true;
    async function probe() {
      try {
        const found = await detectCustomIcon();
        if (!alive) return;
        if (found) {
          setCustomIcon(found);
          applyCustomIconToDocument(found);
        } else {
          setCustomIcon(null);
        }
      } catch {
        if (alive) setCustomIcon(null);
      }
    }
    probe();
    const onVis = () => {
      if (document.visibilityState === 'visible') probe();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Applica preferenze accessibilità a <html> e persistile
  useEffect(() => {
    applyA11ySettings(a11y);
    saveA11ySettings(a11y);
  }, [a11y]);

  const handleA11yChange = useCallback((patch) => {
    setA11y((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleA11yReset = useCallback(() => {
    setA11y(resetA11ySettings());
  }, []);

  // Qualità grafica adattiva: rilevata una volta dal dispositivo, poi l'utente
  // può forzarla da Accessibilità (a11y.quality). Canvas e CSS seguono da soli.
  const deviceTier = useMemo(() => detectDeviceTier(), []);
  const [gfxTier, setGfxTier] = useState('high');
  useEffect(() => {
    const tier = resolveQuality(a11y.quality);
    setGfxTier(tier);
    applyPerfClass(tier);
  }, [a11y.quality]);

  // --- Avvisi allerta meteo sulla posizione attuale ---
  const [alertsEnabled, setAlertsEnabledState] = useState(() => isAlertsEnabled());
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [alertsBlocked, setAlertsBlocked] = useState(false);
  // Guida iOS: 'ios-too-old' | 'ios-needs-install' | 'unsupported' | null
  const [alertsNotice, setAlertsNotice] = useState(null);

  // Allerte derivate dal consenso già scaricato (segue il GPS da solo)
  const activeAlerts = useMemo(() => deriveAlerts(weatherData), [weatherData]);

  // Un solo gesto: alla prima attivazione chiede il permesso, poi resta tutto da solo.
  // In più iscrive il dispositivo al Web Push (se push-server raggiungibile e HTTPS):
  // da lì gli avvisi gravi arrivano anche a web app chiusa.
  // Su iOS senza notifiche di sistema (15.x o non installata) attiva comunque
  // il banner in-app — che funziona sempre — e spiega come sbloccare il resto.
  const handleToggleAlerts = useCallback(async () => {
    if (alertsEnabled) {
      setAlertsEnabled(false);
      setAlertsEnabledState(false);
      setAlertsBlocked(false);
      setAlertsNotice(null);
      recordNotificationSetup(false);
      disablePush();
      return;
    }
    const cap = notificationCapability();
    if (cap.level !== 'full') {
      // Niente permesso da chiedere qui: banner in-app + guida, flusso concluso
      setAlertsEnabled(true);
      setAlertsEnabledState(true);
      setAlertsBlocked(false);
      setAlertsNotice(cap.reason);
      recordNotificationSetup(true);
      return;
    }
    // Unico punto dell'app dove il permesso viene RICHIESTO: solo su tap.
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      setAlertsEnabled(true);
      setAlertsEnabledState(true);
      setAlertsBlocked(false);
      setAlertsNotice(null);
      recordNotificationSetup(true);
      ensurePushSubscription(locationRef.current);
    } else {
      // Permesso negato o finestra chiusa: resta spento e spiega come sbloccarlo
      setAlertsEnabled(false);
      setAlertsEnabledState(false);
      setAlertsBlocked(true);
      recordNotificationSetup(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertsEnabled]);

  // Riapertura con allerte già attive e permesso già concesso: riattiva in
  // silenzio la sottoscrizione push (può essere scaduta) SENZA richiedere nulla.
  useEffect(() => {
    if (!alertsEnabled) return;
    let alive = true;
    (async () => {
      try {
        if (getNotificationState() !== 'granted') return;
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
  }, [alertsEnabled]);

  const [updatedAt, setUpdatedAt] = useState(null);
  const [staleData, setStaleData] = useState(false);

  // Carica i dati meteo per la località attiva: rete con retry, altrimenti
  // ultima cache valida con età dichiarata; errore solo se non c'è nulla.
  const loadWeatherData = useCallback(async (loc, refreshOnly = false) => {
    if (!loc) return;
    if (refreshOnly) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const { forecast, aqi, updatedAt: ts, stale } = await loadForecastData(loc);
      setWeatherData(forecast);
      setAirQuality(aqi);
      setUpdatedAt(ts);
      setStaleData(stale);
      if (stale) {
        setError('stale'); // segnale interno: mostra dati datati, non schermata d'errore
      }
    } catch (err) {
      console.error('Errore caricamento dati meteo:', err);
      setError('Impossibile caricare i dati meteorologici per questa località. Verifica la connessione e riprova.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Derivati di vista: fonti davvero attive dal consenso
  const sourceCount = useMemo(() => countActiveSources(weatherData), [weatherData]);

  // Gestione cambio località con salvataggio persistente in memoria.
  // Se l'utente sceglie a mano una città, il follow GPS si mette in pausa
  // (si riattiva da solo al prossimo tap sul tasto GPS); se è il GPS,
  // il follow resta attivo per sempre.
  const handleSelectLocation = (loc) => {
    if (!loc) return;
    setAutoGpsEnabled(!!loc.isGps);
    setLocation(loc);
    saveActiveLocation(loc);
    setSheet(null); // scelta un luogo → lo sheet si chiude sulla Home
  };

  // GPS in un tap, anche dal menu: condivide la logica del tasto GPS interno
  const [gpsLocating, setGpsLocating] = useState(false);
  const handleGpsLocate = async () => {
    setGpsLocating(true);
    try {
      const loc = await fetchCurrentGpsLocation(false);
      if (loc) {
        handleSelectLocation(loc);
      } else {
        alert(gpsErrorGuidance(getLastGpsError()));
      }
    } finally {
      setGpsLocating(false);
    }
  };

  // Caricamento dati meteo ogni volta che cambia la località attiva
  useEffect(() => {
    loadWeatherData(location);
  }, [location, loadWeatherData]);

  // GPS continuo: basta UN solo tap sul tasto GPS (o un permesso già concesso) e da lì
  // in poi la posizione resta aggiornata da sola, per sempre, senza ricliccare nulla:
  // - watchPosition segue gli spostamenti in tempo reale mentre l'app è aperta
  // - una lettura singola scatta a ogni ritorno in foreground (i mobile mettono in pausa il watch)
  // - gli aggiornamenti sotto ~1km vengono ignorati per non ricaricare il meteo a vuoto
  // - il reverse-geocoding è limitato (riuso del nome sotto ~5km / 10 min) per i rate-limit
  // - non parte MAI un popup di permesso all'avvio a chi non ha mai premuto GPS
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let isCancelled = false;
    let watchId = null;
    let permStatus = null;
    const lastReverse = { lat: null, lon: null, loc: null, at: 0 };
    const MOVE_DEG = 0.01; // ~1.1 km: sopra → aggiorna località e ricarica meteo
    const GEOCODE_DEG = 0.045; // ~5 km e 10 min: sotto → riusa il nome senza richiamare il geocoder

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

    async function applyGpsPosition(latitude, longitude) {
      if (isCancelled || !isAutoGpsEnabled()) return;
      const prev = locationRef.current;
      const latDiff = Math.abs((prev?.latitude ?? 999) - latitude);
      const lonDiff = Math.abs((prev?.longitude ?? 999) - longitude);
      if (prev?.isGps && latDiff <= MOVE_DEG && lonDiff <= MOVE_DEG) return; // fermo: niente refetch

      let loc = null;
      const geoLatDiff = Math.abs((lastReverse.lat ?? 999) - latitude);
      const geoLonDiff = Math.abs((lastReverse.lon ?? 999) - longitude);
      const freshEnough = Date.now() - lastReverse.at < 10 * 60 * 1000;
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
      setLocation(loc);
      saveActiveLocation(loc);
    }

    function onPosition(pos) {
      // Fix REALE dal browser: permesso confermato, follow attivo, setup registrato
      setAutoGpsEnabled(true);
      recordGpsFix();
      applyGpsPosition(pos.coords.latitude, pos.coords.longitude);
    }

    function onError(err) {
      if (err && err.code === 1) {
        // Diniego REALE: smetti di seguire, registra, e non riprovare da solo
        setAutoGpsEnabled(false);
        recordGpsDenied();
        stopWatch();
      }
    }

    function startWatch() {
      if (watchId !== null || isCancelled) return;
      try {
        watchId = navigator.geolocation.watchPosition(onPosition, onError, {
          enableHighAccuracy: false, // cella/wifi: batteria ok, ~1 km basta per il meteo
          maximumAge: 60000,
          timeout: 20000,
        });
      } catch {
        // geolocalizzazione non disponibile
      }
    }

    async function ensureStarted() {
      if (isCancelled) return;
      // Macchina a stati centralizzata: parte da solo SOLO se il browser dice
      // 'granted' (silenzioso) o se su Safari avevamo già fix reali. Con
      // 'prompt' non si fa nulla (niente popup all'apertura), con 'denied'
      // ci si ferma. Il browser resta l'unica fonte di verità.
      const { start } = await shouldAutoStartGps(isAutoGpsEnabled());
      if (isCancelled) return;
      if (start) startWatch();

      // Cambio manuale dalle impostazioni del browser mentre l'app vive
      try {
        if (navigator.permissions?.query) {
          permStatus = await navigator.permissions.query({ name: 'geolocation' });
          if (isCancelled) return;
          permStatus.onchange = () => {
            if (isCancelled) return;
            if (permStatus.state === 'granted') startWatch();
            if (permStatus.state === 'denied') {
              setAutoGpsEnabled(false);
              recordGpsDenied();
              stopWatch();
            }
          };
        }
      } catch {
        // query() non supportata (Safari): vale la regola dello setup registrato
      }
    }

    async function refreshOnce() {
      if (isCancelled || !isAutoGpsEnabled()) return;
      // Ricontrolla lo stato reale prima di leggere: se nel frattempo è
      // diventato 'prompt'/'denied', non si tocca nulla (niente popup).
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
        maximumAge: 120000,
        timeout: 15000,
      });
    }

    ensureStarted();

    // Ritorna in foreground dallo sfondo → una lettura singola (il watch sui mobile dorme)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshOnce();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (permStatus) permStatus.onchange = null;
      stopWatch();
    };
  }, []);

  // Notifiche allerte meteo sulla posizione attuale: banner in-app sempre visibile
  // + notifica di sistema (solo livelli alta/estrema) una sola volta per zona.
  // Si attivano da sole a ogni nuovo consenso (cambio GPS, ricerca, refresh).
  const shownAlertsRef = useRef(new Set());
  useEffect(() => {
    if (!alertsEnabled || !location || activeAlerts.length === 0) return;
    if (getNotificationPermission() !== 'granted') return;
    activeAlerts
      .filter((a) => a.severity !== 'moderata')
      .slice(0, 3)
      .forEach((alert) => {
        const key = alertNotifyKey(alert, location);
        if (shownAlertsRef.current.has(key)) return;
        shownAlertsRef.current.add(key);
        try {
          new Notification(`⚠️ ${alert.title}`, {
            body: alert.description,
            icon: './icons/icon-192.png',
            tag: key,
          });
        } catch {
          // Safari nega le Notification fuori dalle web-app installate: resta il banner
        }
      });
  }, [activeAlerts, alertsEnabled, location]);

  // Il push-server segue gli spostamenti: a ogni cambio zona aggiorna in silenzio
  // la posizione legata alla sottoscrizione, così gli avvisi a web app chiusa
  // arrivano sempre per dove sei davvero (non per dove eri ieri)
  const lastPushLocRef = useRef('');
  useEffect(() => {
    if (!alertsEnabled || !location?.latitude) return;
    const key = `${Number(location.latitude).toFixed(1)}_${Number(location.longitude).toFixed(1)}`;
    if (lastPushLocRef.current === key) return;
    lastPushLocRef.current = key;
    updatePushLocation(location);
  }, [alertsEnabled, location]);

  // Se l'utente cambia il permesso dalle impostazioni del browser mentre è via,
  // al ritorno lo rileggiamo senza rifare controlli inutili. Se nel frattempo
  // le notifiche risultano concesse, gli avvisi guida non servono più.
  useEffect(() => {
    const syncPerm = () => {
      const perm = getNotificationPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        setAlertsBlocked(false);
        setAlertsNotice(null);
      }
    };
    const handlePermVisibility = () => {
      if (document.visibilityState === 'visible') syncPerm();
    };
    document.addEventListener('visibilitychange', handlePermVisibility);
    syncPerm();
    return () => document.removeEventListener('visibilitychange', handlePermVisibility);
  }, []);

  // Gestione unità di misura: salva subito nel registry centrale
  const handleToggleUnit = () => {
    const nextUnit = unit === 'C' ? 'F' : 'C';
    setUnit(nextUnit);
    setPreference(KEYS.UNIT, nextUnit);
  };


  // Gestione Preferiti
  const isCurrentFavorite = favorites.some(
    f => f.id === location?.id || (Math.abs(f.latitude - (location?.latitude || 0)) < 0.01 && Math.abs(f.longitude - (location?.longitude || 0)) < 0.01)
  );

  const handleToggleFavorite = () => {
    let updated;
    if (isCurrentFavorite) {
      updated = favorites.filter(f => f.id !== location.id);
    } else {
      updated = [location, ...favorites];
    }
    setFavorites(updated);
    saveStoredFavorites(updated);
  };

  const handleRemoveFavorite = (id) => {
    const updated = favorites.filter(f => f.id !== id);
    setFavorites(updated);
    saveStoredFavorites(updated);
  };

  const handleAddFavorite = (loc) => {
    if (!favorites.some(f => f.id === loc.id)) {
      const updated = [loc, ...favorites];
      setFavorites(updated);
      saveStoredFavorites(updated);
    }
  };

  // Determina il tema di sfondo dinamico e il tipo di particelle
  const current = weatherData?.current;
  const todayDaily = weatherData?.daily?.[0];
  const weatherInfo = getWeatherInfo(current?.weatherCode, current?.isDay);

  const sunrise = todayDaily?.sunrise;
  const sunset = todayDaily?.sunset;

  const getDynamicBgClass = () => {
    if (weatherInfo.type === 'rain') return 'bg-weather-rainy';
    if (weatherInfo.type === 'storm') return 'bg-weather-stormy';
    if (weatherInfo.type === 'snow') return 'bg-weather-snowy';
    if (weatherInfo.type === 'fog') return 'bg-weather-foggy';
    if (weatherInfo.type === 'cloudy') return 'bg-weather-cloudy';

    const zonedTime = getTimePartsForZone(location?.timezone);
    const nowMins = zonedTime.hour * 60 + zonedTime.minute;

    const riseMins = minutesFromSolarTime(sunrise, 6 * 60 + 30);
    const setMins = minutesFromSolarTime(sunset, 20 * 60 + 15);

    if (nowMins >= riseMins - 45 && nowMins <= riseMins + 60) return 'bg-weather-sunrise';
    if (nowMins > riseMins + 60 && nowMins < setMins - 60) return 'bg-weather-sunny';
    if (nowMins >= setMins - 60 && nowMins <= setMins + 45) return 'bg-weather-sunset';
    if (nowMins > setMins + 45 && nowMins <= setMins + 90) return 'bg-weather-dusk';
    return 'bg-weather-clear-night';
  };

  const bgClass = getDynamicBgClass();

  return (
    <div className={`min-h-[100dvh] relative overflow-x-hidden ${bgClass} transition-all duration-1000 font-sans selection:bg-sky-500 selection:text-white`}>
      {/* Dynamic Atmospheric Canvas (Sunrise, Sun, Sunset, Stars, Rain, Thunderstorm, Snow, Fog) */}
      <WeatherCanvas
        weatherType={weatherInfo.type}
        isDay={current?.isDay ?? true}
        sunrise={sunrise}
        sunset={sunset}
        timezone={location?.timezone}
        reducedMotion={a11y.reduceMotion}
        quality={gfxTier}
      />
      {/* Grana filmica sopra lo sfondo (sotto i contenuti), effetto cinema */}
      <div className="film-grain" aria-hidden="true" />

      {/* Main App Container */}
      <div className="relative z-10 flex flex-col min-h-[100dvh]">
        {/* Navbar */}
        <Navbar
          unit={unit}
          onToggleUnit={handleToggleUnit}
          onOpenInfo={() => setIsInfoOpen(true)}
          onOpenAccessibility={() => setIsA11yOpen(true)}
          a11yActive={isA11yCustomized(a11y)}
          customIconUrl={customIcon ? (customIcon.nav || customIcon.icon180 || customIcon.icon192 || customIcon.icon512) : null}
          alertsEnabled={alertsEnabled}
          alertsCount={activeAlerts.length}
          alertsPermission={notifPermission}
          onToggleAlerts={handleToggleAlerts}
          sourceCount={sourceCount}
          onOpenSearch={() => setSheet('search')}
          onOpenSettings={() => setSheet('settings')}
          onLocateGps={handleGpsLocate}
          gpsLocating={gpsLocating}
          currentLocation={location}
        />

        {/* Main Body */}
        <main className="flex-1 px-3 sm:px-6 md:px-8 py-2.5 sm:py-4 pb-8 max-w-7xl mx-auto w-full space-y-4 sm:space-y-6">
          {/* Loading State */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-4">
              <div className="relative">
                <div className="w-14 sm:w-16 h-14 sm:h-16 rounded-full border-4 border-sky-400/20 border-t-sky-400 animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Sparkles size={18} className="text-sky-300 animate-pulse" />
                </div>
              </div>
              <div className="text-center space-y-1 px-4">
                <h3 className="font-extrabold text-base sm:text-lg text-white">
                  Consenso Statistico 21 Fonti in Corso...
                </h3>
                <p className="text-xs text-slate-300">
                  Interrogazione di 3BMeteo, Aeronautica Militare, ItaliaMeteo 2km, ECMWF, ICON, GFS, Météo-France, UKMO, KNMI, JMA...
                </p>
              </div>
            </div>
          ) : error && error !== 'stale' ? (
            /* Error State: solo quando non c'è proprio niente da mostrare */
            <div className="ds-card p-6 sm:p-8 text-center max-w-xl mx-auto" role="alert">
              <div className="w-12 h-12 mx-auto rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center">
                <AlertCircle size={26} />
              </div>
              <h3 className="mt-3 font-bold text-lg text-white">Non riesco ad aggiornare la previsione</h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">{error}</p>
              <button
                onClick={() => loadWeatherData(location)}
                className="ds-btn-primary mt-4"
              >
                Riprova
              </button>
            </div>
          ) : (
            /* Viste: prima la risposta, poi il dettaglio, poi il dato tecnico */
            <>
              {/* Avviso se le notifiche risultano bloccate dal browser */}
              {alertsBlocked && (
                <div
                  role="alert"
                  className="liquid-glass p-3.5 sm:p-4 rounded-2xl border-amber-400/50 bg-amber-500/10 flex items-start gap-2.5 text-xs text-amber-100"
                >
                  <AlertCircle size={17} className="text-amber-300 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <strong className="text-amber-200">Notifiche bloccate dal browser.</strong>{' '}
                    Gli avvisi restano visibili qui dentro, ma per riceverli anche a schermo spento
                    consenti le notifiche nelle impostazioni del sito e ritocca il tasto Allerte.
                  </div>
                  <button
                    onClick={() => setAlertsBlocked(false)}
                    aria-label="Nascondi avviso notifiche bloccate"
                    className="px-3 py-1.5 rounded-xl bg-slate-900/60 border border-white/20 text-slate-100 font-bold hover:bg-slate-800 transition min-h-[36px]"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* Guida iOS: niente notifiche di sistema qui, ma banner sempre attivi */}
              {alertsNotice && !alertsBlocked && (
                <div
                  role="status"
                  className="liquid-glass p-3.5 sm:p-4 rounded-2xl border-sky-400/50 bg-sky-500/10 flex items-start gap-2.5 text-xs text-sky-100"
                >
                  <AlertCircle size={17} className="text-sky-300 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <strong className="text-sky-200">Allerte attive qui nell&apos;app.</strong>{' '}
                    {alertsNotice === 'ios-too-old' && (
                      <>Su iOS 15 e precedenti le notifiche di sistema non esistono per nessuno: aggiorna a iOS 16.4+ per riceverle a schermo spento.</>
                    )}
                    {alertsNotice === 'ios-needs-install' && (
                      <>Per riceverle a schermo spento: Safari → Condividi → Aggiungi alla schermata Home, riapri l&apos;app da lì e ritocca Allerte.</>
                    )}
                    {alertsNotice === 'unsupported' && (
                      <>Questo browser non supporta le notifiche di sistema: gli avvisi restano visibili qui dentro.</>
                    )}
                  </div>
                  <button
                    onClick={() => setAlertsNotice(null)}
                    aria-label="Nascondi avviso"
                    className="px-3 py-1.5 rounded-xl bg-slate-900/60 border border-white/20 text-slate-100 font-bold hover:bg-slate-800 transition min-h-[36px]"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* HOME — un'unica esperienza continua: eroe, ore, pioggia, giorni, dettagli */}
                <CurrentWeather
                  location={location}
                  current={weatherData?.current}
                  daily={weatherData?.daily}
                  unit={unit}
                  sourceCount={sourceCount}
                  updatedAt={updatedAt}
                  stale={staleData}
                  isFavorite={isCurrentFavorite}
                  onToggleFavorite={handleToggleFavorite}
                  onRefresh={() => loadWeatherData(location, true)}
                  isRefreshing={isRefreshing}
                />

                {activeAlerts.length > 0 && (
                  <AlertsBanner
                    alerts={activeAlerts}
                    locationName={location?.label || location?.name || ''}
                  />
                )}

                <HourlyForecast
                  hourly={weatherData?.hourly}
                  daily={weatherData?.daily}
                  unit={unit}
                  timezone={location?.timezone}
                />

                <PrecipNowcast
                  hourly={weatherData?.hourly}
                  minutely15={weatherData?.minutely15}
                  timezone={location?.timezone}
                  locationName={location?.label || location?.name || ''}
                />

                <DailyForecast
                  daily={weatherData?.daily}
                  hourly={weatherData?.hourly}
                  unit={unit}
                />

                <WeatherDetails
                  current={weatherData?.current}
                  daily={weatherData?.daily}
                  airQuality={airQuality}
                  unit={unit}
                />

                <Suspense fallback={<ViewFallback />}>
                  <WeatherMap
                    location={location}
                    current={weatherData?.current}
                    unit={unit}
                    timezone={location?.timezone}
                    hasPrecip={
                      (weatherData?.current?.precipitationProbability || 0) >= 40 ||
                      (weatherData?.current?.precipitation || 0) > 0.2
                    }
                  />
                </Suspense>

                <ConsensusStrip
                  confidence={weatherData?.current?.confidence}
                  sourceCount={sourceCount}
                  onOpen={() => setSheet('consensus')}
                />
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="w-full relative z-30 pt-8 pb-[max(env(safe-area-inset-bottom,0px),2rem)] px-4 sm:px-6 md:px-8 border-t border-white/15 mt-12 bg-slate-950/50 backdrop-blur-2xl text-xs text-slate-400">
          <div className="max-w-7xl mx-auto flex flex-col items-center gap-5">
            <div className="flex flex-col items-center gap-2">
              <span className="text-lg font-black text-white tracking-tight text-contrast">Aliseo</span>
              <span className="flex items-center gap-2 text-xs text-slate-300">
                Version {version}
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-black uppercase tracking-wider">
                  Beta
                </span>
              </span>
              <span className="text-slate-300 text-xs">Motore statistico su {sourceCount || 21} fonti attive</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
              <span>🇮🇹 3B Meteo</span>
              <span>🇮🇹 Aeronautica Militare</span>
              <span>🇮🇹 ItaliaMeteo ARPAE 2km</span>
              <span>🇪🇺 ECMWF IFS 0.25°</span>
              <span>🇪🇺 ECMWF AIFS</span>
              <span>🇩🇪 ICON Seamless</span>
              <span>🇩🇪 ICON Global</span>
              <span>🇩🇪 ICON EU</span>
              <span>🇩🇪 ICON D2</span>
              <span>🇺🇸 GFS Seamless</span>
              <span>🇺🇸 GFS Global</span>
              <span>🇫🇷 Météo-France Seamless</span>
              <span>🇫🇷 ARPEGE World</span>
              <span>🇨🇦 GEM Seamless</span>
              <span>🇨🇦 GEM Global</span>
              <span>🇬🇧 UK Met Office</span>
              <span>🇳🇱 KNMI AROME</span>
              <span>🇩🇰 DMI Harmonie</span>
              <span>🇳🇴 MET Norway</span>
              <span>🇯🇵 JMA</span>
              <span>🇨🇳 CMA GRAPES</span>
            </div>

            <div className="pt-3 border-t border-white/10 w-full flex flex-col items-center gap-2">
              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                Dati meteo: <a className="underline underline-offset-2 hover:text-sky-300" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo.com</a>
                {' '}• Radar: <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>
                {' '}• Mappe: <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.esri.com/" target="_blank" rel="noopener noreferrer">Esri</a>
                {' '}• Geocoding: BigDataCloud
              </p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsPrivacyOpen(true)}
                  className="text-[11px] font-bold text-slate-300 underline underline-offset-2 hover:text-white transition min-h-[32px] px-2"
                >
                  Privacy e dati
                </button>
                <span className="text-sm font-black bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent tracking-widest uppercase animate-pulse-slow">
                  by Fvma
                </span>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Sheet: cerca località, GPS, recenti, preferiti */}
      <Sheet
        open={sheet === 'search'}
        onClose={() => setSheet(null)}
        title="Cerca località"
        subtitle="Città, GPS, recenti e preferiti"
        icon={(
          <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
            <MapPin size={18} />
          </span>
        )}
      >
        <div className="space-y-4">
          <SearchBar
            onSelectLocation={handleSelectLocation}
            currentLocation={location}
          />
          {location && !isCurrentFavorite && (
            <button
              type="button"
              onClick={() => handleAddFavorite(location)}
              className="ds-btn-primary w-full"
            >
              Salva “{location.name}” nei preferiti
            </button>
          )}
          <div>
            <h3 className="ds-eyebrow">Preferiti</h3>
            {favorites.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                Nessun preferito: tocca il cuore su una località per ritrovarla qui in un tap.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {favorites.map((fav) => {
                  const selected = fav.id === location?.id;
                  return (
                    <li
                      key={fav.id || `${fav.latitude}_${fav.longitude}`}
                      className={`flex items-center gap-2 p-2.5 rounded-2xl border transition ${
                        selected ? 'border-sky-400/60 bg-sky-500/10' : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectLocation(fav)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <span className="block text-sm font-bold text-white truncate">{fav.name}</span>
                        <span className="block text-[11px] text-slate-400 truncate">
                          {[fav.admin1, fav.country].filter(Boolean).join(', ')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveFavorite(fav.id)}
                        aria-label={`Rimuovi ${fav.name} dai preferiti`}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center flex-shrink-0"
                      >
                        ✕
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </Sheet>

      {/* Sheet: impostazioni e trasparenza */}
      <Sheet
        open={sheet === 'settings'}
        onClose={() => setSheet(null)}
        title="Impostazioni"
        subtitle={`Aliseo ${version} • beta`}
        icon={(
          <span className="p-2 rounded-xl bg-slate-500/20 text-slate-200 border border-white/20 flex-shrink-0">
            <span aria-hidden="true" className="block w-[18px] h-[18px] text-center font-black">⚙</span>
          </span>
        )}
      >
        <div className="space-y-2">
          <button
            type="button"
            role="switch"
            aria-checked={alertsEnabled}
            onClick={handleToggleAlerts}
            className="ds-row-btn"
          >
            <span className="p-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-400/40 flex-shrink-0">
              <AlertCircle size={16} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-white">Allerte meteo</span>
              <span className="block text-[11px] text-slate-400">
                {alertsEnabled
                  ? (notifPermission === 'granted' ? 'Attive, anche a schermo spento' : 'Attive qui nell\u2019app')
                  : 'Spente — avvisami di pioggia forte e fenomeni'}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors ${alertsEnabled ? 'bg-sky-500' : 'bg-slate-700'}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${alertsEnabled ? 'left-[22px]' : 'left-0.5'}`} />
            </span>
          </button>

          <button type="button" onClick={() => { setSheet(null); setIsA11yOpen(true); }} className="ds-row-btn">
            <span className="flex-1 min-w-0 text-left">
              <span className="block text-sm font-bold text-white">Accessibilità e qualità grafica</span>
              <span className="block text-[11px] text-slate-400">Testo, contrasto, animazioni, prestazioni</span>
            </span>
            <span aria-hidden="true" className="text-slate-500">›</span>
          </button>

          <button type="button" onClick={() => { setSheet(null); setIsInfoOpen(true); }} className="ds-row-btn">
            <span className="flex-1 min-w-0 text-left">
              <span className="block text-sm font-bold text-white">Come funziona il consenso</span>
              <span className="block text-[11px] text-slate-400">Le {sourceCount || 21} fonti e la statistica</span>
            </span>
            <span aria-hidden="true" className="text-slate-500">›</span>
          </button>

          <button type="button" onClick={() => { setSheet(null); setIsPrivacyOpen(true); }} className="ds-row-btn">
            <span className="flex-1 min-w-0 text-left">
              <span className="block text-sm font-bold text-white">Privacy e dati</span>
              <span className="block text-[11px] text-slate-400">Cosa raccoglie l&apos;app e dove va a finire</span>
            </span>
            <span aria-hidden="true" className="text-slate-500">›</span>
          </button>
        </div>
      </Sheet>

      {/* Sheet: dettaglio tecnico del consenso (modelli, dispersione, outlier) */}
      <Sheet
        open={sheet === 'consensus'}
        onClose={() => setSheet(null)}
        title={sourceCount ? `Accordo su ${sourceCount} fonti` : 'Accordo modelli'}
        subtitle="Dispersione, modelli dominanti e anomalie"
        wide
        icon={(
          <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/40 flex-shrink-0">
            <Sparkles size={18} />
          </span>
        )}
      >
        <div className="space-y-4">
          <ConsensusGauge
            confidence={weatherData?.current?.confidence}
            stdDev={weatherData?.current?.tempStdDev}
            outliers={weatherData?.current?.outliers}
            sourceCount={sourceCount}
            onOpenInfo={() => { setSheet(null); setIsInfoOpen(true); }}
          />
          <ModelComparison
            current={weatherData?.current}
            unit={unit}
            activeCount={sourceCount}
            onOpenInfo={() => { setSheet(null); setIsInfoOpen(true); }}
          />
          <Suspense fallback={<ViewFallback />}>
            <ForecastCharts
              hourly={weatherData?.hourly}
              unit={unit}
            />
          </Suspense>
          <ReliabilityStrip daily={weatherData?.daily} />
        </div>
      </Sheet>

      {/* Model Info Modal */}
      <ModelInfoModal
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />

      {/* Accessibility Modal */}
      <AccessibilityModal
        isOpen={isA11yOpen}
        onClose={() => setIsA11yOpen(false)}
        settings={a11y}
        onChange={handleA11yChange}
        onReset={handleA11yReset}
        detectedQuality={deviceTier}
      />

      {/* Privacy Modal */}
      <PrivacyModal
        isOpen={isPrivacyOpen}
        onClose={() => setIsPrivacyOpen(false)}
      />
    </div>
  );
}
