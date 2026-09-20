// REAL SOURCE AUDIT.
//
// Dimostra, a runtime, cosa e' successo davvero a ogni fonte:
// configured -> requested -> successful -> used, con peso, skill, contributo e
// motivo di esclusione. Nessun conteggio gonfiato: se una fonte e' configurata
// ma non interrogata, lo dice esplicitamente.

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

/**
 * @param {object} input
 * @param {Array<{id:string, latencyMs?:number, origin?:string}>} input.requested
 * @param {object} input.sources fonti QC (id -> fonte)
 * @param {object} input.weightsByVariable { variable: { id: weight } }
 * @param {object} input.contributions { id: contribution }
 * @param {object} input.reasonById { id: reason }
 * @param {number} [input.configured]
 */
export function buildSourceAudit(input = {}) {
  const requested = input.requested || [];
  const sources = input.sources || {};
  const weightsByVariable = input.weightsByVariable || {};
  const contributions = input.contributions || {};
  const reasonById = input.reasonById || {};
  const configured = input.configured ?? WEATHER_SOURCES.length;

  const requestedById = new Map(requested.map((r) => [r.id, r]));
  const tempWeights = weightsByVariable.temperature || {};

  const rows = [];
  let successful = 0;
  let used = 0;

  for (const source of WEATHER_SOURCES) {
    const req = requestedById.get(source.id) || null;
    const qc = sources[source.id] || null;
    const hasData = Boolean(qc?.hasAny);
    if (req && hasData) successful += 1;
    const weightAfter = tempWeights[source.id] ?? 0;
    const isUsed = weightAfter > 0;
    if (isUsed) used += 1;

    let exclusionReason = null;
    if (!isUsed) {
      if (!req) exclusionReason = source.providerType === 'derived' ? 'derived_not_directly_fetched' : 'not_requested';
      else if (!hasData) exclusionReason = 'no_valid_data';
      else exclusionReason = 'zero_weight (coverage/skill)';
    }

    rows.push({
      sourceId: source.id,
      sourceName: source.name,
      sourceType: source.providerType,
      model: source.openMeteoModel || source.modelType,
      region: source.region,
      resolution: source.resolution,
      coverage: source.coverage?.type === 'global' ? 'global' : (source.coverage?.name || 'unknown'),
      requested: Boolean(req),
      latencyMs: req?.latencyMs ?? null,
      responseReceived: hasData,
      responseValid: hasData,
      variablesReceived: hasData ? variablesWithData(qc.values) : [],
      weightBefore: source.defaultWeight,
      weightAfter: round4(weightAfter),
      skill: qc?.quality ?? null,
      contribution: round4(contributions[source.id] ?? 0),
      reasonForWeight: reasonById[source.id] || null,
      exclusionReason,
    });
  }

  // Ordina: usate prima, poi per peso/contributo decrescente.
  rows.sort((a, b) => (b.weightAfter - a.weightAfter) || Number(b.sourceId > a.sourceId));

  return {
    configured,
    requested: requested.length,
    successful,
    used,
    excluded: configured - used,
    rows,
  };
}
