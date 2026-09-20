// Payload COMPATTO per la micro-calibrazione Jev.
// Vengono inviati solo i numeri necessari: ensemble aggregato, segnali principali,
// confidenza e bias osservativo. MAI le 50 serie grezze, MAI dati personali.
// Le coordinate sono ridotte a 2 decimali (~1 km) per privacy.

function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function some(...values) {
  return values.some((v) => Number.isFinite(v) && v !== 0);
}

export function buildCalibrationPayload({
  location,
  leadHours = 6,
  ensemble = {},
  topSignals = [],
  confidence = null,
  observationBias = {},
} = {}) {
  const payload = {
    location: {
      lat: round2(Number(location?.latitude)),
      lon: round2(Number(location?.longitude)),
    },
    leadHours: Math.round(leadHours),
    ensemble: {
      temperature: {
        p10: round2(ensemble?.temperature?.p10),
        p50: round2(ensemble?.temperature?.p50),
        p90: round2(ensemble?.temperature?.p90),
        spread: round2(ensemble?.temperature?.spread),
      },
      precipitationProbability: round2(ensemble?.precipitationProbability),
      precipitation: round2(ensemble?.precipitation),
      wind: round2(ensemble?.wind),
      windGusts: round2(ensemble?.windGusts),
    },
    topSignals: (topSignals || []).slice(0, 5).map((s) => ({ type: s.type, signal: s.signal })),
    confidence: round2(confidence),
  };

  const bias = {
    temperature: round2(observationBias?.temperature),
    precipitation: round2(observationBias?.precipitation),
    wind: round2(observationBias?.wind),
  };
  if (some(bias.temperature, bias.precipitation, bias.wind)) payload.observationBias = bias;

  return payload;
}
