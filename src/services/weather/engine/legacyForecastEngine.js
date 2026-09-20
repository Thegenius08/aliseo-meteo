// LegacyForecastEngine: wrapper sul motore statistico esistente.
// NON riscrive nulla: espone la funzione storica con una firma uniforme, cosi'
// l'orchestratore puo' scegliere tra motore avanzato e legacy senza regressioni.

import { processMultiModelPayload } from '../../statisticalEngine.js';

/**
 * @param {object} raw payload Open-Meteo multi-modello (core+esteso uniti)
 * @param {{location?:{latitude:number,longitude:number}}} [options]
 */
export function runLegacyEngine(raw, options = {}) {
  const result = processMultiModelPayload(raw, options);
  return {
    engine: 'legacy',
    consensus: result,
  };
}

export const legacyEngineAvailable = typeof processMultiModelPayload === 'function';
