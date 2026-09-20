// Fallback ufficiale: il motore storico (LegacyForecastEngine) deve restare
// sempre disponibile. Questo helper centralizza la costruzione del fallback,
// cosi' l'orchestratore non duplica la logica e non puo' "dimenticarla".

import { runLegacyEngine } from '../engine/legacyForecastEngine.js';

/**
 * Costruisce un risultato di fallback deterministico dal payload grezzo core.
 * Non lancia mai: se anche il legacy fallisse, ritorna un consenso vuoto.
 *
 * @param {object} coreRaw payload Open-Meteo core (puo' essere null)
 * @param {string} reason motivo tecnico del fallback
 */
export function legacyFallback(coreRaw, reason = 'fallback', options = {}) {
  try {
    const consensus = runLegacyEngine(coreRaw, options).consensus;
    return { engine: 'legacy', consensus, reason };
  } catch {
    return { engine: 'legacy', consensus: null, reason: 'legacy_error' };
  }
}
