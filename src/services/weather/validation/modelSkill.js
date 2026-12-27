// Model Skill Scoring.
//
// Per ogni fonte accumula errori reali (forecast vs osservazione) su finestre
// temporali 24h/72h/7g/30g/90g/365g e costruisce uno skill score 0..1.
// Finche' non ci sono campioni reali, lo score coincide col prior di affidabilita'
// della fonte: NON vengono inventate metriche.
//
// NOTA RUNTIME: la verifica (forecastVerification) non e' ancora collegata
// alla pipeline live: finche' nessun chiamante registra campioni reali, lo
// score resta il prior. Non dichiarare skill "misurata" in UI/docs.
//
// Regola anti-overfitting: i pesi "di training" e la "validazione" restano
// separati. Il chiamante registra qui SOLO dati di validazione (out-of-sample).

const VARIABLE_SCALE = {
  temperature: 3,
  apparentTemperature: 3,
  relativeHumidity: 12,
  dewPoint: 3,
  precipitation: 4,
  precipitationProbability: 0.25,
  rain: 3,
  showers: 3,
  snowfall: 2,
  weatherCode: 3,
  pressureMsl: 4,
  cloudCover: 25,
  visibility: 4000,
  windSpeed: 8,
  windDirection: 40,
  windGusts: 10,
  uvIndex: 2,
  cape: 800,
  freezingLevel: 600,
};

export function windowForLead(leadHours) {
  if (leadHours <= 24) return 1;
  if (leadHours <= 72) return 3;
  if (leadHours <= 168) return 7;
  if (leadHours <= 720) return 30;
  if (leadHours <= 2160) return 90;
  return 365;
}

export function createModelSkillStore({
  coefficients = { short: 0.4, medium: 0.3, long: 0.2, regional: 0.1 },
  minSamples = 5,
} = {}) {
  const records = new Map();

  function ensure(id) {
    if (!records.has(id)) {
      records.set(id, {
        windows: { 1: { n: 0, ae: 0, se: 0 }, 3: { n: 0, ae: 0, se: 0 }, 7: { n: 0, ae: 0, se: 0 }, 30: { n: 0, ae: 0, se: 0 }, 90: { n: 0, ae: 0, se: 0 }, 365: { n: 0, ae: 0, se: 0 } },
        regional: { n: 0, ae: 0, se: 0 },
        byVariable: {},
      });
    }
    return records.get(id);
  }

  /** Registra un errore out-of-sample (validazione reale). */
  function record({ sourceId, variable, leadHours = 0, forecast, observed }) {
    if (!sourceId || !Number.isFinite(forecast) || !Number.isFinite(observed)) return false;
    const err = forecast - observed;
    const ae = Math.abs(err);
    const se = err * err;
    const rec = ensure(sourceId);
    const w = windowForLead(leadHours);
    rec.windows[w].n += 1;
    rec.windows[w].ae += ae;
    rec.windows[w].se += se;
    rec.regional.n += 1;
    rec.regional.ae += ae;
    rec.regional.se += se;
    const v = rec.byVariable[variable] || (rec.byVariable[variable] = { n: 0, ae: 0, se: 0 });
    v.n += 1;
    v.ae += ae;
    v.se += se;
    return true;
  }

  // MAE = media degli errori assoluti; RMSE = radice della media dei quadrati.
  // Sono metriche diverse: non etichettare mai l'una con il nome dell'altra.
  function maeFrom(agg) {
    return agg && agg.n > 0 ? agg.ae / agg.n : null;
  }
  function rmseFrom(agg) {
    return agg && agg.n > 0 ? Math.sqrt(agg.se / agg.n) : null;
  }

  function skillFromMae(mae, variable) {
    const scale = VARIABLE_SCALE[variable] ?? 5;
    return Math.max(0, Math.min(1, Math.exp(-mae / scale)));
  }

  /**
   * Skill score 0..1 per fonte/variabile.
   * @param {string} sourceId
   * @param {string} variable
   * @param {number} fallbackReliability prior quando non ci sono dati reali
   */
  function score(sourceId, variable, fallbackReliability = 0.7) {
    const rec = records.get(sourceId);
    if (!rec) return fallbackReliability;
    const parts = [];
    const shortMae = maeFrom(rec.windows[1]);
    const mediumMae = maeFrom(rec.windows[7]);
    const longMae = maeFrom(rec.windows[30]);
    const regionalMae = maeFrom(rec.regional);
    if (shortMae !== null) parts.push([skillFromMae(shortMae, variable), coefficients.short]);
    if (mediumMae !== null) parts.push([skillFromMae(mediumMae, variable), coefficients.medium]);
    if (longMae !== null) parts.push([skillFromMae(longMae, variable), coefficients.long]);
    if (regionalMae !== null) parts.push([skillFromMae(regionalMae, variable), coefficients.regional]);
    if (parts.length === 0) return fallbackReliability;
    const totalWeight = parts.reduce((s, [, w]) => s + w, 0);
    const rawSkill = parts.reduce((s, [v, w]) => s + v * w, 0) / totalWeight;
    // ANTI-OVERFITTING: finche' i campioni reali sono pochi, lo score "si ritira"
    // verso il prior di affidabilita' (shrinkage). Una singola previsione
    // sbagliata non puo' distruggere la reputazione di un modello.
    const samples = rec.regional.n;
    const trust = Math.min(1, samples / Math.max(1, minSamples));
    return fallbackReliability + (rawSkill - fallbackReliability) * trust;
  }

  function snapshot() {
    const out = {};
    for (const [id, rec] of records) {
      out[id] = {
        samples: rec.regional.n,
        // Finestre per lead time: 1 = entro 24h, 7 = entro 7g, 30 = entro 30g.
        mae24h: maeFrom(rec.windows[1]),
        rmse24h: rmseFrom(rec.windows[1]),
        mae7d: maeFrom(rec.windows[7]),
        rmse7d: rmseFrom(rec.windows[7]),
        mae30d: maeFrom(rec.windows[30]),
        rmse30d: rmseFrom(rec.windows[30]),
        variables: Object.fromEntries(Object.entries(rec.byVariable).map(([v, agg]) => [v, { n: agg.n, mae: maeFrom(agg), rmse: rmseFrom(agg) }])),
      };
    }
    return out;
  }

  return { record, score, snapshot };
}

/** Store condiviso di default (in-memory, nessuna persistenza di dati personali). */
export const modelSkillStore = createModelSkillStore();
