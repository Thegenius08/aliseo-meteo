// Pesatura TEMPORALE: l'orizzonte di previsione cambia il valore delle fonti.
// 0-3h -> radar/osservazioni/nowcast; 1-3g -> NWP regionali; 4-7g -> global/ensemble;
// oltre 7g -> la confidenza cala automaticamente.

export function horizonBucket(hours) {
  if (hours <= 3) return 'now';
  if (hours <= 24) return 'short';
  if (hours <= 72) return 'medium';
  if (hours <= 168) return 'long';
  return 'extended';
}

export function sourceCategory(source) {
  const type = source?.providerType;
  if (type === 'radar') return 'radar';
  if (type === 'nowcast') return 'nowcast';
  if (type === 'observation' || type === 'air_quality' || type === 'downscaling') return 'observation';
  if (type === 'derived') return 'derived';
  if (type === 'historical' || type === 'validation') return 'archive';
  const resolution = source?.resolution;
  if (Number.isFinite(resolution) && resolution <= 5) return 'regional';
  return 'global';
}

const TEMPORAL = {
  now: { radar: 2.0, nowcast: 1.8, observation: 1.6, regional: 0.6, global: 0.4, derived: 0.5, archive: 0.1 },
  short: { radar: 1.6, nowcast: 1.5, observation: 1.3, regional: 1.35, global: 0.9, derived: 1.0, archive: 0.2 },
  medium: { radar: 0.5, nowcast: 0.4, observation: 0.7, regional: 1.15, global: 1.15, derived: 1.0, archive: 0.4 },
  long: { radar: 0.05, nowcast: 0.05, observation: 0.25, regional: 0.6, global: 1.4, derived: 0.6, archive: 0.6 },
  extended: { radar: 0.02, nowcast: 0.02, observation: 0.15, regional: 0.35, global: 1.2, derived: 0.4, archive: 0.8 },
};

export function temporalWeight(source, horizonHours) {
  const bucket = horizonBucket(horizonHours);
  const category = sourceCategory(source);
  return TEMPORAL[bucket]?.[category] ?? 1;
}

/** Penalita' di confidenza con l'orizzonte (mai azzera: riduce gradualmente). */
export function horizonConfidenceFactor(hours) {
  if (hours <= 24) return 1;
  if (hours <= 72) return 0.92;
  if (hours <= 168) return 0.8;
  if (hours <= 240) return 0.62;
  return 0.45;
}
