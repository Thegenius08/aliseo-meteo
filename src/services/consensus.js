// Lettura leggibile del consenso — NON ricalcola la matematica (che resta in
// statisticalEngine.js): prende i dati già prodotti dal motore e li traduce in
// frasi comprensibili. Se un dato manca, ritorna null invece di inventarlo.

/** Quanti modelli hanno prodotto un valore utile per questa grandezza. */
function modelEntries(current) {
  return Object.entries(current?.models || {}).filter(
    ([, m]) => m && m.temperature !== undefined && m.temperature !== null
  );
}

/**
 * Accordo dei modelli sulla grandezza più rilevante adesso:
 * - se è probabile pioggia, conta chi concorda sul "bagnato/asciutto";
 * - altrimenti conta chi sta entro ±1.5°C dal consenso termico.
 * Ritorna null se non ci sono almeno 3 modelli con dati (non si inventa nulla).
 */
export function computeAgreement(current) {
  const entries = modelEntries(current);
  const total = entries.length;
  if (total < 3) return null;

  const rainLikely =
    (current?.precipitationProbability || 0) >= 40 ||
    (current?.precipitation || 0) > 0.2;

  if (rainLikely) {
    const wet = entries.filter(
      ([, m]) => (m.precipitationProbability || 0) >= 40 || (m.precipitation || 0) >= 0.2
    ).length;
    return {
      kind: 'rain',
      agree: wet,
      total,
      label: `${wet} modelli su ${total} concordano sulla pioggia`,
    };
  }

  const consensusTemp = current?.temperature;
  if (consensusTemp === undefined || consensusTemp === null) return null;
  const close = entries.filter(
    ([, m]) => Math.abs(m.temperature - consensusTemp) <= 1.5
  ).length;
  return {
    kind: 'temp',
    agree: close,
    total,
    label: `${close} modelli su ${total} concordano sulla temperatura`,
  };
}

/** Dispersione termica tradotta in parole (usa lo stdDev già calcolato). */
export function describeDispersion(stdDev) {
  if (stdDev === undefined || stdDev === null) return null;
  if (stdDev < 0.5) return { level: 'molto bassa', hint: 'i modelli dicono quasi la stessa cosa' };
  if (stdDev < 1.2) return { level: 'contenuta', hint: 'differenze minime tra i modelli' };
  if (stdDev < 2.2) return { level: 'media', hint: 'i modelli divergono su dettagli e orari' };
  return { level: 'elevata', hint: 'scenari diversi: fidati del trend, non dei numeri' };
}

/** Modelli che si discostano dalla mediana (dati già prodotti dal motore). */
export function disagreementList(current) {
  const outliers = current?.outliers || [];
  return outliers.map((o) => ({
    name: o.modelName,
    diff: o.diff,
    direction: o.direction,
  }));
}
