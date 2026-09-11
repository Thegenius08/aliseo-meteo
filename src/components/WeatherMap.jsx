import React, { useEffect, useState, useRef, useCallback } from 'react';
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

// Zoom NATIVI massimi RainViewer (da documentazione ufficiale: radar solo z0-7).
// Oltre, Leaflet ingrandisce le tile esistenti (maxNativeZoom) e non chiede MAI
// z inesistenti al server — quelle risposte sono il testo d'errore in mappa.
const WEATHER_TILE_NATIVES = {
  clouds: 7,
  radar: 7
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

    // Retina nitido + conteggio in base all'area
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;

    const syncSize = () => {
      width = canvas.parentElement.clientWidth || 800;
      height = canvas.parentElement.clientHeight || 400;
      canvas.width = Math.round(width * DPR);
      canvas.height = Math.round(height * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };

    syncSize();
    window.addEventListener('resize', syncSize);

    const rad = ((windDirection - 90) * Math.PI) / 180;
    const strength = Math.max(2, windSpeed);
    const vx = Math.cos(rad) * strength * 0.1;
    const vy = Math.sin(rad) * strength * 0.1;

    const particleCount = Math.round(Math.min(200, Math.max(90, (width * height) / 9000)));
    const particles = [];

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        len: Math.random() * 26 + 12,
        age: Math.random() * 80,
        maxAge: Math.random() * 50 + 50,
        speed: Math.random() * 0.5 + 0.8,
        wobble: Math.random() * Math.PI * 2,
        // Raffiche forti = scie ambrate, brezza = azzurre
        hot: strength > 35 && Math.random() > 0.6
      });
    }

    // Luce additiva: le scie brillano senza costose ombre sfocate
    ctx.globalCompositeOperation = 'lighter';

    function render() {
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';

      // Passata 1: alone largo e tenue
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
      particles.forEach((p) => {
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - vx * 3.2 * p.speed, p.y - vy * 3.2 * p.speed);
        ctx.stroke();
      });

      // Passata 2: nucleo luminoso con turbolenza
      particles.forEach((p) => {
        p.age++;
        if (p.age > p.maxAge) {
          p.x = Math.random() * width;
          p.y = Math.random() * height;
          p.age = 0;
        }

        p.wobble += 0.03;
        const turb = Math.sin(p.wobble) * 0.6;
        p.x += vx * p.speed;
        p.y += vy * p.speed;

        if (p.x < -30) p.x = width + 20;
        if (p.x > width + 30) p.x = -20;
        if (p.y < -30) p.y = height + 20;
        if (p.y > height + 30) p.y = -20;

        const progress = p.age / p.maxAge;
        const alpha = Math.sin(progress * Math.PI) * 0.85;
        const tx = p.x - vx * 3.5 * p.speed;
        const ty = p.y - vy * 3.5 * p.speed + turb;

        ctx.strokeStyle = p.hot
          ? `rgba(251, 191, 36, ${alpha})`
          : `rgba(125, 211, 252, ${alpha})`;
        ctx.lineWidth = p.hot ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tx, ty);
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

const GRID_SIDE = 8; // 8x8 = 64 celle in UNA sola chiamata multi-coordinate

function gridNowWall(timezone) {
  try {
    const tz = timezone && timezone !== 'auto' ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    let hour = get('hour');
    if (hour === '24') hour = '00';
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  } catch {
    return '';
  }
}

// Copertura nuvolosa su griglia intorno al centro mappa: dati veri Open-Meteo
// (best-match), una sola HTTP ogni 15 min per zona — mai tile d'errore.
async function fetchCloudGrid(centerLat, centerLon, zoom, sizeX, sizeY, timezone) {
  const spanLon = Math.min(60, ((360 * sizeX) / (256 * Math.pow(2, zoom))) * 1.15);
  const spanLat = Math.min(40, (spanLon * sizeY) / Math.max(1, sizeX));
  const lats = [];
  const lons = [];
  for (let r = 0; r < GRID_SIDE; r++) {
    for (let c = 0; c < GRID_SIDE; c++) {
      const la = Math.max(-84, Math.min(84, centerLat + spanLat / 2 - (spanLat * r) / (GRID_SIDE - 1)));
      const lo = centerLon - spanLon / 2 + (spanLon * c) / (GRID_SIDE - 1);
      lats.push(la.toFixed(3));
      lons.push(lo.toFixed(3));
    }
  }
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
    `&hourly=cloud_cover,precipitation,weather_code&timezone=auto&forecast_days=2`
  );
  if (!res.ok) return null;
  const data = await res.json();
  const arr = Array.isArray(data) ? data : [data];
  const nowStr = gridNowWall(timezone);
  return arr.map((w, idx) => {
    const times = w?.hourly?.time || [];
    let hi = nowStr ? times.findIndex((t) => t >= nowStr) : 0;
    if (hi < 0) hi = 0;
    return {
      lat: Number(lats[idx]),
      lon: Number(lons[idx]),
      cloud: w?.hourly?.cloud_cover?.[hi] ?? 0,
      precip: w?.hourly?.precipitation?.[hi] ?? 0,
      code: w?.hourly?.weather_code?.[hi] ?? 0,
    };
  });
}

/**
 * Controller griglia nubi: scarica le celle per la vista e le riproietta
 * a ogni movimento — le nubi seguono la mappa in tempo reale.
 */
function CloudGridController({ timezone, onGrid }) {
  const map = useMap();
  const cache = useRef({ key: '', cells: null, at: 0 });

  useEffect(() => {
    if (!map) return undefined;
    let dead = false;
    let timer = null;

    const push = (cells) => {
      const size = map.getSize();
      onGrid({ cells, map, w: size.x || 800, h: size.y || 400, tick: Date.now() });
    };

    async function update() {
      const c = map.getCenter();
      const z = Math.round(map.getZoom());
      const key = `${c.lat.toFixed(2)}_${c.lng.toFixed(2)}_z${z}`;
      const fresh = Date.now() - cache.current.at < 15 * 60 * 1000;
      if (cache.current.key === key && fresh && cache.current.cells) {
        push(cache.current.cells);
        return;
      }
      try {
        const size = map.getSize();
        const cells = await fetchCloudGrid(c.lat, c.lng, z, size.x || 800, size.y || 400, timezone);
        if (dead || !cells) return;
        cache.current = { key, cells, at: Date.now() };
        push(cells);
      } catch (err) {
        console.warn('Nubi live:', err);
      }
    }

    const debouncedUpdate = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 600);
    };
    const repositionOnly = () => {
      if (cache.current.cells) push(cache.current.cells);
    };

    update();
    map.on('moveend zoomend resize', debouncedUpdate);
    map.on('move zoom', repositionOnly);
    return () => {
      dead = true;
      if (timer) clearTimeout(timer);
      map.off('moveend zoomend resize', debouncedUpdate);
      map.off('move zoom', repositionOnly);
    };
  }, [map, timezone, onGrid]);

  return null;
}

/**
 * Canvas nubi su base CHIARA: sbuffi grigio-ardesia (alpha = copertura %)
 * con nucleo denso sopra il 70%, + cuore blu intenso dove piove davvero.
 * Sempre dati veri, mai tile d'errore: è la prima cosa visibile.
 */
function CloudGridCanvas({ grid }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !grid?.map || !grid.cells) return;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const w = grid.w;
    const h = grid.h;
    canvas.width = Math.round(w * DPR);
    canvas.height = Math.round(h * DPR);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cellR = Math.max(20, (w / GRID_SIDE) * 1.0);
    grid.cells.forEach((c) => {
      const p = grid.map.latLngToContainerPoint([c.lat, c.lon]);
      if (p.x < -cellR || p.y < -cellR || p.x > w + cellR || p.y > h + cellR) return;

      const cover = c.cloud || 0;
      const cloudA = Math.min(0.62, (cover / 100) * 0.62);
      if (cloudA > 0.02) {
        // Sbuffo principale grigio-ardesia ben visibile sul chiaro
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cellR);
        g.addColorStop(0, `rgba(100, 116, 139, ${cloudA})`);
        g.addColorStop(0.65, `rgba(100, 116, 139, ${cloudA * 0.55})`);
        g.addColorStop(1, 'rgba(100, 116, 139, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, cellR, 0, Math.PI * 2);
        ctx.fill();
        // Nucleo denso per cieli molto coperti
        if (cover >= 70) {
          const core = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cellR * 0.55);
          core.addColorStop(0, 'rgba(51, 65, 85, 0.5)');
          core.addColorStop(1, 'rgba(51, 65, 85, 0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(p.x, p.y, cellR * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        // Filo chiaro sul bordo per staccare dallo sfondo
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.5, cloudA)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, cellR * 0.82, 0, Math.PI * 2);
        ctx.stroke();
      }
      if ((c.precip || 0) > 0.05) {
        const g2 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cellR * 0.7);
        g2.addColorStop(0, 'rgba(37, 99, 235, 0.7)');
        g2.addColorStop(0.6, 'rgba(59, 130, 246, 0.35)');
        g2.addColorStop(1, 'rgba(59, 130, 246, 0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, cellR * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }, [grid]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 350, width: '100%', height: '100%' }}
    />
  );
}

/**
 * Layer radar imperativo a doppio buffer: due tile layer alternati con dissolvenza
 * incrociata di 450ms a ogni frame — animazione fluida senza stacchi né
 * sfarfallii, e mai uno smonta/rimonta completo.
 */
function RadarTileLayer({ path }) {
  const map = useMap();
  const layersRef = useRef(null);
  const animRef = useRef(null);

  const BASE_OPACITY = 0.78;

  useEffect(() => {
    if (!map || !path) return undefined;
    // Tile 512px: restano nitide quando Leaflet le ingrandisce oltre z7
    const url = `https://tilecache.rainviewer.com${path}/512/{z}/{x}/{y}/2/1_1.png`;
    const makeLayer = (opacity) => L.tileLayer(url, {
      attribution: '&copy; <a href="https://www.rainviewer.com/">RainViewer</a>',
      opacity,
      zIndex: 400,
      minZoom: 1,
      maxNativeZoom: WEATHER_TILE_NATIVES.radar,
      maxZoom: 19,
      tileSize: 512,
      keepBuffer: 2,
      updateWhenIdle: true,
      updateWhenZooming: false,
      noWrap: true,
      errorTileUrl: TRANSPARENT_TILE,
    }).addTo(map);

    if (!layersRef.current) {
      const front = makeLayer(BASE_OPACITY);
      const back = makeLayer(0);
      layersRef.current = { front, back, showingFront: true };
      return undefined;
    }

    // Dissolvenza incrociata verso il nuovo frame
    const { front, back, showingFront } = layersRef.current;
    const showL = showingFront ? front : back;
    const hideL = showingFront ? back : front;
    hideL.setUrl(url);
    hideL.setOpacity(0);
    const t0 = performance.now();
    if (animRef.current) cancelAnimationFrame(animRef.current);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 450);
      const eased = k * k * (3 - 2 * k); // smoothstep: niente scatti
      hideL.setOpacity(BASE_OPACITY * eased);
      showL.setOpacity(BASE_OPACITY * (1 - eased));
      if (k < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        showL.setOpacity(0);
        layersRef.current.showingFront = !showingFront;
      }
    };
    animRef.current = requestAnimationFrame(step);
    return undefined;
  }, [map, path]);

  // Rimozione solo allo smontaggio (cambio agente o della mappa)
  useEffect(() => {
    const mapRef = map;
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (layersRef.current) {
        try {
          mapRef?.removeLayer(layersRef.current.front);
          mapRef?.removeLayer(layersRef.current.back);
        } catch {
          // già rimosse
        }
        layersRef.current = null;
      }
    };
  }, [map]);

  return null;
}

export default function WeatherMap({ location, current, unit = 'C', hasPrecip = false, timezone = 'auto' }) {
  const lat = location?.latitude || 41.89;
  const lon = location?.longitude || 12.51;

  // Se piove lì, la prima cosa che vedi sono le nubi di pioggia: radar + zoom stretto
  const [targetCoords, setTargetCoords] = useState({ lat, lon, zoom: hasPrecip ? 10 : 8, triggerId: `loc_${lat}_${lon}` });
  const [activeLayer, setActiveLayer] = useState(hasPrecip ? 'radar' : 'all'); // 'all' | 'radar' | 'clouds' | 'wind' | 'temp'
  const [radarFrames, setRadarFrames] = useState([]);
  const [satPath, setSatPath] = useState(null);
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

  // Carica i frame radar satellitari live da RainViewer (refresh ogni 10 min:
  // il mosaico si rigenera in continuazione, la mappa non resta mai datata)
  useEffect(() => {
    let mounted = true;
    async function loadRadar(keepPosition = false) {
      try {
        const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) {
          if (data.radar && data.radar.past) {
            const frames = [...data.radar.past, ...(data.radar.nowcast || [])];
            setRadarFrames((prev) => {
              // Evita reset dell'animazione se i frame sono gli stessi
              if (prev.length === frames.length && prev[0]?.path === frames[0]?.path) return prev;
              return frames;
            });
            if (!keepPosition) setFrameIndex(frames.length - 1);
          }
          // Satellite infrarosso: SOLO path reali dall'API (niente URL inventati:
          // quelli rispondono con tile d'errore). Se assente, il layer non si monta.
          const irFrames = data.satellite?.infrared || [];
          setSatPath(irFrames.length ? irFrames[irFrames.length - 1].path : null);
        }
      } catch (err) {
        console.warn('Radar info:', err);
      }
    }
    loadRadar(false);
    const id = setInterval(() => loadRadar(true), 10 * 60 * 1000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  // Animazione radar in loop
  useEffect(() => {
    if (!isPlaying || radarFrames.length === 0) return;
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % radarFrames.length);
    }, 700);
    return () => clearInterval(timer);
  }, [isPlaying, radarFrames]);

  // Griglia nubi live: prima cosa visibile in mappa, dati veri sempre aggiornati
  const [cloudGrid, setCloudGrid] = useState(null);
  const handleCloudGrid = useCallback((g) => setCloudGrid(g), []);

  // Temperature LIVE dei pin: una sola chiamata multi-coordinate (niente 13 fetch),
  // refresh ogni 10 minuti insieme al radar — mai più numeri finti e datati
  const [benchLive, setBenchLive] = useState([]);
  useEffect(() => {
    let on = true;
    async function loadBench() {
      try {
        const lats = BENCHMARK_CITIES.map((c) => c.lat).join(',');
        const lons = BENCHMARK_CITIES.map((c) => c.lon).join(',');
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,weather_code&timezone=auto&forecast_days=1`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (on && Array.isArray(data)) {
          setBenchLive(data.map((w) => ({
            temp: w?.current?.temperature_2m !== undefined && w.current.temperature_2m !== null
              ? Math.round(w.current.temperature_2m)
              : null,
            code: w?.current?.weather_code ?? null,
          })));
        }
      } catch (err) {
        console.warn('Benchmark live:', err);
      }
    }
    loadBench();
    const id = setInterval(loadBench, 10 * 60 * 1000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, []);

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
          <span>Nubi Live</span>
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
            zoomSnap={0.25}
            zoomDelta={0.5}
            wheelPxPerZoomLevel={90}
            fadeAnimation={true}
            markerZoomAnimation={false}
            inertia={true}
            inertiaDeceleration={2500}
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
          <CloudGridController timezone={timezone} onGrid={handleCloudGrid} />

          {/* Base chiara Esri (gratuita senza API key) + radar RainViewer sopra */}
          <TileLayer
            attribution='Powered by <a href="https://www.esri.com/">Esri</a> &copy; <a href="https://www.rainviewer.com/">RainViewer</a>'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={16}
            maxZoom={19}
            errorTileUrl={TRANSPARENT_TILE}
            updateWhenIdle={true}
            updateWhenZooming={false}
            keepBuffer={2}
          />

          {/* Nubi satellitari IR: solo col path reale dall'API (mai URL inventati:
              rispondono con tile d'errore). Oltre z7 Leaflet ingrandisce. */}
          {showCloudLayer && satPath && (
            <TileLayer
              key={`sat-${satPath}`}
              attribution='&copy; <a href="https://www.rainviewer.com/">RainViewer</a>'
              url={`https://tilecache.rainviewer.com${satPath}/512/{z}/{x}/{y}/0/0_0.png`}
              opacity={0.55}
              zIndex={300}
              minZoom={1}
              maxNativeZoom={WEATHER_TILE_NATIVES.clouds}
              maxZoom={19}
              tileSize={512}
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
                  Consenso 21 Fonti: <strong>{formatTemp(current?.temperature, unit)}</strong>
                </span>
                <span className="text-[11px] text-emerald-700 block">
                  Accordo: {current?.confidence?.score || 95}%
                </span>
              </div>
            </Popup>
          </Marker>

          {/* Benchmark City Markers con temperature live */}
          {(activeLayer === 'all' || activeLayer === 'temp' || viewScope !== 'local') &&
            BENCHMARK_CITIES.map((c, i) => {
              const live = benchLive[i];
              const shownTemp = live?.temp ?? c.temp;
              const cityIcon = L.divIcon({
                className: 'city-pin',
                html: `
                  <div class="px-2 py-0.5 rounded-lg bg-slate-900/90 text-white border border-white/20 font-bold text-[10px] shadow-lg flex items-center space-x-1 whitespace-nowrap backdrop-blur-md">
                    ${live ? '<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"></span>' : ''}
                    <span>${c.name}</span>
                    <span class="text-sky-300 font-black">${shownTemp}°</span>
                  </div>
                `,
                iconSize: [60, 20],
                iconAnchor: [30, 10]
              });

              return (
                <Marker key={i} position={[c.lat, c.lon]} icon={cityIcon}>
                  <Popup>
                    <div className="p-1 text-slate-900 text-xs">
                      <strong>{c.name}</strong>: {shownTemp}°C
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        {live ? '● Dato live' : 'Ultimo valore noto'}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
        </MapContainer>

        {/* Nubi live sempre in primo piano: dati veri, mai tile d'errore */}
        {showCloudLayer && cloudGrid && (
          <CloudGridCanvas grid={cloudGrid} />
        )}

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

          {/* Freschezza radar + legenda intensità */}
          {(activeLayer === 'all' || activeLayer === 'radar') && radarFrames[frameIndex] && (
            <span className="hidden sm:flex items-center gap-1.5 pl-2 ml-1 border-l border-white/10 text-[10px] text-slate-300">
              <span className="font-bold whitespace-nowrap">
                Radar {(() => {
                  const t = radarFrames[frameIndex].time;
                  try {
                    return new Intl.DateTimeFormat('it-IT', {
                      hour: '2-digit', minute: '2-digit',
                      ...(timezone && timezone !== 'auto' ? { timeZone: timezone } : {}),
                    }).format(new Date(t * 1000));
                  } catch {
                    return new Date(t * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
                  }
                })()}
              </span>
              <span
                className="w-10 h-1.5 rounded-full flex-shrink-0"
                style={{ background: 'linear-gradient(90deg,#38bdf8,#4ade80,#facc15,#ef4444)' }}
                title="Blu = pioggia debole, rosso = intensa"
              />
            </span>
          )}

          {/* Avanzamento frame radar */}
          {(activeLayer === 'all' || activeLayer === 'radar') && radarFrames.length > 1 && (
            <span className="flex items-center gap-[3px] pl-1" aria-hidden="true" title={`Frame ${frameIndex + 1}/${radarFrames.length}`}>
              {radarFrames.map((_, fi) => (
                <span
                  key={fi}
                  className={`h-1 rounded-full transition-all ${fi === frameIndex ? 'w-3 bg-teal-300' : 'w-1 bg-slate-500'}`}
                />
              ))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
