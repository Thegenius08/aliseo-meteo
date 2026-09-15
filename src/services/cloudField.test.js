import { describe, it, expect } from 'vitest';
import {
  CLOUD_GRID_SIDE,
  buildGrid,
  buildCloudUrl,
  parseCloudField,
  sampleField,
  cloudAlpha,
  cloudColor,
  cloudLabel,
  isContained,
  boundsKey,
  buildCloudRaster,
} from './cloudField.js';

// Bounds realistici per i casi richiesti nella verifica
const BOUNDS = {
  italia: { south: 36.5, north: 47.1, west: 6.6, east: 18.5 },
  lombardia: { south: 44.7, north: 46.6, west: 8.5, east: 11.4 },
  milanoCitta: { south: 45.40, north: 45.55, west: 9.10, east: 9.28 },
  milanoZoom15: { south: 45.455, north: 45.492, west: 9.170, east: 9.210 },
};

describe('buildGrid — campionamento sui bounds reali', () => {
  it('produce 196 punti (14x14) in una sola richiesta', () => {
    const { lats, lons, side } = buildGrid(BOUNDS.italia);
    expect(side).toBe(CLOUD_GRID_SIDE);
    expect(lats).toHaveLength(CLOUD_GRID_SIDE * CLOUD_GRID_SIDE);
    expect(lons).toHaveLength(CLOUD_GRID_SIDE * CLOUD_GRID_SIDE);
  });

  it('copre esattamente i bounds: primo punto a NW, ultimo a SE', () => {
    const { lats, lons } = buildGrid(BOUNDS.lombardia);
    const last = lats.length - 1;
    expect(Number(lats[0])).toBeCloseTo(BOUNDS.lombardia.north, 2);
    expect(Number(lons[0])).toBeCloseTo(BOUNDS.lombardia.west, 2);
    expect(Number(lats[last])).toBeCloseTo(BOUNDS.lombardia.south, 2);
    expect(Number(lons[last])).toBeCloseTo(BOUNDS.lombardia.east, 2);
  });

  it('a zoom città i punti restano DENTRO i bounds (niente campo disallineato)', () => {
    const b = BOUNDS.milanoZoom15;
    const { lats, lons } = buildGrid(b);
    for (const la of lats.map(Number)) {
      expect(la).toBeGreaterThanOrEqual(b.south - 0.001);
      expect(la).toBeLessThanOrEqual(b.north + 0.001);
    }
    for (const lo of lons.map(Number)) {
      expect(lo).toBeGreaterThanOrEqual(b.west - 0.001);
      expect(lo).toBeLessThanOrEqual(b.east + 0.001);
    }
  });

  it('a zoom 15 la spaziatura è dell\'ordine dei km (dettaglio locale)', () => {
    const { lats } = buildGrid(BOUNDS.milanoZoom15);
    const stepDeg = Math.abs(Number(lats[0]) - Number(lats[1]));
    expect(stepDeg).toBeLessThan(0.01); // < ~1 km
  });

  it('l\'URL chiede i 4 campi nuvole e tutte le coordinate', () => {
    const { lats, lons } = buildGrid(BOUNDS.lombardia);
    const url = buildCloudUrl(lats, lons);
    expect(url).toContain('cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high');
    expect(url.split('latitude=')[1].split('&')[0].split(',').length).toBe(CLOUD_GRID_SIDE * CLOUD_GRID_SIDE);
  });
});

describe('parseCloudField — dati reali, nessun valore inventato', () => {
  const makePoint = (cloud, low = 0, high = 0) => ({
    hourly: { time: ['2026-01-01T10:00'], cloud_cover: [cloud], cloud_cover_low: [low], cloud_cover_high: [high] },
  });

  it('legge il valore dell\'ora corrente', () => {
    const json = Array.from({ length: 4 }, () => makePoint(80, 60, 20));
    const field = parseCloudField(json, BOUNDS.lombardia, 2, '2026-01-01T10:30');
    expect(field).not.toBeNull();
    expect(field.total[0]).toBe(80);
    expect(field.low[0]).toBe(60);
    expect(field.high[0]).toBe(20);
  });

  it('risposta inutilizzabile -> null (non si disegna nulla)', () => {
    expect(parseCloudField(null, BOUNDS.italia, 2, '')).toBeNull();
    expect(parseCloudField({}, BOUNDS.italia, 2, '')).toBeNull();
    expect(parseCloudField([], BOUNDS.italia, 2, '')).toBeNull();
  });

  it('dati mancanti per un punto -> 0, non undefined', () => {
    const json = [{ hourly: { time: ['2026-01-01T10:00'] } }, makePoint(50)];
    const field = parseCloudField(json, BOUNDS.italia, 2, '2026-01-01T10:30');
    expect(field.total[0]).toBe(0);
    expect(Number.isNaN(field.total[0])).toBe(false);
    expect(field.total[1]).toBe(50);
  });
});

describe('sampleField — interpolazione continua (nessun buco tra i punti)', () => {
  it('ai nodi restituisce il valore esatto', () => {
    const side = 2;
    const arr = [0, 100, 100, 0]; // 2x2
    expect(sampleField(arr, side, 0, 0)).toBe(0);
    expect(sampleField(arr, side, 1, 0)).toBe(100);
    expect(sampleField(arr, side, 0, 1)).toBe(100);
    expect(sampleField(arr, side, 1, 1)).toBe(0);
  });

  it('a metà strada interpola (campo continuo, non macchie)', () => {
    const side = 2;
    const arr = [0, 100, 0, 100];
    expect(sampleField(arr, side, 0.5, 0)).toBeCloseTo(50, 5);
    expect(sampleField(arr, side, 0.5, 0.5)).toBeCloseTo(50, 5);
  });

  it('fuori dai bordi resta limitato (nessun valore assurdo)', () => {
    const side = 2;
    const arr = [10, 20, 30, 40];
    expect(sampleField(arr, side, -5, -5)).toBe(10);
    expect(sampleField(arr, side, 99, 99)).toBe(40);
  });

  it('campo uniforme al 100%: resta 100 in ogni punto (coperto visibile ovunque)', () => {
    const side = 4;
    const arr = new Float32Array(side * side).fill(100);
    for (let v = 0; v <= side - 1; v += 0.25) {
      for (let u = 0; u <= side - 1; u += 0.25) {
        expect(sampleField(arr, side, u, v)).toBeCloseTo(100, 5);
      }
    }
  });
});

describe('cloudAlpha — visibilità reale su base chiara', () => {
  it('sereno è invisibile', () => {
    expect(cloudAlpha(0)).toBe(0);
    expect(cloudAlpha(1)).toBeLessThan(0.02);
    expect(cloudAlpha(5)).toBeLessThan(0.08); // comunque impercettibile
  });

  it('il coperto è netto ma leggibile (non copre la mappa)', () => {
    expect(cloudAlpha(100)).toBeGreaterThan(0.65);
    expect(cloudAlpha(100)).toBeLessThan(0.8);
  });

  it('cresce in modo monotono', () => {
    const values = [0, 25, 50, 75, 100].map(cloudAlpha);
    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeGreaterThan(values[i - 1]);
    }
  });

  it('a nuvolosità media il velo è già percettibile (>0.35)', () => {
    expect(cloudAlpha(50)).toBeGreaterThan(0.35);
  });
});

describe('cloudColor — struttura da dati reali low/high', () => {
  it('nuvole basse -> più scure delle alte', () => {
    const low = cloudColor(100, 0);
    const high = cloudColor(0, 100);
    expect(low.r).toBeLessThan(high.r);
    expect(low.b).toBeLessThan(high.b);
  });

  it('senza dati usa il caso neutro senza rompersi', () => {
    const c = cloudColor(0, 0);
    expect(Number.isFinite(c.r)).toBe(true);
    expect(c.r).toBeGreaterThan(0);
  });
});

describe('isContained — riuso su zoom (protezione rate limit)', () => {
  const lombardia = { south: 44.7, north: 46.6, west: 8.5, east: 11.4 };
  const milano = { south: 45.40, north: 45.55, west: 9.10, east: 9.28 };
  const milanoZ15 = { south: 45.455, north: 45.492, west: 9.170, east: 9.210 };

  it('una città dentro la regione è contenuta: zoom senza nuove richieste', () => {
    expect(isContained(milano, lombardia)).toBe(true);
    expect(isContained(milanoZ15, lombardia)).toBe(true);
  });

  it('una vista più ampia NON è contenuta: serve campionare', () => {
    expect(isContained(lombardia, milano)).toBe(false);
  });

  it('una vista spostata fuori non è contenuta', () => {
    const roma = { south: 41.8, north: 42.0, west: 12.4, east: 12.6 };
    expect(isContained(roma, lombardia)).toBe(false);
  });

  it('bordi identici sono contenuti (caso di refresh sulla stessa vista)', () => {
    expect(isContained(lombardia, lombardia)).toBe(true);
  });

  it('gestisce input mancanti senza rompersi', () => {
    expect(isContained(null, lombardia)).toBe(false);
    expect(isContained(milano, null)).toBe(false);
  });

  it('la tolleranza assorbe le differenze di arrotondamento', () => {
    // Riquadro leggermente PIÙ PICCOLO: senza tolleranza non contiene nulla,
    // con una tolleranza di 2 millesimi sì (è il caso degli arrotondamenti).
    const quasiPiccolo = { south: 44.701, north: 46.599, west: 8.501, east: 11.399 };
    expect(isContained(lombardia, quasiPiccolo)).toBe(false);
    expect(isContained(lombardia, quasiPiccolo, 0.002)).toBe(true);
  });
});

describe('boundsKey — chiave stabile della vista', () => {
  it('stessa vista -> stessa chiave', () => {
    const b = { south: 44.7, north: 46.6, west: 8.5, east: 11.4 };
    expect(boundsKey(b)).toBe(boundsKey({ ...b }));
  });

  it('viste diverse -> chiavi diverse', () => {
    expect(boundsKey({ south: 1, north: 2, west: 3, east: 4 }))
      .not.toBe(boundsKey({ south: 1, north: 2, west: 3, east: 5 }));
  });
});

describe('buildCloudRaster — i pixel vengono davvero disegnati', () => {
  // Proiezione lineare finta (basta per verificare la pipeline di pixel)
  const makeField = (value) => {
    const side = 4;
    return {
      total: new Float32Array(side * side).fill(value),
      low: new Float32Array(side * side).fill(value),
      high: new Float32Array(side * side).fill(0),
      north: 46.6, south: 44.7, west: 8.5, east: 11.4, side,
    };
  };
  const projector = (cols, rows) => (i, j) => ({
    lat: 46.6 - (2.0 * j) / (rows - 1),
    lng: 8.5 + (2.9 * i) / (cols - 1),
  });

  it('cielo coperto: OGNI pixel è opaco e visibile', () => {
    const cols = 20;
    const rows = 10;
    const { data, painted } = buildCloudRaster(makeField(100), cols, rows, projector(cols, rows));
    expect(painted).toBe(cols * rows);
    // Ogni pixel ha alpha > 0 (il velo esiste davvero)
    for (let p = 3; p < data.length; p += 4) {
      expect(data[p]).toBeGreaterThan(150);
    }
  });

  it('cielo sereno: NESSUN pixel dipinto (non si inventano nuvole)', () => {
    const cols = 20;
    const rows = 10;
    const { data, painted } = buildCloudRaster(makeField(0), cols, rows, projector(cols, rows));
    expect(painted).toBe(0);
    for (let p = 3; p < data.length; p += 4) {
      expect(data[p]).toBe(0);
    }
  });

  it('nuvolosità media: velo presente ma più tenue del coperto', () => {
    const cols = 20;
    const rows = 10;
    const mid = buildCloudRaster(makeField(50), cols, rows, projector(cols, rows));
    const full = buildCloudRaster(makeField(100), cols, rows, projector(cols, rows));
    expect(mid.painted).toBe(cols * rows);
    expect(mid.data[3]).toBeGreaterThan(80);   // visibile
    expect(mid.data[3]).toBeLessThan(full.data[3]); // meno del coperto
  });

  it('il colore è grigio-ardesia (le nuvole si distinguono dalla mappa chiara)', () => {
    const cols = 4;
    const rows = 2;
    const { data } = buildCloudRaster(makeField(100), cols, rows, projector(cols, rows));
    // r < g < b e tutti sotto 200: velo scuro, non bianco invisibile
    expect(data[0]).toBeLessThan(200);
    expect(data[1]).toBeLessThan(200);
    expect(data[2]).toBeLessThan(210);
  });

  it('a zoom altissimo (vista minuscola) il coperto resta visibile', () => {
    // Campo uniforme al 100% e raster grande: nessun buco, nessun vuoto
    const cols = 100;
    const rows = 60;
    const { painted } = buildCloudRaster(makeField(100), cols, rows, projector(cols, rows));
    expect(painted).toBe(cols * rows);
  });

  it('regge un campo con gradiente reale senza lasciare buchi', () => {
    const side = 4;
    const total = new Float32Array(side * side);
    for (let i = 0; i < total.length; i++) total[i] = i * 8; // 0..96
    const field = {
      total, low: new Float32Array(side * side).fill(50),
      high: new Float32Array(side * side).fill(20),
      north: 46.6, south: 44.7, west: 8.5, east: 11.4, side,
    };
    const cols = 30;
    const rows = 20;
    const { data, painted } = buildCloudRaster(field, cols, rows, projector(cols, rows));
    expect(painted).toBeGreaterThan(0);
    // Dove c'è copertura l'alpha è continuo (nessun pixel "bucato" a metà campo)
    let transparentInMiddle = 0;
    for (let j = 5; j < rows - 5; j++) {
      for (let i = 5; i < cols - 5; i++) {
        if (data[(j * cols + i) * 4 + 3] === 0) transparentInMiddle++;
      }
    }
    expect(transparentInMiddle).toBe(0);
  });
});

describe('cloudLabel — le cinque classi richieste', () => {
  it('distingue sereno, poco, parzialmente, molto, coperto', () => {
    expect(cloudLabel(0)).toBe('Sereno');
    expect(cloudLabel(20)).toBe('Poco nuvoloso');
    expect(cloudLabel(50)).toBe('Parzialmente nuvoloso');
    expect(cloudLabel(75)).toBe('Molto nuvoloso');
    expect(cloudLabel(100)).toBe('Coperto');
  });
});
