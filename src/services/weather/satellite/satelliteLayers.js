// Layer satellitare OSSERVATIVO (nuvole reali) vs forecast dei modelli.
//
// Fonte: EUMETSAT EUMETView, MTG FCI `mtg_fd:ir105_hrfi` (infrarosso 10.5µm
// ad alta risoluzione). Perche' questa:
// - GOES (GIBS) sull'Europa e' oltre il limbo: verificato con tile reali
//   (risposte vuote/trasparenti). Meteosat 0°/MTG copre Europa/Africa.
// - MTG FCI ~1-2 km e scansione ogni 10 min: piu' definita di MSG (~3 km).
// - IR termico: nubi visibili di giorno E di notte (bianco = freddo/alto).
// - Accesso anonimo WMS (verificato: niente API key), EPSG:3857 supportato
//   (non pubblicizzato nei Capabilities ma funzionante, verificato via GetMap).
// - Risoluzione REALE via WMS a 512px per tile 256 (supersampling lato server,
//   non blur client): dettaglio genuino, mai precisione inventata (legenda).
// - Licenza/credito: dati EUMETSAT, attribuzione obbligatoria in mappa.
// - Template MapLibre con {bbox-epsg-3857} (sostituzione nativa di MapLibre).
//
// Il layer forecast (cloud_cover Open-Meteo) resta separato ed etichettato
// "previsto". Se EUMETSAT non risponde: "Satellite non disponibile", mai dati
// vecchi spacciati per attuali.

export const SAT_SOURCE_ID = 'eumetview-mtg-fci';
export const SAT_SOURCE_LABEL = 'EUMETSAT MTG';
// Ibrido giorno/notte (stessi istanti, stesso disco Europa/Africa):
// - giorno: HRV visibile 0.5 km, massimo dettaglio per la forma delle nubi
//   (grayscale: scuro = superficie, bianco = nubi; verificato via tile);
// - notte: IR 10.5µm ~2 km (il visibile e' nero), bianco = nubi alte/fredde.
// Perche' non TrueColor RGB: a parita' di zoom il server WMS ricampiona
// nearest-neighbor, quindi vince la risoluzione nativa (0.5 km batte 1 km).
export const SAT_DAY_LAYER = 'mtg_fd:vis06_hrfi';
export const SAT_NIGHT_LAYER = 'mtg_fd:ir105_hrfi';
export const SAT_STEP_MIN = 10;
export const SAT_FRAME_COUNT = 6;
export const SAT_MARGIN_MIN = 30;
export const SAT_MAXZOOM = 12;
// Pixel richiesti al WMS per tile 256: 512 = dettaglio reale 2x (server-side),
// non un blur applicato dopo. Piu' alto = piu' banda: 512 e' il compromesso.
export const SAT_WMS_SIZE = 512;

// Riquadro di validazione (Nord Italia): piccolo GetMap per verificare
// che un istante esista davvero, senza scaricare il mondo.
const PROBE_BBOX = '800000,5400000,1300000,6200000';

function wmsBase(layer) {
  return (
    'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0' +
    `&request=GetMap&layers=${layer}&styles=&format=image/png&transparent=true`
  );
}

/** Template tile MapLibre con {Time} da sostituire con ISO UTC esatto. */
export function eumetTileTemplate(layer = SAT_DAY_LAYER) {
  return (
    `${wmsBase(layer)}&bbox={bbox-epsg-3857}&width=${SAT_WMS_SIZE}&height=${SAT_WMS_SIZE}` +
    '&srs=EPSG:3857&time={Time}'
  );
}

/** Template MapLibre (bbox di MapLibre) per un istante verificato. */
export function eumetTilesForTime(timeISO, layer = SAT_DAY_LAYER) {
  return [eumetTileTemplate(layer).replace('{Time}', timeISO)];
}

/** URL di validazione per un istante (riquadro piccolo sul Nord Italia). */
export function eumetProbeUrlForTime(timeISO, layer = SAT_DAY_LAYER) {
  return (
    `${wmsBase(layer)}&bbox=${PROBE_BBOX}&width=128&height=128` +
    `&srs=EPSG:3857&time=${encodeURIComponent(timeISO)}`
  );
}

/**
 * Prodotto in base alla luce locale: visibile di giorno, infrarosso di notte.
 * @param {boolean} isDay true = sole sopra l'orizzonte della localita'
 */
export function satLayerForDaylight(isDay) {
  return isDay ? SAT_DAY_LAYER : SAT_NIGHT_LAYER;
}

/** 'day' | 'night' per legenda e contrasto (mai inventato: deriva da isDay). */
export function satModeForDaylight(isDay) {
  return isDay ? 'day' : 'night';
}

/** Istanti candidati piu' recenti: floor(now,15m) - margine, a ritroso. */
export function candidateFrameTimes(nowMs = Date.now(), count = SAT_FRAME_COUNT) {
  const step = SAT_STEP_MIN * 60 * 1000;
  const latest = Math.floor((nowMs - SAT_MARGIN_MIN * 60 * 1000) / step) * step;
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(new Date(latest - i * step).toISOString().replace(/\.\d+Z$/, 'Z'));
  }
  return out;
}

/** "13:45" locali per un ISO UTC (stesso approccio wall-clock del resto UI). */
export function formatSatTime(timeISO, timezone = 'auto') {
  try {
    const tz = timezone && timezone !== 'auto' ? timezone : undefined;
    return new Intl.DateTimeFormat('it-IT', {
      hour: '2-digit', minute: '2-digit',
      ...(tz ? { timeZone: tz } : {}),
    }).format(new Date(timeISO));
  } catch {
    return String(timeISO).slice(11, 16);
  }
}

/** Minuti trascorsi dall'osservazione (null se non calcolabile). */
export function observationAgeMin(timeISO, nowMs = Date.now()) {
  const t = new Date(timeISO).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((nowMs - t) / 60000));
}

/** Riga timestamp onesta: orario reale + eta' del dato, mai "live" finto. */
export function satelliteTimestampLine(newestISO, nowMs = Date.now(), timezone = 'auto') {
  if (!newestISO) return null;
  const age = observationAgeMin(newestISO, nowMs);
  const hhmm = formatSatTime(newestISO, timezone);
  if (age === null) return `Satellite ${hhmm}`;
  return `Satellite ${hhmm} · aggiornato ${age} min fa`;
}
