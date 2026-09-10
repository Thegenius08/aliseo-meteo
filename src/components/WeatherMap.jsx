import React, { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  Layers,
  Play,
  Pause,
  Wind,
  Cloud,
  Droplets,
  Thermometer,
  Maximize2,
  Minimize2,
  Globe
} from 'lucide-react';
import { formatTemp, formatWind, getWindDirection } from '../utils/formatters';

// Benchmark cities coordinates for multi-model consensus on the map
const BENCHMARK_CITIES = [
  { name: 'Roma', lat: 41.8919, lon: 12.5113, temp: 24, confidence: 96 },
  { name: 'Milano', lat: 45.4643, lon: 9.1895, temp: 22, confidence: 94 },
  { name: 'Napoli', lat: 40.8518, lon: 14.2681, temp: 25, confidence: 95 },
  { name: 'Firenze', lat: 43.7696, lon: 11.2558, temp: 23, confidence: 93 },
  { name: 'Palermo', lat: 38.1157, lon: 13.3615, temp: 27, confidence: 98 },
  { name: 'Torino', lat: 45.0703, lon: 7.6869, temp: 21, confidence: 91 },
  { name: 'Bologna', lat: 44.4949, lon: 11.3426, temp: 23, confidence: 94 },
  { name: 'Venezia', lat: 45.4408, lon: 12.3155, temp: 22, confidence: 92 },
  { name: 'Cagliari', lat: 39.2238, lon: 9.1217, temp: 26, confidence: 97 },
  { name: 'Parigi', lat: 48.8566, lon: 2.3522, temp: 19, confidence: 89 },
  { name: 'Londra', lat: 51.5074, lon: -0.1278, temp: 18, confidence: 88 },
  { name: 'New York', lat: 40.7128, lon: -74.0060, temp: 26, confidence: 93 },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503, temp: 28, confidence: 90 },
];

// Zoom NATIVI massimi dei provider: oltre, Leaflet deve ingrandire le tile
// esistenti (maxNativeZoom), MAI chiedere z inesistenti al server — quelle
// risposte d'errore sono il testo "zoom level not supported" dipinto in mappa.
const WEATHER_TILE_NATIVES = {
  clouds: 6,
  radar: 11
};

const TRANSPARENT_TILE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

/**
 * Controller sicuro per la vista mappa che previene errori di zoom/collisione animazioni
 */
function SafeMapController({ targetLat, targetLon, targetZoom, triggerId }) {
  const map = useMap();
  const prevTriggerRef = useRef(null);

  useEffect(() => {
    if (!map) return;
    if (prevTriggerRef.current !== triggerId) {
      prevTriggerRef.current = triggerId;
      try {
        if (!map.isZooming() && !map.isPanning()) {
          map.setView([targetLat, targetLon], targetZoom, {
            animate: true,
            duration: 0.8
          });
        }
      } catch {
        map.setView([targetLat, targetLon], targetZoom);
      }
    }
  }, [targetLat, targetLon, targetZoom, triggerId, map]);

  return null;
}

function MapEventsController({ isExpanded, onZoomChange = null, onBusyChange = null }) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    const syncZoom = () => onZoomChange?.(map.getZoom());
    const beginBusy = () => onBusyChange?.(true);
    const endBusy = () => {
      onBusyChange?.(false);
      syncZoom();
      map.invalidateSize({ animate: false, pan: false });
    };

    syncZoom();
    map.on('zoomstart movestart', beginBusy);
    map.on('zoomend moveend', endBusy);

    const timers = [60, 180, 360, 700].map((delay) => window.setTimeout(() => {
      map.invalidateSize({ animate: false, pan: false });
      syncZoom();
    }, delay));

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      map.off('zoomstart movestart', beginBusy);
      map.off('zoomend moveend', endBusy);
    };
  }, [isExpanded, map, onBusyChange, onZoomChange]);

  return null;
}

/**
 * Canvas Overlay per le Particelle del Vento Fluido
 */
function WindCanvasOverlay({ windSpeed = 14, windDirection = 220, active = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    let width = 0;
    let height = 0;

    const syncSize = () => {
      width = canvas.width = canvas.parentElement.clientWidth || 800;
      height = canvas.height = canvas.parentElement.clientHeight || 400;
    };

    syncSize();
    window.addEventListener('resize', syncSize);

    const rad = ((windDirection - 90) * Math.PI) / 180;
    const vx = Math.cos(rad) * (Math.max(2, windSpeed) * 0.1);
    const vy = Math.sin(rad) * (Math.max(2, windSpeed) * 0.1);

    const particleCount = 140;
    const particles = [];

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        len: Math.random() * 24 + 10,
        age: Math.random() * 80,
        maxAge: Math.random() * 50 + 50,
        speed: Math.random() * 0.5 + 0.8
      });
    }

    function render() {
      ctx.clearRect(0, 0, width, height);

      particles.forEach((p) => {
        p.age++;
        if (p.age > p.maxAge) {
          p.x = Math.random() * width;
          p.y = Math.random() * height;
          p.age = 0;
        }

        p.x += vx * p.speed;
        p.y += vy * p.speed;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        const progress = p.age / p.maxAge;
        const alpha = Math.sin(progress * Math.PI) * 0.6;

        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - vx * 3.5, p.y - vy * 3.5);
        ctx.stroke();
      });

      animId = requestAnimationFrame(render);
    }

    render();

    return () => {
      window.removeEventListener('resize', syncSize);
      cancelAnimationFrame(animId);
    };
  }, [windSpeed, windDirection, active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-[450]"
      style={{ width: '100%', height: '100%' }}
    />
  );
}

/**
 * Layer radar imperativo: creato una volta sola, a ogni frame cambia solo
 * l'URL via setUrl() (niente smonta/rimonta ogni 700ms: niente sfarfallii
 * né richieste duplicate al tile server).
 */
function RadarTileLayer({ path }) {
  const map = useMap();
  const layerRef = useRef(null);

  useEffect(() => {
    if (!map || !path) return undefined;
    const url = `https://tilecache.rainviewer.com${path}/256/{z}/{x}/{y}/2/1_1.png`;
    if (!layerRef.current) {
      layerRef.current = L.tileLayer(url, {
        opacity: 0.75,
        zIndex: 400,
        minZoom: 1,
        maxNativeZoom: WEATHER_TILE_NATIVES.radar,
        maxZoom: 19,
        tileSize: 256,
        keepBuffer: 1,
        updateWhenIdle: true,
        updateWhenZooming: false,
        noWrap: true,
        errorTileUrl: TRANSPARENT_TILE,
      }).addTo(map);
    } else {
      layerRef.current.setUrl(url);
    }
    return undefined;
  }, [map, path]);

  // Rimozione solo allo smontaggio (cambio agente o della mappa)
  useEffect(() => {
    const mapRef = map;
    return () => {
      if (layerRef.current) {
        try {
          mapRef?.removeLayer(layerRef.current);
        } catch {
          // già rimossa
        }
        layerRef.current = null;
      }
    };
  }, [map]);

  return null;
}

export default function WeatherMap({ location, current, unit = 'C' }) {
  const lat = location?.latitude || 41.89;
  const lon = location?.longitude || 12.51;

  const [targetCoords, setTargetCoords] = useState({ lat, lon, zoom: 8, triggerId: `loc_${lat}_${lon}` });
  const [activeLayer, setActiveLayer] = useState('all'); // 'all' | 'radar' | 'clouds' | 'wind' | 'temp'
  const [radarFrames, setRadarFrames] = useState([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [viewScope, setViewScope] = useState('local');

  // Aggiorna posizione programmaticamente solo al cambio località
  useEffect(() => {
    setTargetCoords({
      lat: location?.latitude || 41.89,
      lon: location?.longitude || 12.51,
      zoom: 8,
      triggerId: `loc_${location?.latitude}_${location?.longitude}`
    });
  }, [location?.latitude, location?.longitude]);

  // Carica i frame radar satellitari live da RainViewer
  useEffect(() => {
    let mounted = true;
    async function loadRadar() {
      try {
        const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
        if (!res.ok) return;
        const data = await res.json();
        if (data.radar && data.radar.past && mounted) {
          const frames = [...data.radar.past, ...(data.radar.nowcast || [])];
          setRadarFrames(frames);
          setFrameIndex(frames.length - 1);
        }
      } catch (err) {
        console.warn('Radar info:', err);
      }
    }
    loadRadar();
    return () => { mounted = false; };
  }, []);

  // Animazione radar in loop
  useEffect(() => {
    if (!isPlaying || radarFrames.length === 0) return;
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % radarFrames.length);
    }, 700);
    return () => clearInterval(timer);
  }, [isPlaying, radarFrames]);

  // Switcher rapido preset vista
  const handleScopeChange = (scope) => {
    setViewScope(scope);
    if (scope === 'local') {
      setTargetCoords({ lat, lon, zoom: 9, triggerId: `scope_local_${Date.now()}` });
    } else if (scope === 'italy') {
      setTargetCoords({ lat: 42.50, lon: 12.50, zoom: 6, triggerId: `scope_it_${Date.now()}` });
    } else {
      setTargetCoords({ lat: 35.0, lon: 15.0, zoom: 3, triggerId: `scope_world_${Date.now()}` });
    }
  };

  const activeRadarPath = radarFrames[frameIndex]?.path;
  // I layer restano sempre montati: con maxNativeZoom Leaflet ingrandisce le tile
  // esistenti invece di sparire o di chiedere zoom inesistenti al server.
  const showCloudLayer = activeLayer === 'all' || activeLayer === 'clouds';
  const showRadarLayer = (activeLayer === 'all' || activeLayer === 'radar') && !!activeRadarPath;

  // Icona Pin Principale
  const userPinIcon = L.divIcon({
    className: 'custom-weather-pin',
    html: `
      <div class="relative flex items-center justify-center">
        <div class="absolute w-10 h-10 rounded-full bg-sky-400/30 animate-ping"></div>
        <div class="relative px-3 py-1.5 bg-slate-900/90 text-sky-300 border border-sky-400/90 rounded-full font-black text-xs shadow-2xl flex items-center space-x-1.5 backdrop-blur-md">
          <span class="text-amber-400">📍</span>
          <span>${location?.name || 'Zona'}: ${formatTemp(current?.temperature, unit)}</span>
        </div>
      </div>
    `,
    iconSize: [130, 45],
    iconAnchor: [65, 22]
  });

  return (
    <div className={`liquid-glass p-3.5 sm:p-5 md:p-7 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 sm:space-y-4 relative transition-all duration-300 ${
      isExpanded ? 'fixed inset-4 z-50 overflow-hidden flex flex-col bg-slate-950/95 backdrop-blur-3xl' : ''
    }`}>
      {/* Header with Title and Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 rounded-2xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
            <Globe size={18} />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-base tracking-tight flex items-center gap-2">
              <span>Mappa Atmosferica &amp; Radar Multi-Agente</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 uppercase font-black">
                Live
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Posizione nubi, vettori vento, precipitazioni e punti termici del consenso
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center bg-slate-900/80 p-1 rounded-2xl border border-white/10 text-xs">
            <button
              onClick={() => handleScopeChange('local')}
              className={`px-3 py-1 rounded-xl font-bold transition ${
                viewScope === 'local' ? 'bg-sky-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Locale
            </button>
            <button
              onClick={() => handleScopeChange('italy')}
              className={`px-3 py-1 rounded-xl font-bold transition ${
                viewScope === 'italy' ? 'bg-sky-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Italia
            </button>
            <button
              onClick={() => handleScopeChange('world')}
              className={`px-3 py-1 rounded-xl font-bold transition ${
                viewScope === 'world' ? 'bg-sky-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Mondo
            </button>
          </div>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-2xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 transition"
            title={isExpanded ? 'Riduci visuale' : 'Espandi a schermo intero'}
          >
            {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {/* Atmospheric Agent Pills */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          onClick={() => setActiveLayer('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'all'
              ? 'bg-gradient-to-r from-sky-500 to-teal-500 text-white border-transparent shadow-lg'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Layers size={13} />
          <span>Tutti gli Agenti</span>
        </button>

        <button
          onClick={() => setActiveLayer('wind')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'wind'
              ? 'bg-sky-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Wind size={13} />
          <span>Flusso Vento</span>
        </button>

        <button
          onClick={() => setActiveLayer('clouds')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'clouds'
              ? 'bg-indigo-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Cloud size={13} />
          <span>Nubi Satellitari</span>
        </button>

        <button
          onClick={() => setActiveLayer('radar')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'radar'
              ? 'bg-teal-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Droplets size={13} />
          <span>Radar Pioggia</span>
        </button>

        <button
          onClick={() => setActiveLayer('temp')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'temp'
              ? 'bg-amber-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Thermometer size={13} />
          <span>Punti Termici</span>
        </button>
      </div>

      {/* Map Interactive Canvas */}
      <div className={`w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-white/20 relative shadow-2xl ${
        isExpanded ? 'flex-1 min-h-[450px]' : 'h-[300px] sm:h-[380px]'
      }`}>
          <MapContainer
          center={[targetCoords.lat, targetCoords.lon]}
          zoom={targetCoords.zoom}
          minZoom={2}
          maxZoom={18}
            scrollWheelZoom={true}
            zoomAnimation={true}
            fadeAnimation={false}
            markerZoomAnimation={false}
            className="h-full w-full"
            style={{ background: '#0b111e' }}
          >
          <SafeMapController
            targetLat={targetCoords.lat}
            targetLon={targetCoords.lon}
            targetZoom={targetCoords.zoom}
            triggerId={targetCoords.triggerId}
          />
          <MapEventsController isExpanded={isExpanded} />

          {/* CartoDB Voyager Tile Layer */}
          <TileLayer
            attribution='&copy; <a href="https://carto.com/">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            maxZoom={19}
            errorTileUrl={TRANSPARENT_TILE}
            updateWhenIdle={true}
            updateWhenZooming={false}
          />

          {/* Nubi satellitari: maxNativeZoom 6, oltre Leaflet ingrandisce le tile esistenti */}
          {showCloudLayer && (
            <TileLayer
              key="rainviewer-clouds-safe"
              url="https://tilecache.rainviewer.com/v2/satellite/nowcast/256/{z}/{x}/{y}/0/0_0.png"
              opacity={0.55}
              zIndex={300}
              minZoom={1}
              maxNativeZoom={WEATHER_TILE_NATIVES.clouds}
              maxZoom={19}
              tileSize={256}
              keepBuffer={1}
              updateWhenIdle={true}
              updateWhenZooming={false}
              noWrap={true}
              errorTileUrl={TRANSPARENT_TILE}
            />
          )}

          {/* Radar precipitazioni live: URL aggiornato via setUrl senza rimontare */}
          {showRadarLayer && <RadarTileLayer path={activeRadarPath} />}

          {/* Main User Pin */}
          <Marker position={[lat, lon]} icon={userPinIcon}>
            <Popup>
              <div className="p-1 text-slate-900 font-sans">
                <strong className="text-sm block">{location?.name}</strong>
                <span className="text-xs text-slate-700 block">
                  Consenso 20 Fonti: <strong>{formatTemp(current?.temperature, unit)}</strong>
                </span>
                <span className="text-[11px] text-emerald-700 block">
                  Accordo: {current?.confidence?.score || 95}%
                </span>
              </div>
            </Popup>
          </Marker>

          {/* Benchmark City Markers */}
          {(activeLayer === 'all' || activeLayer === 'temp' || viewScope !== 'local') &&
            BENCHMARK_CITIES.map((c, i) => {
              const cityIcon = L.divIcon({
                className: 'city-pin',
                html: `
                  <div class="px-2 py-0.5 rounded-lg bg-slate-900/90 text-white border border-white/20 font-bold text-[10px] shadow-lg flex items-center space-x-1 whitespace-nowrap backdrop-blur-md">
                    <span>${c.name}</span>
                    <span class="text-sky-300 font-black">${c.temp}°</span>
                  </div>
                `,
                iconSize: [60, 20],
                iconAnchor: [30, 10]
              });

              return (
                <Marker key={i} position={[c.lat, c.lon]} icon={cityIcon}>
                  <Popup>
                    <div className="p-1 text-slate-900 text-xs">
                      <strong>{c.name}</strong>: {c.temp}°C
                      <div className="text-[10px] text-sky-700 font-semibold">Accordo 20 Fonti: {c.confidence}%</div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
        </MapContainer>

        {/* Dynamic Wind Streamlines Canvas */}
        {(activeLayer === 'all' || activeLayer === 'wind') && (
          <WindCanvasOverlay
            windSpeed={current?.windSpeed || 14}
            windDirection={current?.windDirection || 220}
            active={true}
          />
        )}

        {/* Floating Controls Badge */}
        <div className="absolute bottom-3 left-3 z-[1000] flex items-center space-x-2 bg-slate-900/90 border border-white/15 backdrop-blur-xl px-3.5 py-2 rounded-2xl text-xs text-slate-100 shadow-2xl">
          {(activeLayer === 'all' || activeLayer === 'radar') && (
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition"
              title={isPlaying ? 'Pausa radar' : 'Riproduci radar'}
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
          )}

          <div className="flex items-center space-x-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
            </span>
            <span className="font-semibold">
              {activeLayer === 'wind'
                ? `Vento: ${formatWind(current?.windSpeed)} (${getWindDirection(current?.windDirection)})`
                : activeLayer === 'clouds'
                ? `Copertura Nuvole: ${current?.cloudCover ?? 30}%`
                : 'Mappa Dinamica Attiva'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
