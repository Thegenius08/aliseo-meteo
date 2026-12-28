// Conteggio dinamico delle fonti: MAI un numero fisso dichiarato.
// Se un modello non risponde per una zona/ora, sparisce dal conto da solo.

import { MODEL_KEYS } from './statisticalEngine.js';
import { configuredSourceCount } from './weather/sources/weatherSources.js';

/** Totale delle fonti configurate (pool: italiano + europeo + internazionale). */
export function countConfiguredSources() {
  return configuredSourceCount();
}

/**
 * UNICA fonte di verita' per il conteggio mostrato in UI: le fonti davvero
 * usate dal consenso (audit.used / sourcesUsed). sourcesAvailable e' il pool
 * con qualche dato (puo' essere piu' grande, es. 50 vs 33 usate): mostrarlo
 * in una sezione e le usate in un'altra crea il "33 vs 50" visto dal vivo.
 */
export function resolveSourceCount(weatherData) {
  const diag = weatherData?.advanced?.diagnostics;
  for (const n of [diag?.audit?.used, diag?.sourcesUsed, diag?.sourcesAvailable]) {
    if (typeof n === 'number' && n > 0) return n;
  }

  const models = weatherData?.current?.models;
  if (!models) return 0;
  return MODEL_KEYS.filter((k) => {
    const m = models[k];
    return m && (m.temperature !== undefined && m.temperature !== null);
  }).length;
}

/** Alias storico: stesso conteggio unico di resolveSourceCount. */
export function countActiveSources(weatherData) {
  return resolveSourceCount(weatherData);
}

export function formatSourceCount(n) {
  if (!n || n <= 1) return '1 fonte';
  return `${n} fonti`;
}
