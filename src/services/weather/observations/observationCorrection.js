// Correzione con OSSERVAZIONI reali.
//
// Confronta il consenso con i dati osservati/analisi disponibili allo stesso
// istante e stima un bias locale per variabile. Non inventa osservazioni: se non
// ci sono dati osservati utilizzabili, non applica alcuna correzione.

import { VARIABLES } from '../sources/weatherSources.js';
import { createBiasModel } from '../calibration/statisticalCalibration.js';

// Variabili per cui l'osservazione corrente e' affidabile e confrontabile.
const OBSERVABLE = [
  VARIABLES.TEMPERATURE,
  VARIABLES.APPARENT_TEMPERATURE,
  VARIABLES.HUMIDITY,
  VARIABLES.PRECIPITATION,
  VARIABLES.PRESSURE,
  VARIABLES.WIND_SPEED,
  VARIABLES.WIND_GUSTS,
  VARIABLES.CLOUD_COVER,
];

/**
 * Stima il bias osservativo per variabile confrontando l'osservazione corrente
 * con il consenso di ensemble allo stesso istante.
 *
 * @param {object} observations valori osservati/analisi per variabile
 * @param {object} ensembleAt0   sommari d'ensemble all'indice 0 per variabile
 * @param {object} [options]
 * @returns {{biasModel:object, applied:object}}
 */
export function estimateObservationBias(observations, ensembleAt0, options = {}) {
  const biasModel = options.biasModel || createBiasModel(options.biasOptions);
  const applied = {};

  for (const variable of OBSERVABLE) {
    const observed = observations?.[variable];
    const predicted = ensembleAt0?.[variable]?.mean ?? ensembleAt0?.[variable]?.median;
    if (!Number.isFinite(observed) || !Number.isFinite(predicted)) continue;
    if (biasModel.update(variable, observed, predicted)) {
      applied[variable] = { observed, predicted, bias: biasModel.bias(variable) };
    }
  }

  return { biasModel, applied };
}

/** Applica il bias osservativo a una serie. */
export function correctSeries(series, biasModel, variable) {
  if (!biasModel) return series;
  return biasModel.apply(series, variable);
}
