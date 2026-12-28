import React, { useEffect, useState, useRef, useCallback } from 'react';
// CSS MapLibre qui nel chunk lazy (non nel CSS globale): si scarica solo
// con la mappa. Gli override del tema restano in src/index.css.
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Layers,
  Play,
  Pause,
  Wind,
  Cloud,
  Droplets,
  Maximize2,
  Minimize2,
  Globe,
  Plus,
  Minus,
  Satellite as SatelliteIcon,
  LocateFixed,
} from 'lucide-react';
import { formatTemp, formatWind, getWindDirection } from '../utils/formatters';
import { escapeHtml } from '../utils/escapeHtml';
import MapLegend from './MapLegend';
import MapTimeCursor from './MapTimeCursor';
import {
  snapFrameIndex,
  effectiveFrameTime,
} from '../services/weather/display/mapTime';
import {
  eumetTilesForTime,
  eumetProbeUrlForTime,
  candidateFrameTimes,
  satelliteTimestampLine,
  satLayerForDaylight,
  satModeForDaylight,
  SAT_SOURCE_LABEL,
  SAT_FRAME_COUNT,
  SAT_DAY_LAYER,
  SAT_NIGHT_LAYER,
} from '../services/weather/satellite/satelliteLayers';
import { isDayAtWall, getNowWallString } from '../services/weather/display/weatherDisplay';
import {
  buildGrid,
  buildCloudUrl,
  parseCloudField,
  buildCloudRaster,
  isContained,
} from '../services/cloudField';

// Base cartografica gratuita, senza account né API key.
const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// Citta' benchmark: SOLO coordinate. Temperatura/confidence arrivano dai dati
// live; senza dato live si mostra 'n/d', mai valori fissi di esempio.
const BENCHMARK_CITIES = [
  { name: 'Roma', lat: 41.8919, lon: 12.5113 },
  { name: 'Milano', lat: 45.4643, lon: 9.1895 },
  { name: 'Napoli', lat: 40.8518, lon: 14.2681 },
  { name: 'Firenze', lat: 43.7696, lon: 11.2558 },
  { name: 'Palermo', lat: 38.1157, lon: 13.3615 },
  { name: 'Torino', lat: 45.0703, lon: 7.6869 },
  { name: 'Bologna', lat: 44.4949, lon: 11.3426 },
  { name: 'Venezia', lat: 45.4408, lon: 12.3155 },
  { name: 'Cagliari', lat: 39.2238, lon: 9.1217 },
  { name: 'Parigi', lat: 48.8566, lon: 2.3522 },
  { name: 'Londra', lat: 51.5074, lon: -0.1278 },
  { name: 'New York', lat: 40.7128, lon: -74.0060 },
  { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
];

// Zoom NATIVI massimi RainViewer (radar solo z0-7): oltre, MapLibre ingrandisce
// le tile esistenti (overzoom) e non chiede MAI z inesistenti al server.
// Vedi maxzoom delle sorgenti raster sotto.
const TRANSPARENT_TILE =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

const RADAR_BASE_OPACITY = 0.78;
const RADAR_FADE_MS = 450;

// Satellite OSSERVATIVO (nuvole reali Meteosat, EUMETSAT EUMETView):
// opacita' di default 60% cosi' la Liberty resta leggibile sotto.
const SAT_DEFAULT_OPACITY = 0.6;
const SAT_ANIM_MS = 1500;

/**
 * Canvas Overlay per le Particelle del Vento Fluido (screen-space: invariato
 * rispetto alla versione Leaflet, non dipende dal motore mappa).
 */
function WindCanvasOverlay({ windSpeed = null, windDirection = null, active = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let animId = null;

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

      if (document.hidden) {
        animId = null;
        return;
      }
      animId = requestAnimationFrame(render);
    }

    render();

    // Pausa quando la scheda è nascosta: niente GPU sprecata
    const onVisibility = () => {
      if (document.hidden) {
        if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      } else if (animId === null) {
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('resize', syncSize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, [windSpeed, windDirection, active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-[5]"
      style={{ width: '100%', height: '100%' }}
    />
  );
}

// Passo in pixel CSS del raster interno: piccolo = più definito, più calcolo.
// 4px è il compromesso giusto anche su iPhone.
const CLOUD_RASTER_STEP = 4;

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

/**
 * Scarica la COPERTURA NUVOLOSA REALE sui bounds visibili (non più stimata
 * dallo zoom con tetti): il campo resta allineato alla vista a ogni zoom.
 * Logica pura in services/cloudField.js, qui solo I/O.
 */
async function fetchCloudField(bounds, timezone) {
  const b = {
    south: Math.max(-85, bounds.getSouth()),
    north: Math.min(85, bounds.getNorth()),
    west: bounds.getWest(),
    east: bounds.getEast(),
  };
  const { lats, lons, side } = buildGrid(b);
  const res = await fetch(buildCloudUrl(lats, lons));
  if (!res.ok) return null;
  const data = await res.json();
  return parseCloudField(data, b, side, gridNowWall(timezone));
}

/**
 * Controller del campo nuvoloso (stessa strategia anti rate-limit di prima):
 * 1. vista dentro l'area campionata e campo fresco → riuso, zero richieste;
 * 2. backoff esponenziale su errore, mantengo l'ultimo campo valido.
 */
function CloudFieldController({ map, timezone, onField }) {
  const cache = useRef({ field: null, at: 0, backoffUntil: 0, failures: 0 });
  const onFieldRef = useRef(onField);
  useEffect(() => {
    onFieldRef.current = onField;
  }, [onField]);

  useEffect(() => {
    if (!map) return undefined;
    let dead = false;
    let timer = null;

    const sizeOf = () => {
      const el = map.getContainer();
      return { w: el.clientWidth || 800, h: el.clientHeight || 400 };
    };

    const push = (field) => {
      const { w, h } = sizeOf();
      onFieldRef.current({ field, map, w, h, tick: Date.now() });
    };

    const toBounds = () => {
      const b = map.getBounds();
      return {
        south: Math.max(-85, b.getSouth()),
        north: Math.min(85, b.getNorth()),
        west: b.getWest(),
        east: b.getEast(),
      };
    };

    async function update() {
      const view = toBounds();
      const now = Date.now();
      const fresh = now - cache.current.at < 10 * 60 * 1000;

      if (cache.current.field && fresh && isContained(view, cache.current.field)) {
        push(cache.current.field);
        return;
      }
      if (now < cache.current.backoffUntil) {
        if (cache.current.field) push(cache.current.field);
        return;
      }

      const target = cache.current.field && fresh
        ? {
            south: Math.min(view.south, cache.current.field.south),
            north: Math.max(view.north, cache.current.field.north),
            west: Math.min(view.west, cache.current.field.west),
            east: Math.max(view.east, cache.current.field.east),
          }
        : view;

      try {
        const field = await fetchCloudField(target, timezone);
        if (dead) return;
        if (!field) throw new Error('campo non disponibile');
        cache.current = { field, at: Date.now(), backoffUntil: 0, failures: 0 };
        push(field);
      } catch (err) {
        cache.current.failures = Math.min(cache.current.failures + 1, 4);
        const wait = Math.min(10 * 60 * 1000, 60000 * 2 ** (cache.current.failures - 1));
        cache.current.backoffUntil = Date.now() + wait;
        console.warn(`Campo nuvoloso non aggiornato (${err?.message || err}); riprovo tra ${Math.round(wait / 1000)}s`);
        if (cache.current.field) push(cache.current.field);
      }
    }

    // Debounce: durante trascinamento/zoom non si scarica nulla
    const debounced = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 500);
    };
    // Durante il movimento riproietta il campo in memoria (nessuna richiesta)
    const reproject = () => {
      if (cache.current.field) push(cache.current.field);
    };

    update();
    map.on('moveend', debounced);
    map.on('zoomend', debounced);
    map.on('resize', debounced);
    map.on('move', reproject);
    map.on('zoom', reproject);
    return () => {
      dead = true;
      if (timer) clearTimeout(timer);
      map.off('moveend', debounced);
      map.off('zoomend', debounced);
      map.off('resize', debounced);
      map.off('move', reproject);
      map.off('zoom', reproject);
    };
  }, [map, timezone]);

  return null;
}

/**
 * Campo nuvoloso continuo: raster interpolato bilinearmente in proiezione
 * Mercator (via map.project/unproject), allineato alla vista a qualsiasi zoom.
 * Onestà dei dati: niente nuvole finte, sereno = trasparente.
 */
function CloudFieldCanvas({ grid, mercator }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !grid?.map || !grid.field || !mercator) return;
    const { map, w, h } = grid;
    if (!w || !h) return;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * DPR);
    canvas.height = Math.round(h * DPR);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, w, h);

    let yTop;
    let yBottom;
    let lonLeft;
    let lonRight;
    try {
      const tl = map.unproject([0, 0]);
      const br = map.unproject([w, h]);
      yTop = mercator.fromLngLat(tl).y;
      yBottom = mercator.fromLngLat(br).y;
      lonLeft = tl.lng;
      lonRight = br.lng;
    } catch {
      return;
    }

    const cols = Math.max(2, Math.ceil(w / CLOUD_RASTER_STEP));
    const rows = Math.max(2, Math.ceil(h / CLOUD_RASTER_STEP));

    const latByRow = new Float32Array(rows);
    for (let j = 0; j < rows; j++) {
      const mercY = yTop + ((yBottom - yTop) * j) / (rows - 1);
      latByRow[j] = new mercator(0, mercY).toLngLat().lat;
    }
    const latLngAt = (i, j) => ({
      lat: latByRow[j],
      lng: lonLeft + ((lonRight - lonLeft) * i) / (cols - 1),
    });

    // Raster puro e testato (services/cloudField.js)
    const { data, painted } = buildCloudRaster(grid.field, cols, rows, latLngAt);
    if (painted === 0) return; // cielo sereno su tutta la vista: nessun velo

    const off = document.createElement('canvas');
    off.width = cols;
    off.height = rows;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;
    const img = offCtx.createImageData(cols, rows);
    img.data.set(data);
    offCtx.putImageData(img, 0, 0);

    // Ingrandimento con smoothing: da raster 4px a schermo diventa un velo continuo
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, cols, rows, 0, 0, w, h);
  }, [grid, mercator]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none"
      style={{ zIndex: 4, width: '100%', height: '100%' }}
    />
  );
}

function radarTilesUrl(path) {
  return `https://tilecache.rainviewer.com${path}/256/{z}/{x}/{y}/2/1_1.png`;
}

export default function WeatherMap({ location, current, unit = 'C', hasPrecip = false, timezone = 'auto', sunrise = null, sunset = null, sourceCount = 0 }) {
  const lat = location?.latitude || 41.89;
  const lon = location?.longitude || 12.51;
  // Prodotto satellitare in base alla luce LOCALE: TrueColor di giorno (foto
  // reale), infrarosso di notte (il visibile sarebbe nero). Stessi istanti.
  const satIsDay = isDayAtWall(getNowWallString(timezone), sunrise, sunset, true);
  const satLayer = satLayerForDaylight(satIsDay);
  const satMode = satModeForDaylight(satIsDay);

  // Se piove lì, la prima cosa che vedi sono le nubi di pioggia: radar + zoom stretto
  const [targetCoords, setTargetCoords] = useState({ lat, lon, zoom: hasPrecip ? 10 : 8, triggerId: `loc_${lat}_${lon}` });
  // Default 'all': nuvole E radar insieme.
  const [activeLayer, setActiveLayer] = useState('all'); // 'all' | 'satellite' | 'clouds' | 'radar' | 'wind'
  const [radarFrames, setRadarFrames] = useState([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  // Satellite OSSERVATO (separato dal forecast): frame validati + timestamp reale.
  const [satFrames, setSatFrames] = useState([]);
  const [satIndex, setSatIndex] = useState(0);
  const [satStatus, setSatStatus] = useState('loading'); // loading | ok | unavailable
  const [satOpacity, setSatOpacity] = useState(SAT_DEFAULT_OPACITY);
  // Cursore temporale unificato: null = live-follow su NOW (iniziale).
  const [cursorMs, setCursorMs] = useState(null);
  const live = cursorMs === null;
  const nowMs = Date.now();
  const selectedMs = live ? nowMs : cursorMs;
  const [isExpanded, setIsExpanded] = useState(false);
  const [viewScope, setViewScope] = useState('local');

  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const mlRef = useRef(null);
  const [map, setMap] = useState(null);
  const markersRef = useRef([]);
  const radarStateRef = useRef(null);
  const triggerRef = useRef(null);

  // Aggiorna posizione programmaticamente solo al cambio località
  useEffect(() => {
    setTargetCoords({
      lat: location?.latitude || 41.89,
      lon: location?.longitude || 12.51,
      zoom: 8,
      triggerId: `loc_${location?.latitude}_${location?.longitude}`
    });
  }, [location?.latitude, location?.longitude]);

  // Inizializza MapLibre + OpenFreeMap Liberty (import dinamico: niente WebGL
  // al load del modulo, chunk separato, test jsdom al sicuro).
  //
  // Worker OBBLIGATORIO (causa storica della mappa bianca): maplibre-gl v6
  // carica il worker come file separato risolto da import.meta.url, che nel
  // bundle Vite non esiste -> "Worker failed to load" -> tile mai parsati ->
  // mappa bianca con solo marker DOM. I file in public/maplibre/ sono la copia
  // esatta di node_modules/maplibre-gl/dist (stessa versione del package.json):
  // ad ogni upgrade di maplibre-gl ricopiarli + alzare CACHE_NAME in sw.js.
  useEffect(() => {
    let dead = false;
    let mapInstance = null;
    (async () => {
      try {
        const ml = await import('maplibre-gl');
        if (dead || !containerRef.current) return;
        mlRef.current = ml;
        try {
          const workerUrl = new URL('maplibre/maplibre-gl-worker.mjs', document.baseURI).href;
          ml.setWorkerUrl(workerUrl);
        } catch { /* fallback al default del bundler */ }
        mapInstance = new ml.Map({
          container: containerRef.current,
          style: OPENFREEMAP_LIBERTY_STYLE,
          center: [lon, lat],
          zoom: 8,
          minZoom: 2,
          maxZoom: 18,
          attributionControl: { compact: true },
          renderWorldCopies: false,
          trackResize: true,
        });
        mapRef.current = mapInstance;
        try { window.__atmoMap = mapInstance; } catch { /* solo debug locale */ }
        // Errori di style/source/tile in console con prefisso: mai mappa
        // bianca e silenziosa, la causa resta sempre tracciabile.
        mapInstance.on('error', (e) => {
          console.warn('[maplibre]', e?.error?.message || e?.error || e);
        });
        setMap(mapInstance);
      } catch (err) {
        console.warn('Mappa non inizializzata:', err?.message || err);
      }
    })();
    return () => {
      dead = true;
      try { mapInstance?.remove(); } catch { /* gia' rimossa */ }
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isExpanded) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setIsExpanded(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isExpanded]);

  // Resize esplicito su expand/collapse (oltre a trackResize automatico)
  useEffect(() => {
    if (!map) return;
    const id = window.setTimeout(() => {
      try { map.resize(); } catch { /* ignora */ }
    }, 60);
    return () => window.clearTimeout(id);
  }, [map, isExpanded]);

  // Vista sicura: flyTo solo su trigger nuovo (cambio località/scope)
  useEffect(() => {
    if (!map || !targetCoords) return;
    if (triggerRef.current === targetCoords.triggerId) return;
    triggerRef.current = targetCoords.triggerId;
    try {
      map.flyTo({ center: [targetCoords.lon, targetCoords.lat], zoom: targetCoords.zoom, duration: 800 });
    } catch {
      try { map.setCenter([targetCoords.lon, targetCoords.lat]); map.setZoom(targetCoords.zoom); } catch { /* ignora */ }
    }
  }, [map, targetCoords]);

  // Sorgenti + layer radar a doppio buffer con dissolvenza incrociata.
  useEffect(() => {
    if (!map || !mlRef.current) return undefined;
    const ensure = () => {
      try {
      if (!radarStateRef.current) {
        const mk = (suffix) => {
          const srcId = `radar-${suffix}`;
          if (!map.getSource(srcId)) {
            map.addSource(srcId, {
              type: 'raster',
              tiles: [TRANSPARENT_TILE],
              tileSize: 256,
              // Native RainViewer max z7: oltre MapLibre fa overzoom, mai z inesistenti.
              maxzoom: 7,
              attribution: '&copy; <a href="https://www.rainviewer.com/">RainViewer</a>',
            });
            map.addLayer({
              id: `radar-layer-${suffix}`,
              type: 'raster',
              source: srcId,
              paint: {
                'raster-opacity': 0,
                'raster-opacity-transition': { duration: RADAR_FADE_MS },
                'raster-fade-duration': 0,
              },
            });
          }
        };
        mk('front');
        mk('back');
        radarStateRef.current = { showingFront: true };
      }
      } catch { /* stile non pronto: il radar resta spento, la mappa vive */ }
    };
    const apply = (path) => {
      ensure();
      const st = radarStateRef.current;
      const showId = st.showingFront ? 'front' : 'back';
      const hideId = st.showingFront ? 'back' : 'front';
      try {
        if (path) map.getSource(`radar-${hideId}`)?.setTiles([radarTilesUrl(path)]);
        map.setPaintProperty(`radar-layer-${hideId}`, 'raster-opacity', path ? RADAR_BASE_OPACITY : 0);
        map.setPaintProperty(`radar-layer-${showId}`, 'raster-opacity', 0);
        st.showingFront = !st.showingFront;
      } catch { /* layer non pronto */ }
    };
    if (!map.isStyleLoaded()) {
      const onLoad = () => apply(radarStateRef.current?.path);
      map.once('load', onLoad);
      return () => { try { map.off('load', onLoad); } catch { /* ignora */ } };
    }
    apply(radarStateRef.current?.path);
    return undefined;
  }, [map]);

  // Frame radar effettivo: live = animazione, scrub = frame reale <= istante.
  const radarFramesMs = radarFrames.map((f) => f.time * 1000);
  const radarSnap = snapFrameIndex(radarFramesMs, selectedMs);
  const effRadarIndex = live
    ? frameIndex
    : (radarSnap >= 0 ? radarSnap : Math.max(0, radarFrames.length - 1));
  const effRadarFrame = radarFrames[effRadarIndex] || null;
  const effRadarTimeMs = effRadarFrame ? effRadarFrame.time * 1000 : null;

  // Frame radar corrente -> dissolvenza verso le nuove tile.
  // Visibile solo se il layer radar e' attivo e il frame esiste.
  useEffect(() => {
    if (!map || !mlRef.current || !radarStateRef.current) return;
    const path = effRadarFrame?.path || null;
    const visible = (activeLayer === 'all' || activeLayer === 'radar') && !!path;
    radarStateRef.current.path = path;
    const st = radarStateRef.current;
    const hideId = st.showingFront ? 'back' : 'front';
    const showId = st.showingFront ? 'front' : 'back';
    try {
      if (path) map.getSource(`radar-${hideId}`)?.setTiles([radarTilesUrl(path)]);
      map.setPaintProperty(`radar-layer-${hideId}`, 'raster-opacity', visible ? RADAR_BASE_OPACITY : 0);
      map.setPaintProperty(`radar-layer-${showId}`, 'raster-opacity', 0);
      st.showingFront = !st.showingFront;
    } catch { /* layer non pronto */ }
  }, [map, radarFrames, effRadarFrame, activeLayer]);

  // Carica i frame radar satellitari live da RainViewer (refresh ogni 10 min)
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
              if (prev.length === frames.length && prev[0]?.path === frames[0]?.path) return prev;
              return frames;
            });
            if (!keepPosition) setFrameIndex(frames.length - 1);
          }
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

  // Animazione radar in loop (solo live: lo scrub fissa l'istante)
  useEffect(() => {
    if (!isPlaying || !live || radarFrames.length === 0) return;
    const timer = setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % radarFrames.length);
    }, 700);
    return () => clearInterval(timer);
  }, [isPlaying, live, radarFrames]);

  // Frame satellitari OSSERVATI: solo istanti realmente disponibili (probe
  // GetMap su riquadro piccolo, prodotto giorno/notte corrente). Risposta
  // valida = immagine PNG (anche trasparente: cielo sereno e' un dato reale).
  // Mai frame inventati: se nessuno e' valido -> unavailable e la mappa
  // continua con radar + forecast.
  useEffect(() => {
    let dead = false;
    async function loadSatellite() {
      try {
        const candidates = candidateFrameTimes(Date.now(), SAT_FRAME_COUNT);
        const valid = [];
        for (const t of candidates) {
          try {
            const res = await fetch(eumetProbeUrlForTime(t, satLayer));
            const ct = res.headers.get('content-type') || '';
            if (res.ok && ct.startsWith('image/')) valid.push({ time: t });
          } catch {
            // frame saltato: si usano solo quelli verificati
          }
          if (dead) return;
        }
        if (dead) return;
        if (valid.length === 0) {
          setSatStatus('unavailable');
          setSatFrames([]);
          return;
        }
        setSatFrames(valid);
        setSatIndex(valid.length - 1);
        setSatStatus('ok');
      } catch {
        if (!dead) setSatStatus('unavailable');
      }
    }
    loadSatellite();
    const id = setInterval(loadSatellite, 10 * 60 * 1000);
    return () => {
      dead = true;
      clearInterval(id);
    };
  }, [satLayer]);

  const satVisible = (activeLayer === 'all' || activeLayer === 'satellite') && satFrames.length > 0;
  const satNewest = satFrames.length > 0 ? satFrames[satFrames.length - 1].time : null;
  // Frame satellite effettivo: live = animazione, scrub = osservato <= istante.
  const satSnap = snapFrameIndex(satFrames, selectedMs);
  const effSatIndex = live
    ? satIndex
    : (satSnap >= 0 ? satSnap : satFrames.length - 1);
  const effSatTimeMs = effectiveFrameTime(satFrames, live ? Date.now() : selectedMs);
  // Orario del frame radar EFFETTIVO (stessa timezone della localita').
  const radarTimeLabel = (() => {
    const t = effRadarFrame?.time;
    if (t === null || t === undefined) return null;
    try {
      return new Intl.DateTimeFormat('it-IT', {
        hour: '2-digit', minute: '2-digit',
        ...(timezone && timezone !== 'auto' ? { timeZone: timezone } : {}),
      }).format(new Date(t * 1000));
    } catch {
      return new Date(t * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    }
  })();

  // Stile pronto: le sorgenti raster si aggiungono SOLO dopo il load, mai prima
  // (addSource a stile non pronto lancia e lascerebbe il layer fantasma).
  const [satStyleReady, setSatStyleReady] = useState(false);
  useEffect(() => {
    if (!map) return undefined;
    if (map.isStyleLoaded()) {
      setSatStyleReady(true);
      return undefined;
    }
    const onLoad = () => setSatStyleReady(true);
    map.once('load', onLoad);
    return () => {
      try { map.off('load', onLoad); } catch { /* ignora */ }
    };
  }, [map]);

  // Sorgenti + layer + frame + visibilita' + opacita' del satellite.
  // Due layer (visibile diurno / infrarosso notturno), solo quello coerente
  // con la luce locale e' visibile. Un unico effetto a stile pronto: no race.
  // L'IR notturno usa raster-contrast (stretch standard del telerilevamento)
  // cosi' le nubi spiccano sul fondo senza inventare forme.
  useEffect(() => {
    if (!map || !satStyleReady || !satFrames.length) return;
    const frame = satFrames[effSatIndex] || satFrames[satFrames.length - 1];
    const showDay = satVisible && satIsDay;
    const showNight = satVisible && !satIsDay;
    try {
      for (const [suffix, layer, contrast] of [['day', SAT_DAY_LAYER, 0], ['night', SAT_NIGHT_LAYER, 0.4]]) {
        const srcId = `satellite-${suffix}`;
        const layerId = `satellite-layer-${suffix}`;
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: 'raster',
            tiles: eumetTilesForTime(frame.time, layer),
            tileSize: 256,
            // MTG nativo ~1-2 km: oltre MapLibre fa overzoom
            // (morbido ma onesto, mai precisione inventata: vedi legenda).
            maxzoom: 12,
            attribution: `Contains modified <a href="https://www.eumetsat.int/">EUMETSAT</a> Meteosat product ${new Date().getFullYear()}`,
          });
          map.addLayer({
            id: layerId,
            type: 'raster',
            source: srcId,
            paint: {
              'raster-opacity': SAT_DEFAULT_OPACITY,
              'raster-opacity-transition': { duration: 400 },
              'raster-fade-duration': 0,
              ...(contrast ? { 'raster-contrast': contrast } : {}),
            },
          });
        } else {
          map.getSource(srcId).setTiles(eumetTilesForTime(frame.time, layer));
        }
      }
      map.setLayoutProperty('satellite-layer-day', 'visibility', showDay ? 'visible' : 'none');
      map.setLayoutProperty('satellite-layer-night', 'visibility', showNight ? 'visible' : 'none');
      map.setPaintProperty('satellite-layer-day', 'raster-opacity', satOpacity);
      map.setPaintProperty('satellite-layer-night', 'raster-opacity', satOpacity);
    } catch {
      // stile ricaricato a meta': il prossimo tick riesegue (dipendenze sotto)
    }
  }, [map, satStyleReady, satFrames, effSatIndex, satVisible, satIsDay, satOpacity]);

  // Animazione temporale osservata (solo live + frame verificati).
  useEffect(() => {
    if (!isPlaying || !live || !satVisible || satFrames.length < 2) return;
    const timer = setInterval(() => {
      setSatIndex((prev) => (prev + 1) % satFrames.length);
    }, SAT_ANIM_MS);
    return () => clearInterval(timer);
  }, [isPlaying, live, satVisible, satFrames.length]);

  // Griglia nubi live: prima cosa visibile in mappa, dati veri sempre aggiornati
  const [cloudField, setCloudField] = useState(null);
  const handleCloudField = useCallback((f) => setCloudField(f), []);

  // Temperature LIVE dei pin: una sola chiamata multi-coordinate, refresh ogni
  // 10 minuti insieme al radar — mai più numeri finti e datati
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

  // Marker MapLibre: pin utente + città benchmark (ricostruiti ai cambi dati)
  useEffect(() => {
    if (!map || !mlRef.current) return undefined;
    const ml = mlRef.current;
    const created = [];
    try {
      const userEl = document.createElement('div');
      userEl.innerHTML = `
        <div class="relative flex items-center justify-center">
          <div class="absolute w-10 h-10 rounded-full bg-sky-400/30 animate-ping"></div>
          <div class="relative px-3 py-1.5 bg-slate-900/90 text-sky-300 border border-sky-400/90 rounded-full font-black text-xs shadow-2xl flex items-center space-x-1.5">
            <span class="text-amber-400">📍</span>
            <span>${escapeHtml(location?.name || 'Zona')}: ${formatTemp(current?.temperature, unit)}</span>
          </div>
        </div>`;
      const userPopup = new ml.Popup({ offset: 18 }).setHTML(
        `<div style="font-family:sans-serif"><strong style="font-size:13px">${escapeHtml(location?.name || '')}</strong><br/>` +
        `<span style="font-size:12px">Consenso ${sourceCount ? `${sourceCount} Fonti` : 'multi-fonte'}: <strong>${formatTemp(current?.temperature, unit)}</strong></span><br/>` +
        `<span style="font-size:11px;color:#059669">Accordo: ${current?.confidence?.score != null ? `${Math.round(current.confidence.score)}%` : 'dato non disponibile'}</span></div>`
      );
      created.push(new ml.Marker({ element: userEl, anchor: 'center' }).setLngLat([lon, lat]).setPopup(userPopup).addTo(map));

      if (activeLayer === 'all' || viewScope !== 'local') {
        BENCHMARK_CITIES.forEach((c, i) => {
          const live = benchLive[i];
          const shownTemp = live?.temp ?? null;
          const el = document.createElement('div');
          el.innerHTML = `
            <div class="px-2 py-0.5 rounded-lg bg-slate-900/90 text-white border border-white/20 font-bold text-[10px] shadow-lg flex items-center space-x-1 whitespace-nowrap">
              ${live ? '<span style="display:inline-block;width:6px;height:6px;border-radius:9999px;background:#34d399"></span>' : ''}
              <span>${escapeHtml(c.name)}</span>
              <span style="color:#7dd3fc;font-weight:900">${shownTemp != null ? `${shownTemp}°` : 'n/d'}</span>
            </div>`;
          const popup = new ml.Popup({ offset: 12 }).setHTML(
            `<div style="font-family:sans-serif;font-size:12px"><strong>${escapeHtml(c.name)}</strong>: ${shownTemp != null ? `${shownTemp}°C` : 'dato non disponibile'}<br/>` +
            `<span style="font-size:10px;color:#059669;font-weight:600">${live ? '● Dato live' : 'Dato live non disponibile'}</span></div>`
          );
          created.push(new ml.Marker({ element: el, anchor: 'center' }).setLngLat([c.lon, c.lat]).setPopup(popup).addTo(map));
        });
      }
    } catch { /* mappa non pronta */ }
    markersRef.current = created;
    return () => {
      for (const m of created) {
        try { m.remove(); } catch { /* gia' rimosso */ }
      }
      markersRef.current = [];
    };
  }, [map, lat, lon, location?.name, current?.temperature, current?.confidence?.score, unit, benchLive, activeLayer, viewScope, sourceCount]);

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

  const showCloudLayer = activeLayer === 'all' || activeLayer === 'clouds';

  return (
    <div
      {...(isExpanded ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Mappa meteorologica espansa' } : {})}
      className={`liquid-glass p-3.5 sm:p-5 md:p-7 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 sm:space-y-4 relative transition-all duration-300 ${
      isExpanded ? 'fixed inset-4 z-50 overflow-y-auto flex flex-col bg-slate-950/95 backdrop-blur-3xl' : ''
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
            onClick={() => handleScopeChange('local')}
            className="p-2 rounded-2xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 transition"
            title="La mia posizione: centra sulle coordinate della previsione"
            aria-label="Centra sulla mia posizione"
          >
            <LocateFixed size={16} />
          </button>

          <button
            type="button"
            aria-label={isExpanded ? 'Riduci mappa' : 'Espandi mappa'}
            aria-pressed={isExpanded}
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-2xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/10 transition"
            title={isExpanded ? 'Riduci visuale' : 'Espandi a schermo intero'}
          >
            {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {/* Layer separati: OSSERVATO (satellite/radar) vs PREVISTO (modelli) */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1" role="group" aria-label="Livelli mappa">
        <button
          onClick={() => setActiveLayer('satellite')}
          aria-pressed={activeLayer === 'satellite'}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'satellite'
              ? 'bg-violet-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
          title="Nuvole osservate dal satellite (non una previsione)"
        >
          <SatelliteIcon size={13} />
          <span>Satellite</span>
        </button>

        <button
          onClick={() => setActiveLayer('clouds')}
          aria-pressed={activeLayer === 'clouds'}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'clouds'
              ? 'bg-slate-600 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
          title="Copertura nuvolosa prevista dai modelli"
        >
          <Cloud size={13} />
          <span>Nuvole previste</span>
        </button>

        <button
          onClick={() => setActiveLayer('radar')}
          aria-pressed={activeLayer === 'radar'}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'radar'
              ? 'bg-teal-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Droplets size={13} />
          <span>Pioggia</span>
        </button>

        <button
          onClick={() => setActiveLayer('wind')}
          aria-pressed={activeLayer === 'wind'}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'wind'
              ? 'bg-sky-500 text-white border-transparent shadow-md'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Wind size={13} />
          <span>Vento</span>
        </button>

        <button
          onClick={() => setActiveLayer('all')}
          aria-pressed={activeLayer === 'all'}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition ${
            activeLayer === 'all'
              ? 'bg-gradient-to-r from-sky-500 to-teal-500 text-white border-transparent shadow-lg'
              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
          }`}
        >
          <Layers size={13} />
          <span>Tutti</span>
        </button>
      </div>

      {/* Pannello METEO: osservato vs previsto + timestamp reali dei layer */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
        <span className="font-black uppercase tracking-wider text-slate-400">Meteo</span>
        {satStatus === 'ok' && satNewest ? (
          <span title="Nuvole osservate dal satellite MTG (EUMETSAT: visibile ~0.5 km di giorno, infrarosso ~2 km di notte)">
            🛰 Nuvole osservate · {satelliteTimestampLine(satNewest, Date.now(), timezone)}
          </span>
        ) : satStatus === 'loading' ? (
          <span>🛰 Satellite: ricerca osservazioni…</span>
        ) : (
          <span>🛰 Satellite non disponibile</span>
        )}
        <span className="text-slate-500">· Fonte: {SAT_SOURCE_LABEL} (osservazione, non previsione)</span>
      </div>

      {/* Opacita' satellite: la Liberty resta leggibile sotto le nubi */}
      {satVisible && (
        <div className="flex items-center gap-2 text-[11px] text-slate-300">
          <span className="font-bold">Opacità nubi</span>
          <input
            type="range"
            min={15}
            max={100}
            value={Math.round(satOpacity * 100)}
            onChange={(e) => setSatOpacity(Number(e.target.value) / 100)}
            className="w-32 accent-violet-400"
            aria-label="Opacità layer satellitare"
          />
          <span className="font-black text-slate-100">{Math.round(satOpacity * 100)}%</span>
        </div>
      )}

      {/* Legenda dinamica: solo i layer visibili, ognuno con la sua scala */}
      <MapLegend
        showSatellite={satVisible}
        showRadar={activeLayer === 'all' || activeLayer === 'radar'}
        showForecast={showCloudLayer}
        showWind={activeLayer === 'all' || activeLayer === 'wind'}
        satTimestamp={satNewest ? satelliteTimestampLine(satNewest, Date.now(), timezone) : null}
        satSource={`${SAT_SOURCE_LABEL} · ${satMode === 'night' ? 'infrarosso' : 'visibile HR'}`}
        satResolution="~0.5 km giorno · ~2 km notte · Europa/Africa"
        satMode={satMode}
        radarTime={radarTimeLabel}
        windSpeed={current?.windSpeed ?? null}
      />

      {/* Cursore temporale unificato (-30m osservato → +12h forecast) */}
      <MapTimeCursor
        nowMs={nowMs}
        valueMs={cursorMs}
        isLive={live}
        onScrub={(ms) => setCursorMs(ms)}
        onGoLive={() => setCursorMs(null)}
        satTimeMs={effSatTimeMs}
        radarTimeMs={effRadarTimeMs}
        timezone={timezone}
      />

      {/* Map Interactive Canvas */}
      <div className={`w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-white/20 relative shadow-2xl ${
        isExpanded ? 'flex-1 min-h-[450px]' : 'h-[300px] sm:h-[380px]'
      }`}>
        <div
          ref={containerRef}
          className="h-full w-full"
          style={{ background: '#0b111e' }}
          role="application"
          aria-label="Mappa meteorologica interattiva"
        />
        {map && <CloudFieldController map={map} timezone={timezone} onField={handleCloudField} />}

        {/* Nubi live sempre in primo piano: dati veri, mai tile d'errore */}
        {showCloudLayer && cloudField && (
          <CloudFieldCanvas grid={cloudField} mercator={mlRef.current?.MercatorCoordinate || null} />
        )}

        {/* Dynamic Wind Streamlines Canvas */}
        {(activeLayer === 'all' || activeLayer === 'wind') && Number.isFinite(current?.windSpeed) && Number.isFinite(current?.windDirection) && (
          <WindCanvasOverlay
            windSpeed={current.windSpeed}
            windDirection={current.windDirection}
            active={true}
          />
        )}

        {/* Zoom +/- coerenti col tema (il controllo di default e' disabilitato) */}
        <div className="absolute top-3 right-3 z-[6] flex flex-col gap-1.5">
          <button
            onClick={() => { try { map?.zoomIn({ duration: 300 }); } catch { /* ignora */ } }}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-white/15 transition"
            title="Avvicina"
            aria-label="Avvicina la mappa"
          >
            <Plus size={15} />
          </button>
          <button
            onClick={() => { try { map?.zoomOut({ duration: 300 }); } catch { /* ignora */ } }}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-white/15 transition"
            title="Allontana"
            aria-label="Allontana la mappa"
          >
            <Minus size={15} />
          </button>
        </div>

        {/* Floating Controls Badge */}
        <div className="absolute bottom-3 left-3 z-[6] flex items-center space-x-2 bg-slate-900/90 border border-white/15 backdrop-blur-xl px-3.5 py-2 rounded-2xl text-xs text-slate-100 shadow-2xl">
          {(activeLayer === 'all' || activeLayer === 'radar') && (
            <button
              type="button"
              aria-label={isPlaying ? 'Pausa radar' : 'Riproduci radar'}
              aria-pressed={isPlaying}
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
                ? (Number.isFinite(current?.windSpeed) ? `Vento: ${formatWind(current.windSpeed)} (${getWindDirection(current?.windDirection)})` : 'Vento: dato non disponibile')
                : activeLayer === 'clouds'
                ? (Number.isFinite(current?.cloudCover) ? `Copertura Nuvole: ${Math.round(Math.min(100, Math.max(0, current.cloudCover)))}%` : 'Copertura Nuvole: dato non disponibile')
                : 'Mappa Dinamica Attiva'}
            </span>
          </div>

          {/* Freschezza radar (la scala dBZ sta nella legenda dinamica) */}
          {(activeLayer === 'all' || activeLayer === 'radar') && effRadarFrame && (
            <span className="hidden sm:flex items-center gap-1.5 pl-2 ml-1 border-l border-white/10 text-[10px] text-slate-300">
              <span className="font-bold whitespace-nowrap">
                Radar {radarTimeLabel}
              </span>
            </span>
          )}

          {/* Avanzamento frame radar (evidenzia quello effettivo) */}
          {(activeLayer === 'all' || activeLayer === 'radar') && radarFrames.length > 1 && (
            <span className="flex items-center gap-[3px] pl-1" aria-hidden="true" title={`Frame ${effRadarIndex + 1}/${radarFrames.length}`}>
              {radarFrames.map((_, fi) => (
                <span
                  key={fi}
                  className={`h-1 rounded-full transition-all ${fi === effRadarIndex ? 'w-3 bg-teal-300' : 'w-1 bg-slate-500'}`}
                />
              ))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
