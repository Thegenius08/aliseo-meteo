// Conteggio dinamico delle fonti: MAI un numero fisso dichiarato.
// Se un modello non risponde per una zona/ora, sparisce dal conto da solo.

import { MODEL_KEYS } from './statisticalEngine.js';

/** Quanti modelli hanno davvero dati nell'ora corrente del consenso. */
export function countActiveSources(weatherData) {
  const models = weatherData?.current?.models;
  if (!models) return 0;
  return MODEL_KEYS.filter((k) => {
    const m = models[k];
    return m && (m.temperature !== undefined && m.temperature !== null);
  }).length;
}

export function formatSourceCount(n) {
  if (!n || n <= 1) return '1 fonte';
  return `${n} fonti`;
}
