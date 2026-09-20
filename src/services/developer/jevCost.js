// Stima del costo delle chiamate Jev (TypeSafe AI).
// Prezzo ufficiale Jev 1.13: solo i token di INPUT sono fatturati,
// $0.042 per milione di token (Mtok). Vedi https://docs.typesafe.ai/models.
// Non si inventano dati: se i token non sono disponibili si ritorna null ("N/D").

export const JEV_DEFAULT_PRICE_PER_MTOK = 0.042;

function isNonNegativeNumber(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

/**
 * Costo stimato in USD dai token di input.
 * @returns {number|null} null se i dati non sono disponibili.
 */
export function estimateJevCostUsd(inputTokens, pricePerMTok = JEV_DEFAULT_PRICE_PER_MTOK) {
  if (!isNonNegativeNumber(inputTokens) || !isNonNegativeNumber(pricePerMTok)) return null;
  return (inputTokens / 1_000_000) * pricePerMTok;
}

/** Formattazione leggibile; "N/D" quando il dato non esiste. */
export function formatUsd(value) {
  if (!isNonNegativeNumber(value)) return 'N/D';
  if (value === 0) return '$0.000000';
  if (value < 0.01) return `$${value.toFixed(6)}`;
  return `$${value.toFixed(4)}`;
}
