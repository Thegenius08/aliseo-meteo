// Segnale RADAR/NOWCAST reale.
//
// Non esiste un feed radar numerico separato nello stack attuale: il segnale
// radar-assimilato piu' affidabile e' la serie 15-minuti di Open-Meteo
// (ICON-D2/AROME per l'Europa, HRRR per il Nord America, interpolata altrove).
// Qui si estrae un segnale onesto (onset, intensita', persistenza) senza inventare
// dati: se il canale non c'e', il segnale e' "unavailable".

import { VARIABLES } from '../sources/weatherSources.js';

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/**
 * @param {object} nowcastSource fonte normalizzata `nowcast_minutely15`
 * @param {{horizonMinutes?:number}} [options]
 */
export function deriveRadarSignal(nowcastSource, options = {}) {
  if (!nowcastSource?.hasAny) {
    return { available: false, signal: 'unavailable', onsetMinutes: null, maxIntensityMm: null, wetFraction: 0, intensity: 'none' };
  }
  const precip = nowcastSource.values?.[VARIABLES.PRECIPITATION];
  if (!Array.isArray(precip)) {
    return { available: false, signal: 'no_precipitation_channel', onsetMinutes: null, maxIntensityMm: null, wetFraction: 0, intensity: 'none' };
  }

  const horizonMinutes = options.horizonMinutes ?? 180;
  const limit = Math.min(precip.length, Math.max(1, Math.round(horizonMinutes / 15)));
  let onsetSlot = -1;
  let maxIntensity = 0;
  let wetSlots = 0;

  for (let i = 0; i < limit; i++) {
    const v = precip[i];
    if (!Number.isFinite(v)) continue;
    if (v > 0.05) {
      if (onsetSlot < 0) onsetSlot = i;
      wetSlots += 1;
    }
    if (v > maxIntensity) maxIntensity = v;
  }

  if (maxIntensity <= 0.05) {
    return { available: true, signal: 'no_rain', onsetMinutes: null, maxIntensityMm: 0, wetFraction: 0, intensity: 'none' };
  }

  const intensity = maxIntensity >= 1 ? 'heavy' : maxIntensity >= 0.3 ? 'moderate' : 'light';
  return {
    available: true,
    signal: onsetSlot === 0 ? 'rain_now' : `rain_in_${onsetSlot * 15}min`,
    onsetMinutes: onsetSlot * 15,
    maxIntensityMm: round2(maxIntensity),
    wetFraction: Math.round((wetSlots / limit) * 100) / 100,
    intensity,
  };
}

/** Traduce il segnale radar in un `topSignal` compatto per Jev (se presente). */
export function radarTopSignal(radar) {
  if (!radar?.available || radar.signal === 'no_rain') return null;
  return { type: 'radar', signal: radar.signal };
}
