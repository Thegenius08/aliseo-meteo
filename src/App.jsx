import pkg from '../package.json';


import Navbar from './components/Navbar';
import SearchBar from './components/SearchBar';
import WeatherCanvas from './components/WeatherCanvas';
import CurrentWeather from './components/CurrentWeather';
import ConsensusGauge from './components/ConsensusGauge';
import ModelComparison from './components/ModelComparison';
import HourlyForecast from './components/HourlyForecast';
import ForecastCharts from './components/ForecastCharts';
import DailyForecast from './components/DailyForecast';
import WeatherMap from './components/WeatherMap';
import WeatherDetails from './components/WeatherDetails';
import ModelInfoModal from './components/ModelInfoModal';
import FavoritesModal from './components/FavoritesModal';

import {
  fetchMultiModelForecast,
  fetchAirQuality,
  getSavedActiveLocation,
  saveActiveLocation,
  getStoredFavorites,
  saveStoredFavorites,
  isAutoGpsEnabled,
  fetchCurrentGpsLocation
} from './services/weatherApi';
import { getWeatherInfo } from './utils/weatherCodes';
import { AlertCircle, Sparkles } from 'lucide-react';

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
  const [unit, setUnit] = useState(() => localStorage.getItem('meteo_unit') || 'C');

  const [weatherData, setWeatherData] = useState(null);
  const [airQuality, setAirQuality] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);

  // Carica i dati meteo per la località attiva
  const loadWeatherData = useCallback(async (loc, refreshOnly = false) => {
    if (!loc) return;
    if (refreshOnly) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const [forecast, aqi] = await Promise.all([
        fetchMultiModelForecast(loc.latitude, loc.longitude, loc.timezone || 'auto'),
        fetchAirQuality(loc.latitude, loc.longitude, loc.timezone || 'auto')
      ]);

      setWeatherData(forecast);
      setAirQuality(aqi);
    } catch (err) {
      console.error('Errore caricamento dati meteo:', err);
      setError('Impossibile caricare i dati meteorologici per questa località. Verifica la connessione e riprova.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Gestione cambio località con salvataggio persistente in memoria
  const handleSelectLocation = (loc) => {
    setLocation(loc);
    saveActiveLocation(loc);
  };

  // Caricamento dati meteo ogni volta che cambia la località attiva
  useEffect(() => {
    loadWeatherData(location);
  }, [location, loadWeatherData]);

  // Aggiornamento automatico GPS: una volta concesso il consenso, mantiene sempre aggiornata la posizione
  useEffect(() => {
    let isCancelled = false;

    async function syncGpsLocation() {
      try {
        let isPermitted = isAutoGpsEnabled();

        // Verifica anche l'API Permissions del browser (se supportata)
        if (!isPermitted && typeof navigator !== 'undefined' && navigator.permissions?.query) {
          try {
            const status = await navigator.permissions.query({ name: 'geolocation' });
            if (status.state === 'granted') {
              isPermitted = true;
            }
          } catch {
            // Alcuni browser mobile non supportano query({ name: 'geolocation' })
          }
        }

        if (isPermitted) {
          const freshGpsLoc = await fetchCurrentGpsLocation(true);
          if (freshGpsLoc && !isCancelled) {
            setLocation((prev) => {
              // Se le coordinate differiscono (più di ~1.5km) o non era GPS, aggiorna in modo trasparente
              const latDiff = Math.abs((prev?.latitude || 0) - freshGpsLoc.latitude);
              const lonDiff = Math.abs((prev?.longitude || 0) - freshGpsLoc.longitude);
              if (latDiff > 0.015 || lonDiff > 0.015 || !prev?.isGps) {
                return freshGpsLoc;
              }
              return prev;
            });
          }
        }
      } catch (err) {
        console.warn('Controllo auto-GPS:', err);
      }
    }

    // 1. Controlla e aggiorna all'avvio dell'applicazione
    syncGpsLocation();

    // 2. Riacquisisce la posizione ogni volta che l'utente torna sull'app dallo sfondo
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncGpsLocation();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Gestione unità di misura
  const handleToggleUnit = () => {
    const nextUnit = unit === 'C' ? 'F' : 'C';
    setUnit(nextUnit);
    localStorage.setItem('meteo_unit', nextUnit);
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
      />

      {/* Main App Container */}
      <div className="relative z-10 flex flex-col min-h-[100dvh]">
        {/* Navbar */}
        <Navbar
          unit={unit}
          onToggleUnit={handleToggleUnit}
          favoritesCount={favorites.length}
          onOpenFavorites={() => setIsFavoritesOpen(true)}
          onOpenInfo={() => setIsInfoOpen(true)}
        />

        {/* Search Capsule Bar with Recent Zones Memory */}
        <div className="px-3 sm:px-6 md:px-8 py-1.5 sm:py-2 max-w-7xl mx-auto w-full">
          <SearchBar
            onSelectLocation={handleSelectLocation}
            currentLocation={location}
          />
        </div>

        {/* Main Body */}
        <main className="flex-1 px-3 sm:px-6 md:px-8 py-2.5 sm:py-4 max-w-7xl mx-auto w-full space-y-4 sm:space-y-6">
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
                  Consenso Statistico 10 Fonti in Corso...
                </h3>
                <p className="text-xs text-slate-300">
                  Interrogazione di 3BMeteo, Aeronautica Militare, ECMWF, GFS, ICON, Météo-France...
                </p>
              </div>
            </div>
          ) : error ? (
            /* Error State */
            <div className="liquid-glass p-6 sm:p-8 rounded-2xl sm:rounded-[2.5rem] text-center max-w-xl mx-auto space-y-4 border-rose-500/30">
              <div className="w-12 h-12 mx-auto rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center">
                <AlertCircle size={26} />
              </div>
              <h3 className="font-bold text-lg text-white">Errore di Caricamento</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{error}</p>
              <button
                onClick={() => loadWeatherData(location)}
                className="px-6 py-2.5 bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs rounded-xl shadow-lg transition"
              >
                Riprova
              </button>
            </div>
          ) : (
            /* Dashboard */
            <>
              {/* Row 1: Apple iOS Weather Hero & Accuracy Gauge */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
                <div className="lg:col-span-8">
                  <CurrentWeather
                    location={location}
                    current={weatherData?.current}
                    daily={weatherData?.daily}
                    unit={unit}
                    isFavorite={isCurrentFavorite}
                    onToggleFavorite={handleToggleFavorite}
                    onRefresh={() => loadWeatherData(location, true)}
                    isRefreshing={isRefreshing}
                  />
                </div>

                <div className="lg:col-span-4">
                  <ConsensusGauge
                    confidence={weatherData?.current?.confidence}
                    stdDev={weatherData?.current?.tempStdDev}
                    outliers={weatherData?.current?.outliers}
                    onOpenInfo={() => setIsInfoOpen(true)}
                  />
                </div>
              </div>

              {/* Row 2: 10-Model Direct Comparison Matrix (Richiudibile e Compatto) */}
              <ModelComparison
                current={weatherData?.current}
                unit={unit}
                onOpenInfo={() => setIsInfoOpen(true)}
              />

              {/* Row 3: Hourly Forecast Slider con Selettore Giorni Settimana */}
              <HourlyForecast
                hourly={weatherData?.hourly}
                daily={weatherData?.daily}
                unit={unit}
              />

              {/* Row 4: Multi-Model Interactive Chart */}
              <ForecastCharts
                hourly={weatherData?.hourly}
                unit={unit}
              />

              {/* Row 5: 10-Day Forecast (con dettaglio ore al click) & Real-Time Multi-Agent Map */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
                <div className="lg:col-span-6">
                  <DailyForecast
                    daily={weatherData?.daily}
                    hourly={weatherData?.hourly}
                    unit={unit}
                  />
                </div>

                <div className="lg:col-span-6">
                  <WeatherMap
                    location={location}
                    current={weatherData?.current}
                    unit={unit}
                  />
                </div>
              </div>

              {/* Row 6: iOS Grid Environmental Widgets */}
              <WeatherDetails
                current={weatherData?.current}
                daily={weatherData?.daily}
                airQuality={airQuality}
                unit={unit}
              />
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="w-full relative z-30 pt-8 pb-[max(env(safe-area-inset-bottom,0px),2rem)] px-4 sm:px-6 md:px-8 border-t border-white/15 mt-12 bg-slate-950/50 backdrop-blur-2xl text-xs text-slate-400">
          <div className="max-w-7xl mx-auto flex flex-col items-center gap-5">
            <div className="flex flex-col items-center gap-2">
              <span className="text-lg font-black text-white tracking-tight text-contrast">MeteoConsensus</span>
              <span className="text-xs text-slate-300">Version {version}</span>
              <span className="text-slate-300 text-xs">Motore Statistico su 10 Centri Meteorologici</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
              <span>🇮🇹 3BMeteo</span>
              <span>🇮🇹 Aeronautica Militare</span>
              <span>🇪🇺 ECMWF</span>
              <span>🇩🇪 ICON-EU</span>
              <span>🇺🇸 NOAA GFS</span>
              <span>🇫🇷 Météo-France</span>
              <span>🇨🇦 CMC</span>
              <span>🇳🇱 KNMI</span>
              <span>🇩🇰 DMI</span>
              <span>🇬🇧 Met Office</span>
              <span>🇯🇵 JMA</span>
              <span>🇦🇺 BOM</span>
              <span>🇳🇿 NIWA</span>
              <span>🇨🇭 MeteoSwiss</span>
              <span>🇦🇷 SMN</span>
              <span>🇲🇽 SMN</span>
              <span>🇨🇱 Chile</span>
              <span>🇭🇺 SMHI</span>
              <span>🇮🇱 Israel Meteorological Service</span>
              <span>🇧🇷 INMET</span>
            </div>

            <div className="pt-3 border-t border-white/10 w-full flex items-center justify-center">
              <span className="text-sm font-black bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent tracking-widest uppercase animate-pulse-slow">
                by Fvma
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* Model Info Modal */}
      <ModelInfoModal
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />

      {/* Favorites Modal */}
      <FavoritesModal
        isOpen={isFavoritesOpen}
        onClose={() => setIsFavoritesOpen(false)}
        favorites={favorites}
        onSelectFavorite={handleSelectLocation}
        onRemoveFavorite={handleRemoveFavorite}
        currentLocation={location}
        onAddCurrentToFavorites={handleAddFavorite}
      />
    </div>
  );
}
