// Campo di copertura nuvolosa: campionamento reale + interpolazione continua.
// Logica pura e testabile (nessuna dipendenza da Leaflet o dal DOM).
//
// Perché esiste: RainViewer non pubblica più frame satellitari (array vuoto,
// verificato) e comunque le sue tile si fermano a z7 — inutili sullo zoom
// città. Open-Meteo fornisce invece cloud_cover reale per QUALSIASI punto,
// a qualsiasi zoom: lo campioniamo su una griglia e lo interpoliamo.

// 16x16 = 256 punti in UNA sola richiesta. Più fitto = campo più liscio e
// definito (prima 14x14 risultava a blocchi), senza costo di rete aggiuntivo.
export const CLOUD_GRID_SIDE = 16;

/**
 * Costruisce i punti di campionamento che coprono esattamente i bounds dati.
 * L'ordine è per righe, da nord a sud e da ovest a est.
 */
export function buildGrid(bounds, side = CLOUD_GRID_SIDE) {
  const { north, south, west, east } = bounds;
  const lats = [];
  const lons = [];
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const la = north - ((north - south) * r) / (side - 1);
      const lo = west + ((east - west) * c) / (side - 1);
      lats.push(la.toFixed(3));
      lons.push(lo.toFixed(3));
    }
  }
  return { lats, lons, side };
}

/**
 * URL Open-Meteo: una sola richiesta per tutte le coordinate.
 * `forecast_hours=3` invece di `forecast_days=2`: serve solo l'ora corrente,
 * e così il payload scende da ~350 KB a ~45 KB (8x più leggero su mobile).
 */
export function buildCloudUrl(lats, lons) {
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
    '&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&timezone=auto&forecast_hours=3'
  );
}

/**
 * Converte la risposta Open-Meteo in un campo a matrici.
 * Ritorna null se la risposta non è utilizzabile (nessun dato inventato).
 */
export function parseCloudField(json, bounds, side, nowWall) {
  const arr = Array.isArray(json) ? json : [json];
  if (!arr || arr.length === 0 || !arr[0]?.hourly) return null;

  const size = side * side;
  const total = new Float32Array(size);
  const low = new Float32Array(size);
  const high = new Float32Array(size);

  arr.forEach((w, idx) => {
    if (idx >= size) return;
    const times = w?.hourly?.time || [];
    let hi = nowWall ? times.findIndex((t) => t >= nowWall) : 0;
    if (hi < 0) hi = 0;
    total[idx] = Number(w?.hourly?.cloud_cover?.[hi] ?? 0);
    low[idx] = Number(w?.hourly?.cloud_cover_low?.[hi] ?? 0);
    high[idx] = Number(w?.hourly?.cloud_cover_high?.[hi] ?? 0);
  });

  return { total, low, high, ...bounds, side, at: Date.now() };
}

/** Interpolazione bilineare del campo nelle coordinate griglia (u,v). */
export function sampleField(arr, side, u, v) {
  const cu = Math.max(0, Math.min(side - 1, u));
  const cv = Math.max(0, Math.min(side - 1, v));
  const c0 = Math.floor(cu);
  const r0 = Math.floor(cv);
  const c1 = Math.min(side - 1, c0 + 1);
  const r1 = Math.min(side - 1, r0 + 1);
  const fx = cu - c0;
  const fy = cv - r0;
  const a = arr[r0 * side + c0];
  const b = arr[r0 * side + c1];
  const c = arr[r1 * side + c0];
  const d = arr[r1 * side + c1];
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

/**
 * Opacità del velo nuvoloso per una copertura 0-100.
 * Curva non lineare: il sereno è invisibile, il poco nuvoloso resta discreto,
 * il coperto è netto ma lascia leggibile la cartografia sotto.
 */
export function cloudAlpha(cover) {
  const t = Math.min(1, Math.max(0, cover / 100));
  // Curva quasi lineare con tetto 0.72: il coperto è netto e inequivocabile, ma
  // sotto il velo restano leggibili cartografia, pin e etichette delle città.
  return Math.pow(t, 0.95) * 0.72;
}

/**
 * Colore del velo: le nuvole basse sono compatte e più scure, quelle alte
 * sottili e più chiare. Usa i campi reali low/high, non valori inventati.
 */
export function cloudColor(lowCover, highCover) {
  const denom = Math.max(1, lowCover + highCover);
  const lowFrac = Math.max(0, Math.min(1, lowCover / denom));
  const shade = 1 - lowFrac * 0.42;
  return {
    r: Math.round(148 * shade),
    g: Math.round(163 * shade),
    b: Math.round(184 * shade),
  };
}

/** Etichetta descrittiva della copertura (stesse soglie della legenda). */
export function cloudLabel(cover) {
  if (cover < 12) return 'Sereno';
  if (cover < 35) return 'Poco nuvoloso';
  if (cover < 65) return 'Parzialmente nuvoloso';
  if (cover < 88) return 'Molto nuvoloso';
  return 'Coperto';
}

/**
 * Il riquadro `inner` è interamente dentro `outer`?
 *
 * Serve a NON riscaricare: se l'utente zooma o si sposta restando dentro
 * l'area già campionata, il campo esistente va benissimo. Senza questo
 * controllo ogni pan generava una richiesta da 196 punti e si finiva nel
 * rate limit di Open-Meteo — che era la causa vera delle nuvole "invisibili".
 */
export function isContained(inner, outer, tolerance = 0) {
  if (!inner || !outer) return false;
  return (
    inner.south >= outer.south - tolerance &&
    inner.north <= outer.north + tolerance &&
    inner.west >= outer.west - tolerance &&
    inner.east <= outer.east + tolerance
  );
}

/** Un riquadro è troppo piccolo/identico al precedente per valere una richiesta? */
export function boundsKey(bounds) {
  return [bounds.south, bounds.west, bounds.north, bounds.east]
    .map((v) => Number(v).toFixed(3))
    .join('_');
}

/**
 * Costruisce il raster RGBA del campo nuvoloso.
 *
 * È una funzione PURA: riceve `latLngAt(i, j)` che mappa un pixel in coordinate
 * geografiche (il chiamante usa la proiezione Mercator di Leaflet) e restituisce
 * i byte da mettere in un ImageData. Così il rendering è verificabile con un test
 * senza browser, invece di sperare che "si veda".
 *
 * @returns {{data: Uint8ClampedArray, cols: number, rows: number, painted: number}}
 */
export function buildCloudRaster(field, cols, rows, latLngAt) {
  const { total, low, high, north, south, east, west, side } = field;
  const data = new Uint8ClampedArray(cols * rows * 4);
  const spanLat = north - south || 1e-6;
  const spanLon = east - west || 1e-6;
  let painted = 0;

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const { lat, lng } = latLngAt(i, j);
      const v = ((north - lat) / spanLat) * (side - 1);
      const u = ((lng - west) / spanLon) * (side - 1);

      const cover = sampleField(total, side, u, v);
      if (cover <= 1) continue; // sereno: nessun pixel, nessun velo

      const alpha = cloudAlpha(cover);
      if (alpha <= 0) continue;
      const { r, g, b } = cloudColor(
        sampleField(low, side, u, v),
        sampleField(high, side, u, v)
      );

      const p = (j * cols + i) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = Math.round(alpha * 255);
      painted++;
    }
  }

  return { data, cols, rows, painted };
}
