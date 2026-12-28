// Sistema di incertezza onesto: niente percentuali di accuratezza inventate.
// Si mostra (1) quanto i modelli sono d'accordo tra loro e (2) come la fiducia
// cala con la distanza temporale. Le etichette parlano di accordo, mai di verità.

const LEVELS = {
  1: { label: 'Molto coerenti', hint: 'I modelli dicono quasi tutti la stessa cosa.' },
  2: { label: 'Abbastanza coerenti', hint: 'Piccole differenze tra i modelli.' },
  3: { label: 'In disaccordo', hint: 'I modelli prevedono scenari diversi: prendila con cautela.' },
};

/**
 * @param {number} stdDev deviazione standard termica tra modelli (°C)
 * @param {number} dayIndex 0 = oggi; più lontano = più incerto per natura
 */
export function uncertaintyFor(stdDev = 0, dayIndex = 0) {
  if (!Number.isFinite(stdDev) || !Number.isFinite(dayIndex)) return null;
  const horizonPenalty = Math.min(2, Math.floor(Math.max(0, dayIndex - 2) / 2));
  let level = 1;
  if (stdDev > 1.2 || horizonPenalty >= 1) level = 2;
  if (stdDev > 2.2 || horizonPenalty >= 2) level = 3;
  if (dayIndex >= 7) level = 3;
  return { level, ...LEVELS[level], stdDev };
}

export function horizonNote(dayIndex = 0) {
  if (dayIndex <= 2) return null;
  if (dayIndex <= 5) return 'Oltre i 3 giorni le previsioni cambiano spesso: ricontrolla domani.';
  return 'A 7+ giorni è una tendenza, non una promessa: i modelli divergono molto.';
}
