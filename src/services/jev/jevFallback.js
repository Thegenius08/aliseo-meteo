// Fallback statistico UFFICIALE: riusa il motore statistico esistente, non lo
// duplica. Produce la stessa forma di output di Jev cosi' la UI e le notifiche
// non cambiano interfaccia.
//
// Sorgenti riusate:
// - consensus.js      -> computeAgreement (accordo tra modelli)
// - statisticalEngine -> confidence.score e outliers (gia' calcolati)
// - weatherAlerts.js  -> deriveAlerts + SEVERITY_RANK (rischio meteo)

import { computeAgreement } from '../consensus.js';
import { deriveAlerts, SEVERITY_RANK } from '../weatherAlerts.js';
import {
  MODEL_AGREEMENT,
  SEVERE_WEATHER_RISK,
  NOTIFICATION_PRIORITY,
  JEV_SOURCES,
} from '../../types/jev.js';

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function agreementFromScore(score) {
  if (!Number.isFinite(score)) return MODEL_AGREEMENT.MEDIUM;
  if (score >= 90) return MODEL_AGREEMENT.VERY_HIGH;
  if (score >= 80) return MODEL_AGREEMENT.HIGH;
  if (score >= 65) return MODEL_AGREEMENT.MEDIUM;
  if (score >= 50) return MODEL_AGREEMENT.LOW;
  return MODEL_AGREEMENT.VERY_LOW;
}

function riskFromAlerts(weatherData, options = {}) {
  let alerts = [];
  try {
    alerts = deriveAlerts(weatherData, 6, options) || [];
  } catch {
    alerts = [];
  }
  let rank = 0;
  for (const a of alerts) {
    rank = Math.max(rank, SEVERITY_RANK[a.severity] || 0);
  }
  if (rank >= 3) return SEVERE_WEATHER_RISK.EXTREME; // estrema
  if (rank === 2) return SEVERE_WEATHER_RISK.HIGH; // alta
  if (rank === 1) return SEVERE_WEATHER_RISK.MODERATE; // moderata

  // Nessuna allerta conclamata: valuta comunque i precursori.
  const c = weatherData?.current || {};
  const precursor =
    (c.precipitationProbability || 0) >= 40 ||
    (c.windGusts || 0) >= 40 ||
    (c.cape || 0) >= 1000;
  return precursor ? SEVERE_WEATHER_RISK.LOW : SEVERE_WEATHER_RISK.NONE;
}

function priorityFromRisk(risk) {
  switch (risk) {
    case SEVERE_WEATHER_RISK.EXTREME:
      return NOTIFICATION_PRIORITY.CRITICAL;
    case SEVERE_WEATHER_RISK.HIGH:
      return NOTIFICATION_PRIORITY.HIGH;
    case SEVERE_WEATHER_RISK.MODERATE:
      return NOTIFICATION_PRIORITY.MEDIUM;
    case SEVERE_WEATHER_RISK.LOW:
      return NOTIFICATION_PRIORITY.LOW;
    default:
      return NOTIFICATION_PRIORITY.NONE;
  }
}

/**
 * Decisione statistica di fallback (sempre disponibile, mai un crash).
 * @param {object|null} weatherData consenso multi-modello
 * @param {{timezone?: string, now?: Date|string}} [options]
 */
export function deriveStatisticalDecision(weatherData, options = {}) {
  const current = weatherData?.current || {};
  const score = current?.confidence?.score;
  const agreement = computeAgreement(current);

  let confidence = clamp01(Number.isFinite(score) ? score / 100 : NaN);
  if (!Number.isFinite(score) && agreement?.total) {
    // Senza score usa la frazione di modelli concordi.
    confidence = clamp01(agreement.agree / agreement.total);
  }

  const risk = riskFromAlerts(weatherData, options);
  const priority = priorityFromRisk(risk);

  return {
    source: JEV_SOURCES.STATISTICS,
    forecast_confidence: Math.round(confidence * 100) / 100,
    model_agreement: agreementFromScore(score),
    severe_weather_risk: risk,
    anomaly: Array.isArray(current?.outliers) && current.outliers.length > 0,
    notify_user: priority === NOTIFICATION_PRIORITY.HIGH || priority === NOTIFICATION_PRIORITY.CRITICAL,
    notification_priority: priority,
    // Diagnostica (solo debug/log):
    statistical_score: Number.isFinite(score) ? score : null,
    statistical_agreement_ratio: agreement?.total ? Math.round((agreement.agree / agreement.total) * 100) / 100 : null,
  };
}
