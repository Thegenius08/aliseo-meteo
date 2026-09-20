// Validazione REALE: confronta forecast e osservazione DOPO che il tempo e'
// trascorso e registra l'errore nel Model Skill Store.
//
// Registra per: fonte/modello, variabile, orizzonte, stagione, condizione meteo,
// localita'. Questi dati (out-of-sample) sono l'unico input che puo' aggiornare
// i pesi: nessuna metrica viene inventata.

import { modelSkillStore } from './modelSkill.js';

export function seasonOf(iso) {
  if (typeof iso !== 'string' || iso.length < 10) return null;
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  const month = date.getUTCMonth() + 1;
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

function round(n) {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}

/**
 * Registra una verifica forecast vs osservazione.
 * @returns {{ok:boolean, error?:number, absError?:number, season?:string|null}}
 */
export function verifyForecast({
  store = modelSkillStore,
  sourceId,
  variable,
  leadHours = 0,
  forecast,
  observed,
  location = null,
  condition = null,
  time = null,
} = {}) {
  const recorded = store.record({ sourceId, variable, leadHours, forecast, observed });
  if (!recorded) return { ok: false, reason: 'invalid_sample' };
  const error = forecast - observed;
  return {
    ok: true,
    error: round(error),
    absError: round(Math.abs(error)),
    season: seasonOf(time),
    condition,
    location,
  };
}

/** Verifica un intero intervallo di previsioni contro le osservazioni reali. */
export function verifySeries({ store = modelSkillStore, sourceId, variable, times = [], forecasts = [], observations = [], baseTime = null } = {}) {
  const results = [];
  const length = Math.min(times.length, forecasts.length, observations.length);
  for (let i = 0; i < length; i++) {
    if (!Number.isFinite(forecasts[i]) || !Number.isFinite(observations[i])) continue;
    const leadHours = baseTime ? hoursBetween(baseTime, times[i]) : i;
    results.push(verifyForecast({
      store,
      sourceId,
      variable,
      leadHours,
      forecast: forecasts[i],
      observed: observations[i],
      time: times[i],
    }));
  }
  return results;
}

function hoursBetween(fromIso, toIso) {
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 3600000);
}
