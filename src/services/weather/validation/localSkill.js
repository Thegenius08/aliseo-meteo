// Local Model Skill: skill indicizzato per fonte + variabile + regione + regime
// + orizzonte. Molto piu' informativo di un singolo "ECMWF = 0.91".
//
// Online learning CONTROLLATO: EWMA, minimum sample count, shrinkage verso il
// prior. Un singolo errore non ribalta il peso; servono campioni prima di fidarsi.

export function createLocalSkillStore({ alpha = 0.2, minSamples = 10, priorWeight = 5 } = {}) {
  const records = new Map();

  const makeKey = (sourceId, variable, region, regime, bucket) =>
    `${sourceId}|${variable}|${region}|${regime}|${bucket}`;

  function record({ sourceId, variable, region = 'global', regime = 'UNKNOWN', horizonBucket = 'short', forecast, observed }) {
    if (!sourceId || !variable) return false;
    if (!Number.isFinite(forecast) || !Number.isFinite(observed)) return false;
    const error = Math.abs(forecast - observed);
    const key = makeKey(sourceId, variable, region, regime, horizonBucket);
    const entry = records.get(key) || { n: 0, ewma: null, mae: 0 };
    entry.n += 1;
    // MAE a finestra limitata (rolling) + EWMA stabile.
    entry.mae += (error - entry.mae) / Math.min(entry.n, 30);
    entry.ewma = entry.ewma === null ? error : entry.ewma * (1 - alpha) + error * alpha;
    records.set(key, entry);
    return true;
  }

  /** Skill 0..1 con shrinkage verso il prior finche' non ci sono abbastanza campioni. */
  function score(sourceId, variable, region = 'global', regime = 'UNKNOWN', horizonBucket = 'short', options = {}) {
    const prior = options.prior ?? 0.7;
    const scale = options.scale ?? 5;
    const entry = records.get(makeKey(sourceId, variable, region, regime, horizonBucket));
    if (!entry || entry.n < minSamples) return prior;
    const rawSkill = Math.max(0, Math.min(1, Math.exp(-entry.ewma / scale)));
    const shrink = entry.n / (entry.n + priorWeight);
    return prior * (1 - shrink) + rawSkill * shrink;
  }

  function snapshot() {
    const out = {};
    for (const [key, entry] of records) {
      out[key] = { samples: entry.n, mae: Math.round(entry.mae * 1000) / 1000, ewma: Math.round(entry.ewma * 1000) / 1000 };
    }
    return out;
  }

  return { record, score, snapshot };
}

/** Adatta lo store locale alla firma usata dal motore: (sourceId, variable, reliability). */
export function makeRegimeSkillFn(store, { region = 'global', regime = 'UNKNOWN', horizonBucket = 'short', variableScales = {} } = {}) {
  return (sourceId, variable, reliability = 0.7) => store.score(sourceId, variable, region, regime, horizonBucket, {
    prior: reliability,
    scale: variableScales[variable] ?? 5,
  });
}
