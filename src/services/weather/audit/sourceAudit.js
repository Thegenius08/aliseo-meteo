// REAL SOURCE AUDIT — ciclo di vita UNIVOCO di ogni fonte.
//
// Stati: REGISTERED -> ELIGIBLE -> REQUESTED -> SUCCESSFUL -> VALID -> USED
//        (con FAILED ed EXCLUDED)
//
// Invariante verificato ad ogni esecuzione:
//   used <= valid <= successful <= requested <= eligible <= configured
// Se violato, il report viene marcato `invariantViolated` e loggato: mai numeri
// incoerenti come "successful 18 / used 20".

import { WEATHER_SOURCES } from '../sources/weatherSources.js';

function variablesWithData(values) {
  if (!values) return [];
  return Object.entries(values)
    .filter(([, series]) => Array.isArray(series) && series.some((v) => Number.isFinite(v)))
    .map(([variable]) => variable);
}

function round4(n) {
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

const CATEGORY_OF = (providerType) => {
  if (providerType === 'nwp') return 'nwp';
  if (providerType === 'observation') return 'observations';
  if (providerType === 'radar') return 'radar';
  if (providerType === 'nowcast') return 'nowcast';
  if (providerType === 'air_quality') return 'air_quality';
  if (providerType === 'satellite') return 'satellite';
  if (providerType === 'reanalysis') return 'reanalysis';
  if (providerType === 'ensemble') return 'ensemble';
  if (providerType === 'downscaling') return 'topography';
  if (providerType === 'derived') return 'derived';
  return 'other';
};

/**
 * @param {object} input
 * @param {Set<string>|null} input.eligibleIds fonti applicabili alla posizione
 * @param {Array<{id:string,latencyMs?:number}>} input.requested fonti realmente richieste (fetch)
 * @param {string[]} input.derivedIds fonti sintetizzate localmente (es. italiane derivate)
 * @param {object} input.sources fonti QC (id -> fonte)
 * @param {object} input.weightsByVariable { temperature: { id: weight } }
 * @param {object} input.contributions
 * @param {object} input.reasonById
 * @param {number} [input.configured]
 */
export function buildSourceAudit(input = {}) {
  const sources = input.sources || {};
  const weightsByVariable = input.weightsByVariable || {};
  const contributions = input.contributions || {};
  const reasonById = input.reasonById || {};
  const configured = input.configured ?? WEATHER_SOURCES.length;
  const eligibleSet = input.eligibleIds instanceof Set
    ? input.eligibleIds
    : new Set(WEATHER_SOURCES.map((s) => s.id));
  const requestedMap = new Map((input.requested || []).map((r) => [r.id, r]));
  const derivedIds = input.derivedIds || [];
  const derivedSet = new Set(derivedIds);
  const tempWeights = weightsByVariable.temperature || {};

  const rows = [];
  let eligible = 0;
  let requested = 0;
  let successful = 0;
  let valid = 0;
  let used = 0;
  let failed = 0;
  const byCategory = {};

  for (const source of WEATHER_SOURCES) {
    const id = source.id;
    const isEligible = eligibleSet.has(id);
    if (isEligible) eligible += 1;

    const req = requestedMap.get(id) || (derivedSet.has(id) ? { id, derived: true } : null);
    const isRequested = Boolean(req) && isEligible;
    if (isRequested) requested += 1;

    const qc = sources[id] || null;
    const hasData = Boolean(qc?.hasAny);
    const isSuccessful = isRequested && hasData;
    if (isSuccessful) successful += 1;

    const quality = qc?.quality ?? 0;
    const isValid = isSuccessful && quality > 0;
    if (isValid) valid += 1;

    const weightAfter = tempWeights[id] ?? 0;
    const isUsed = isValid && weightAfter > 0;
    if (isUsed) used += 1;

    const isFailed = isRequested && !hasData;
    if (isFailed) failed += 1;

    let exclusionReason = null;
    if (!isUsed) {
      if (!isEligible) exclusionReason = 'not_eligible (coverage)';
      else if (!isRequested) exclusionReason = 'not_requested';
      else if (!hasData) exclusionReason = 'failed_no_data';
      else if (!isValid) exclusionReason = 'invalid_data';
      else exclusionReason = 'zero_weight (coverage/skill/correlation)';
    }

    const category = CATEGORY_OF(source.providerType);
    const bucket = byCategory[category] || (byCategory[category] = { configured: 0, eligible: 0, requested: 0, used: 0 });
    bucket.configured += 1;
    if (isEligible) bucket.eligible += 1;
    if (isRequested) bucket.requested += 1;
    if (isUsed) bucket.used += 1;

    rows.push({
      sourceId: id,
      sourceName: source.name,
      sourceType: source.providerType,
      category,
      model: source.openMeteoModel || source.modelType,
      region: source.region,
      resolution: source.resolution,
      coverage: source.coverage?.type === 'global' ? 'global' : (source.coverage?.name || 'unknown'),
      eligible: isEligible,
      requested: isRequested,
      successful: isSuccessful,
      valid: isValid,
      used: isUsed,
      failed: isFailed,
      derived: derivedSet.has(id),
      latencyMs: req?.latencyMs ?? null,
      responseReceived: hasData,
      variablesReceived: hasData ? variablesWithData(qc.values) : [],
      weightBefore: source.defaultWeight,
      weightAfter: round4(weightAfter),
      skill: quality || null,
      contribution: round4(contributions[id] ?? 0),
      reasonForWeight: reasonById[id] || null,
      exclusionReason,
    });
  }

  rows.sort((a, b) => (b.weightAfter - a.weightAfter) || (Number(b.used) - Number(a.used)));

  const excluded = eligible - used;
  const invariants = {
    requestedEqualsSuccessfulPlusFailed: requested === successful + failed,
    validLteSuccessful: valid <= successful,
    usedLteValid: used <= valid,
    successfulLteRequested: successful <= requested,
    requestedLteEligible: requested <= eligible,
    eligibleLteConfigured: eligible <= configured,
    excludedEqualsEligibleMinusUsed: excluded === eligible - used,
  };
  const invariantViolated = Object.values(invariants).some((ok) => !ok);
  if (invariantViolated) {
    console.warn('[sourceAudit] INVARIANTE VIOLATO', { configured, eligible, requested, successful, valid, used, failed, excluded, invariants });
  }

  return {
    configured,
    eligible,
    requested,
    successful,
    valid,
    used,
    failed,
    excluded,
    derivedCount: derivedIds.length,
    invariantViolated,
    invariants,
    byCategory,
    rows,
  };
}
