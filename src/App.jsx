import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import WeatherCanvas from './components/WeatherCanvas';
import CurrentWeather from './components/CurrentWeather';
import HourlyForecast from './components/HourlyForecast';
import DailyForecast from './components/DailyForecast';
import WeatherDetails from './components/WeatherDetails';
import AlertsBanner from './components/AlertsBanner';
import PrecipNowcast from './components/PrecipNowcast';
import ConsensusStrip from './components/ConsensusStrip';
// Sheet e modali: chunk separati, scaricati solo alla prima apertura.
// (La Home resta leggera: nessun costo finché restano chiusi.)
const SearchSheet = lazy(() => import('./components/sheets/SearchSheet'));
const SettingsSheet = lazy(() => import('./components/sheets/SettingsSheet'));
const ConsensusSheet = lazy(() => import('./components/sheets/ConsensusSheet'));
const DeveloperSheet = lazy(() => import('./components/sheets/DeveloperSheet'));
const ModelInfoModal = lazy(() => import('./components/ModelInfoModal'));
const AccessibilityModal = lazy(() => import('./components/AccessibilityModal'));
const PrivacyModal = lazy(() => import('./components/PrivacyModal'));
import { loadForecastData, readForecastCache } from './services/forecastClient';
import useNowTick from './hooks/useNowTick';
import useGpsWatch from './hooks/useGpsWatch';
import useAlerts from './hooks/useAlerts';
import useForecastConfidence from './hooks/useForecastConfidence';
import LazyMount from './components/LazyMount';
import { SectionErrorBoundary } from './components/ErrorBoundary';
import Footer from './components/Footer';
import { countActiveSources } from './services/sources';
import { resolveFlags } from './services/weather/config/featureFlags.js';
import { LiquidGlassProvider } from './components/glass/index.js';

// Code splitting: mappa e grafici viaggiano in chunk separati, la Home resta leggera.
// Retry singolo sul chunk: dopo un deploy un primo fetch puo' fallire (hash
// cambiati / rete): senza retry l'errore saliva al boundary globale e
// scorrendo fino alla mappa l'intera app mostrava "Qualcosa e' andato storto".
function loadWeatherMap(_attempt) { // _attempt: ogni valore = nuovo lazy, fetch ritentato
  return lazy(() =>
    import('./components/WeatherMap').catch(
      () => new Promise((resolve) => { setTimeout(resolve, 600); })
        .then(() => import('./components/WeatherMap'))
    )
  );
}
// Pannello "Avvisi e funzioni iOS": caricato solo alla prima apertura.
const NotificationsSheet = lazy(() => import('./components/sheets/NotificationsSheet'));

function ViewFallback() {
  return (
    <div className="ds-card p-10 flex flex-col items-center gap-3" role="status" aria-label="Caricamento vista">
      <div className="w-10 h-10 rounded-full border-4 border-sky-400/20 border-t-sky-400 animate-spin" />
      <p className="text-xs text-slate-300 font-bold">Caricamento…</p>
    </div>
  );
}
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
import { getNotifPrefs } from './services/notificationPrefs.js';
import { planWeatherNotifications } from './services/weatherNotificationPlanner.js';
import {
  isNativeApp,
  scheduleNativeNotifications,
  cancelNativeNotifications,
  onNativeEvent,
} from './services/nativeBridge.js';
import {
  getSavedActiveLocation,
  saveActiveLocation,
  getStoredFavorites,
  saveStoredFavorites,
  isSameLocation,
  setAutoGpsEnabled,
  fetchCurrentGpsLocation,
  getLastGpsError
} from './services/weatherApi';
import { gpsErrorGuidance } from './services/iosSupport';
import { AlertCircle, Sparkles } from 'lucide-react';
import {
  resolveWeatherDisplay,
  backgroundClassFor,
  shouldShowJevBadge,
} from './services/weather/display/weatherDisplay';

/* eslint-disable no-undef */
const version = __APP_VERSION__;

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
  // Tentativo mappa: al "Riprova" della sezione si ricrea il lazy, altrimenti
  // React.lazy riproporrebbe la stessa promise rigettata (chunk 404 post-deploy).
  const [mapAttempt, setMapAttempt] = useState(0);
  const WeatherMap = useMemo(() => loadWeatherMap(mapAttempt), [mapAttempt]);

  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isA11yOpen, setIsA11yOpen] = useState(false);
  const [a11y, setA11y] = useState(() => getA11ySettings());
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState(() => getNotifPrefs());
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

  // Avvisi meteo nativi: quando cambiano dati/preferenze e siamo nell'app iOS,
  // riprogramma le notifiche locali. Sul web è un no-op sicuro.
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    let alive = true;
    (async () => {
      if (!notifPrefs.enabled || !weatherData?.hourly?.length) {
        await cancelNativeNotifications();
        return;
      }
      const events = planWeatherNotifications({
        weatherData,
        prefs: notifPrefs,
        timezone: location?.timezone || 'auto',
        locationKey: location?.id || location?.name || 'loc',
      });
      if (alive) await scheduleNativeNotifications(events);
    })();
    return () => { alive = false; };
  }, [weatherData, location, notifPrefs]);

  // Apre la sezione avvisi quando l'utente tocca una notifica.
  useEffect(() => {
    return onNativeEvent((event) => {
      if (event === 'notificationOpen') setIsNotifOpen(true);
    });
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

  // Decisione forecast (confidence/accordo/rischio/anomalia/notifica):
  // statistiche subito, Jev in background quando disponibile.
  const jevFlags = useMemo(() => resolveFlags(), []);
  const { decision: jevDecision } = useForecastConfidence(weatherData, location, {
    enabled: jevFlags.ENABLE_JEV,
    fallbackEnabled: jevFlags.ENABLE_JEV_FALLBACK,
  });

  // Riepilogo territoriale dei pesi (quali fonti pesano di più per questa zona).
  const territorial = weatherData?.advanced?.diagnostics?.territorial || null;

  // Allerte: permessi, push e notifiche di sistema gestiti nell'hook dedicato
  const {
    alertsEnabled,
    notifPermission,
    alertsBlocked,
    alertsNotice,
    activeAlerts,
    toggleAlerts: handleToggleAlerts,
    dismissBlocked,
    dismissNotice,
  } = useAlerts(weatherData, location, jevDecision);

  const [updatedAt, setUpdatedAt] = useState(null);
  const [staleData, setStaleData] = useState(false);

  // Caricamento dati con avvio ISTANTANEO: se esiste una cache valida per
  // questa località la mostriamo subito (con l'età dichiarata) e aggiorniamo
  // in background; solo al primo avvio in assoluto si vede lo spinner.
  const loadRequestRef = useRef(0);
  const loadWeatherData = useCallback(async (loc, refreshOnly = false) => {
    if (!loc) return;
    // Guard anti-race: solo l'ultima richiesta puo' scrivere lo stato.
    const requestId = ++loadRequestRef.current;
    const isCurrent = () => loadRequestRef.current === requestId;
    setError(null);

    // 1. Cache-first: la Home appare immediatamente, niente schermata di caricamento
    const cached = readForecastCache(loc);
    if (cached) {
      setWeatherData(cached.payload);
      setUpdatedAt(cached.ts);
      setStaleData(true);
      setIsLoading(false);
    } else if (!refreshOnly) {
      setIsLoading(true);
    }
    if (refreshOnly) setIsRefreshing(true);

    // 2. Revalidate in background: quando arrivano, i dati freschi sostituiscono
    //    i vecchi senza bloccare nulla e senza far ripartire lo spinner.
    try {
      const { forecast, aqi, updatedAt: ts, stale } = await loadForecastData(loc);
      if (!isCurrent()) return;
      setWeatherData(forecast);
      setAirQuality(aqi);
      setUpdatedAt(ts);
      setStaleData(stale);
      if (stale) setError('stale'); // dati datati: banner, non schermata d'errore
    } catch (err) {
      if (!isCurrent()) return;
      console.error('Errore caricamento dati meteo:', err);
      // Se avevamo già mostrato la cache, NON copriamo la Home con un errore
      if (!cached) {
        setError('Impossibile caricare i dati meteorologici per questa località. Verifica la connessione e riprova.');
      }
    } finally {
      if (isCurrent()) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  // Fonti ATTIVE = quelle realmente usate dal runtime (audit). Mai il totale del
  // registry: se il runtime ne usa 20, la UI deve dire 20.
  const sourceCount = useMemo(() => countActiveSources(weatherData), [weatherData]);

  // Orologio condiviso: un solo timer per HourlyForecast + PrecipNowcast,
  // allineato al minuto e in pausa quando la scheda è in background.
  const nowTick = useNowTick(60000);

  // Scorciatoie PWA dal manifest (?gps=1 / ?search=1): un tap dalla Home
  // dell'iPhone apre direttamente l'azione giusta.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('search') === '1') setSheet('search');
      if (params.get('gps') === '1') handleGpsLocate();
      if (params.toString()) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // URL non leggibile: nessuna scorciatoia, l'app parte normalmente
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Tutta la logica del follow GPS vive nell'hook dedicato (testabile a parte)
  useGpsWatch(location, (loc) => {
    locationRef.current = loc;
    setLocation(loc);
  });

  // Gestione unità di misura: salva subito nel registry centrale
  const handleToggleUnit = () => {
    const nextUnit = unit === 'C' ? 'F' : 'C';
    setUnit(nextUnit);
    setPreference(KEYS.UNIT, nextUnit);
  };


  // Gestione Preferiti
  const isCurrentFavorite = favorites.some((f) => isSameLocation(f, location));

  const handleToggleFavorite = () => {
    const updated = isCurrentFavorite
      ? favorites.filter((f) => !isSameLocation(f, location))
      : [location, ...favorites];
    setFavorites(updated);
    saveStoredFavorites(updated);
  };

  const handleRemoveFavorite = (favOrId) => {
    const updated = favOrId && typeof favOrId === 'object'
      ? favorites.filter((f) => !isSameLocation(f, favOrId))
      : favorites.filter((f) => f.id == null || f.id !== favOrId);
    setFavorites(updated);
    saveStoredFavorites(updated);
  };

  const handleAddFavorite = (loc) => {
    if (!favorites.some((f) => isSameLocation(f, loc))) {
      const updated = [loc, ...favorites];
      setFavorites(updated);
      saveStoredFavorites(updated);
    }
  };

  // Fonte di verita' unica: condizione + giorno/notte + tema + sfondo derivano
  // tutti dallo stesso display (stessi dati di icone ed effetti).
  const current = weatherData?.current;
  const todayDaily = weatherData?.daily?.[0];
  const sunrise = todayDaily?.sunrise;
  const sunset = todayDaily?.sunset;

  const currentDisplay = useMemo(() => resolveWeatherDisplay({
    code: current?.weatherCode ?? null,
    time: null,
    sunrise: sunrise || null,
    sunset: sunset || null,
    timezone: location?.timezone || 'auto',
    fallbackIsDay: typeof current?.isDay === 'boolean' ? current.isDay : null,
    precipitation: current?.precipitation ?? null,
    precipitationProbability: current?.precipitationProbability ?? null,
    snowfall: current?.snowfall ?? null,
    cloudCover: current?.cloudCover ?? null,
    temperature: current?.temperature ?? null,
    windGusts: current?.windGusts ?? null,
    cape: current?.cape ?? null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [current?.weatherCode, current?.isDay, current?.precipitation, current?.precipitationProbability, current?.snowfall, current?.cloudCover, current?.temperature, current?.windGusts, current?.cape, sunrise, sunset, location?.timezone, nowTick]);

  const weatherInfo = { type: currentDisplay.condition };
  const bgClass = backgroundClassFor(currentDisplay);

  // Liquid Glass iOS 27: tema ambientale del vetro (spec §18).
  const lgTheme = currentDisplay.glassTheme || 'clear';

  // Badge JEV: solo se la calibrazione ha realmente elaborato il forecast.
  const jevApplied = shouldShowJevBadge(weatherData?.advanced);
  const jevLatencyMs = weatherData?.advanced?.diagnostics?.jev?.latencyMs ?? null;

  return (
    <LiquidGlassProvider weatherTheme={lgTheme}>
    <div className={`min-h-[100dvh] relative overflow-x-hidden ${bgClass} transition-all duration-1000 font-sans selection:bg-sky-500 selection:text-white`}>
      {/* Dynamic Atmospheric Canvas: stessi dati della fonte di verita' (tipo + fase). */}
      <WeatherCanvas
        weatherType={weatherInfo.type}
        isDay={currentDisplay.isDay}
        timePhase={currentDisplay.timePhase}
        sunrise={sunrise}
        sunset={sunset}
        timezone={location?.timezone}
        reducedMotion={a11y.reduceMotion}
        quality={gfxTier}
      />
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
                  Consenso Statistico{sourceCount ? ` ${sourceCount} Fonti` : ' Multi-Fonte'} in Corso...
                </h3>
                <p className="text-xs text-slate-300">
                  Interrogazione dei modelli (ItaliaMeteo 2km, ECMWF, ICON, GFS, Météo-France, UKMO, KNMI, JMA...) e calcolo delle Stime Italia derivate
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
                    onClick={dismissBlocked}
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
                    {alertsNotice === 'push-not-configured' && (
                      <>Notifiche push non configurate: ricevi gli avvisi qui nell&apos;app e come notifica mentre è aperta. Per averli anche a schermo spento serve un server push HTTPS.</>
                    )}
                  </div>
                  <button
                    onClick={dismissNotice}
                    aria-label="Nascondi avviso"
                    className="px-3 py-1.5 rounded-xl bg-slate-900/60 border border-white/20 text-slate-100 font-bold hover:bg-slate-800 transition min-h-[36px]"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* HOME — ordine per importanza: risposta → consenso → ore → pioggia
                  → giorni → mappa → dettagli (la mappa è lazy, parte solo se vista) */}
                {/* 1-5. Luogo, temperatura, condizione, percepita, min/max */}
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
                  jevApplied={jevApplied}
                  jevLatencyMs={jevLatencyMs}
                />

                {activeAlerts.length > 0 && (
                  <AlertsBanner
                    alerts={activeAlerts}
                    locationName={location?.label || location?.name || ''}
                    isDay={currentDisplay.isDay}
                  />
                )}

                {/* 6. Consenso: il differenziale dell'app, subito dopo il meteo attuale */}
                <ConsensusStrip
                  confidence={weatherData?.current?.confidence}
                  current={weatherData?.current}
                  hourly={weatherData?.hourly}
                  sourceCount={sourceCount}
                  decision={jevDecision}
                  territorial={territorial}
                  onOpen={() => setSheet('consensus')}
                />

                {/* 7. Prossime ore */}
                <HourlyForecast
                  hourly={weatherData?.hourly}
                  daily={weatherData?.daily}
                  unit={unit}
                  timezone={location?.timezone}
                  nowTick={nowTick}
                  jevApplied={jevApplied}
                  jevLatencyMs={jevLatencyMs}
                />

                {/* 8. Quando piove */}
                <PrecipNowcast
                  hourly={weatherData?.hourly}
                  minutely15={weatherData?.minutely15}
                  timezone={location?.timezone}
                  locationName={location?.label || location?.name || ''}
                  nowTick={nowTick}
                  isDay={currentDisplay.isDay}
                  sourceCount={sourceCount}
                />

                {/* 9. Prossimi 10 giorni */}
                <DailyForecast
                  daily={weatherData?.daily}
                  hourly={weatherData?.hourly}
                  unit={unit}
                />

                {/* 10. Mappa: montata solo quando entra nel viewport */}
                <LazyMount placeholderHeight={340}>
                  <SectionErrorBoundary name="mappa" onRetry={() => setMapAttempt((n) => n + 1)}>
                  <Suspense fallback={<ViewFallback />}>
                      <WeatherMap
                        location={location}
                        current={weatherData?.current}
                        sourceCount={sourceCount}
                        unit={unit}
                        timezone={location?.timezone}
                        sunrise={sunrise}
                        sunset={sunset}
                        hasPrecip={
                        (weatherData?.current?.precipitationProbability || 0) >= 40 ||
                        (weatherData?.current?.precipitation || 0) > 0.2
                      }
                    />
                  </Suspense>
                  </SectionErrorBoundary>
                </LazyMount>

                {/* 11. Dettagli ambientali (aria, vento, UV, umidità, pressione, sole) */}
                <WeatherDetails
                  current={weatherData?.current}
                  daily={weatherData?.daily}
                  airQuality={airQuality}
                  unit={unit}
                  isDay={currentDisplay.isDay}
                />
            </>
          )}
        </main>

        <Footer
          version={version}
          sourceCount={sourceCount}
          onOpenPrivacy={() => setIsPrivacyOpen(true)}
        />
      </div>

      {/* Sheet: ricerca, impostazioni e dettaglio consenso (componenti dedicati) */}
      <Suspense fallback={null}>
        <SearchSheet
          open={sheet === 'search'}
          onClose={() => setSheet(null)}
          location={location}
          favorites={favorites}
          isCurrentFavorite={isCurrentFavorite}
          onSelectLocation={handleSelectLocation}
          onAddFavorite={handleAddFavorite}
          onRemoveFavorite={handleRemoveFavorite}
        />

        <SettingsSheet
          open={sheet === 'settings'}
          onClose={() => setSheet(null)}
          version={version}
          sourceCount={sourceCount}
          alertsEnabled={alertsEnabled}
          notifPermission={notifPermission}
          onToggleAlerts={handleToggleAlerts}
          onOpenA11y={() => { setSheet(null); setIsA11yOpen(true); }}
          onOpenInfo={() => { setSheet(null); setIsInfoOpen(true); }}
          onOpenPrivacy={() => { setSheet(null); setIsPrivacyOpen(true); }}
          onOpenDeveloper={() => setSheet('developer')}
          onOpenNotifications={() => { setSheet(null); setIsNotifOpen(true); }}
        />

        <ConsensusSheet
          open={sheet === 'consensus'}
          onClose={() => setSheet(null)}
          current={weatherData?.current}
          daily={weatherData?.daily}
          hourly={weatherData?.hourly}
          unit={unit}
          sourceCount={sourceCount}
          decision={jevDecision}
          territorial={territorial}
          onOpenInfo={() => { setSheet(null); setIsInfoOpen(true); }}
        />

        <DeveloperSheet
          open={sheet === 'developer'}
          onClose={() => setSheet(null)}
          weatherData={weatherData}
          location={location}
          sourceCount={sourceCount}
        />

        <NotificationsSheet
          open={isNotifOpen}
          onClose={() => setIsNotifOpen(false)}
          prefs={notifPrefs}
          onChange={setNotifPrefs}
          weatherData={weatherData}
          location={location}
        />
      </Suspense>

      {/* Modali: chunk separati come le sheet */}
      <Suspense fallback={null}>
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
      </Suspense>
    </div>
    </LiquidGlassProvider>
  );
}
