// MeteoConsensus push-server — invia le allerte anche a web app chiusa.
// Uso: 1) `npm install`  2) chiavi in .env (`npm run gen-vapid`)  3) `npm start`
// Va tenuto in esecuzione su un PC/server sempre acceso con accesso a internet:
// è lui a interrogare Open-Meteo e a svegliare i dispositivi via Web Push
// (FCM/APNs dei browser). Senza questo processo, restano solo gli avvisi in-app.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import webpushModule from 'web-push';

const webpush = webpushModule.default || webpushModule;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- Config da .env (formato KEY=VALUE, senza dipendenze) ---
function loadEnv() {
  const env = {};
  try {
    const raw = fs.readFileSync(path.join(__dirname, '.env'), 'utf-8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq > 0) env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
  } catch {
    // nessun .env: si usano env di sistema / default
  }
  return {
    PORT: Number(env.PORT || process.env.PORT || 4174),
    VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || '',
    VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY || process.env.VAPID_PRIVATE_KEY || '',
    VAPID_CONTACT: env.VAPID_CONTACT || process.env.VAPID_CONTACT || 'mailto:fvma@example.com',
    POLL_MINUTES: Number(env.POLL_MINUTES || process.env.POLL_MINUTES || 30),
  };
}

const config = loadEnv();
if (!config.VAPID_PUBLIC_KEY || !config.VAPID_PRIVATE_KEY) {
  console.error('[push-server] Chiavi VAPID mancanti: imposta .env (vedi .env.example).');
  process.exit(1);
}
webpush.setVapidDetails(config.VAPID_CONTACT, config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY);

// --- Storage iscrizioni (JSON su disco) ---
const STORE_PATH = path.join(__dirname, 'subscriptions.json');
function loadStore() {
  try {
    const data = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
    if (Array.isArray(data.subs)) return data;
  } catch {
    // primo avvio
  }
  return { subs: [] };
}
function saveStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

// --- Derivazione allerte gravi (stesse soglie dell'app, solo alta/estrema) ---
const STORM = [95, 96, 99];
const SNOW = [71, 73, 75, 77, 85, 86];

function deriveSevereAlerts(forecast) {
  const alerts = [];
  const hourly = forecast.hourly || {};
  const daily = forecast.daily || {};
  const current = forecast.current || {};
  const times = hourly.time || [];
  const codes = hourly.weather_code || [];
  const precs = hourly.precipitation || [];

  const stormIdx = codes.findIndex((c, i) => i < 12 && STORM.includes(c));
  if (stormIdx >= 0) {
    const violent = codes[stormIdx] === 96 || codes[stormIdx] === 99;
    alerts.push({
      id: `storm_${String(times[stormIdx]).slice(0, 10)}`,
      title: violent ? 'Temporale violento con grandine' : 'Temporale in arrivo',
      body: 'Tuoni e fulmini sulla tua posizione. Evita spostamenti non necessari.',
    });
  }

  const maxPrec = Math.max(0, ...precs.slice(0, 24).map((v) => Number(v) || 0));
  const maxSum = Math.max(0, ...((daily.precipitation_sum || []).slice(0, 2).map((v) => Number(v) || 0)));
  if (maxPrec >= 4 || maxSum >= 15) {
    alerts.push({
      id: `rain_${new Date().toISOString().slice(0, 10)}`,
      title: maxPrec >= 10 || maxSum >= 30 ? 'Pioggia intensa' : 'Pioggia in arrivo',
      body: `Accumuli fino a ${Math.round(Math.max(maxPrec, maxSum))} mm sulla tua posizione. Guida con prudenza.`,
    });
  }

  const gusts = Number(current.wind_gusts_10m) || 0;
  const maxWind = Math.max(0, ...((daily.wind_speed_10m_max || []).slice(0, 2).map((v) => Number(v) || 0)));
  const kmh = Math.round(Math.max(gusts, maxWind));
  if (kmh >= 50) {
    alerts.push({
      id: `wind_${new Date().toISOString().slice(0, 10)}`,
      title: kmh >= 70 ? 'Raffiche pericolose' : 'Vento forte',
      body: `Raffiche fino a ${kmh} km/h sulla tua posizione.`,
    });
  }

  const maxT = Math.max(-99, ...((daily.temperature_2m_max || []).slice(0, 3).map((v) => Number(v) || -99)));
  if (maxT >= 35) {
    alerts.push({
      id: `heat_${new Date().toISOString().slice(0, 10)}`,
      title: maxT >= 38 ? 'Caldo estremo' : 'Ondata di calore',
      body: `Fino a ${Math.round(maxT)}°C. Bevi molto ed evita il sole nelle ore centrali.`,
    });
  }

  const minT = Math.min(99, ...((daily.temperature_2m_min || []).slice(0, 3).map((v) => Number(v) || 99)));
  if (minT <= -5) {
    alerts.push({
      id: `frost_${new Date().toISOString().slice(0, 10)}`,
      title: 'Gelo intenso',
      body: `Minime fino a ${Math.round(minT)}°C. Possibile ghiaccio su strade e marciapiedi.`,
    });
  }

  const snowIdx = codes.findIndex((c, i) => i < 24 && SNOW.includes(c));
  if (snowIdx >= 0) {
    const blizzard = codes[snowIdx] === 75 || codes[snowIdx] === 86;
    alerts.push({
      id: `snow_${String(times[snowIdx]).slice(0, 10)}`,
      title: blizzard ? 'Bufera di neve' : 'Nevicate in arrivo',
      body: 'Neve sulla tua posizione. Monta le gomme invernali.',
    });
  }

  return alerts;
}

async function checkZone(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m` +
    `&hourly=weather_code,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=3`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return deriveSevereAlerts(await res.json());
}

async function pollOnce() {
  const store = loadStore();
  if (store.subs.length === 0) {
    console.log('[push-server] Nessun iscritto, salto il controllo.');
    return;
  }
  // Raggruppa per zona (0.1° ≈ 11 km): una sola chiamata meteo per zona
  const zones = new Map();
  for (const s of store.subs) {
    const key = `${Number(s.latitude).toFixed(1)}_${Number(s.longitude).toFixed(1)}`;
    if (!zones.has(key)) zones.set(key, { lat: s.latitude, lon: s.longitude, subs: [] });
    zones.get(key).subs.push(s);
  }
  console.log(`[push-server] Controllo ${zones.size} zone per ${store.subs.length} iscritti...`);

  for (const [key, zone] of zones) {
    let alerts = [];
    try {
      alerts = await checkZone(zone.lat, zone.lon);
    } catch (err) {
      console.warn(`[push-server] Zona ${key}:`, err.message);
      continue;
    }
    for (const sub of zone.subs) {
      const known = new Set(sub.lastAlertIds || []);
      const fresh = alerts.filter((a) => !known.has(a.id));
      for (const alert of fresh) {
        try {
          await webpush.sendNotification(sub.subscription, JSON.stringify({
            title: `⚠️ ${alert.title}`,
            body: alert.body,
            tag: `${key}_${alert.id}`,
            url: './',
          }));
          console.log(`[push-server] Inviata "${alert.title}" a ${sub.label || sub.endpoint.slice(0, 40)}`);
        } catch (err) {
          console.warn('[push-server] Invio fallito:', err?.statusCode || err?.message);
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            sub.dead = true; // sottoscrizione scaduta: verrà potata
          }
        }
      }
      sub.lastAlertIds = alerts.map((a) => a.id);
    }
  }

  const before = store.subs.length;
  store.subs = store.subs.filter((s) => !s.dead);
  if (store.subs.length !== before) console.log(`[push-server] Rimossi ${before - store.subs.length} iscritti scaduti.`);
  saveStore(store);
}

// --- HTTP API minima (niente dipendenze) ---
function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 64 * 1024) reject(new Error('Payload troppo grande'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON non valido'));
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === 'GET' && req.url === '/api/status') {
      const store = loadStore();
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, subscriptions: store.subs.length, pollMinutes: config.POLL_MINUTES }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/subscribe') {
      const data = await readJson(req);
      if (!data.subscription?.endpoint || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'subscription endpoint + latitude/longitude richiesti' }));
        return;
      }
      const store = loadStore();
      const existing = store.subs.find((s) => s.endpoint === data.subscription.endpoint);
      const entry = {
        endpoint: data.subscription.endpoint,
        subscription: data.subscription,
        latitude: data.latitude,
        longitude: data.longitude,
        label: String(data.label || '').slice(0, 120),
        updatedAt: new Date().toISOString(),
        lastAlertIds: existing?.lastAlertIds || [],
      };
      if (existing) Object.assign(existing, entry);
      else store.subs.push(entry);
      saveStore(store);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/unsubscribe') {
      const data = await readJson(req);
      const store = loadStore();
      store.subs = store.subs.filter((s) => s.endpoint !== data.endpoint);
      saveStore(store);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  } catch (err) {
    res.writeHead(400);
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

server.listen(config.PORT, () => {
  console.log(`[push-server] In ascolto su http://localhost:${config.PORT} — controllo ogni ${config.POLL_MINUTES} min.`);
  pollOnce().catch((e) => console.warn('[push-server] Primo controllo:', e.message));
  setInterval(() => pollOnce().catch((e) => console.warn('[push-server] Controllo:', e.message)), config.POLL_MINUTES * 60 * 1000);
});
