// Conteggio dinamico delle fonti: MAI un numero fisso dichiarato.
// Se un modello non risponde per una zona/ora, sparisce dal conto da solo.

import { MODEL_KEYS } from './statisticalEngine.js';
import { configuredSourceCount } from './weather/sources/weatherSources.js';

/** Totale delle fonti configurate (pool: italiano + europeo + internazionale). */
export function countConfiguredSources() {
  return configuredSourceCount();
}

/** Quanti modelli hanno davvero dati nell'ora corrente del consenso. */
export function countActiveSources(weatherData) {
  // Se il motore avanzato ha calcolato l'ensemble, usa il suo conteggio reale.
  const advancedCount = weatherData?.advanced?.diagnostics?.sourcesAvailable;
  if (typeof advancedCount === 'number' && advancedCount > 0) return advancedCount;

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
