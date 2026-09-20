// Validazione e normalizzazione della risposta di Jev (TypeSafe AI).
//
// Qualsiasi risposta che non rispetti ESATTAMENTE lo schema atteso viene
// rifiutata: il motore decisionale attivera' il fallback statistico.
// Non serve Zod: si riusa lo stile di validazione manuale gia' presente nel
// progetto (vedi storage.js / forecastClient.js), senza aggiungere dipendenze.

import {
  MODEL_AGREEMENT_VALUES,
  SEVERE_WEATHER_RISK_VALUES,
  NOTIFICATION_PRIORITY_VALUES,
  JEV_CONFIDENCE_LEVELS,
  JEV_ANOMALY_THRESHOLD,
  JEV_NOTIFY_THRESHOLD,
} from '../../types/jev.js';

export class JevValidationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'JevValidationError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new JevValidationError(code, message);
}

function isObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isProb(v) {
  return isNum(v) && v >= 0 && v <= 1;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function readChoice(answers, key, allowed) {
  const a = answers[key];
  if (!isObject(a)) fail('invalid_schema', `missing answer: ${key}`);
  if (a.type !== 'choice') fail('invalid_schema', `${key} must be a choice answer`);
  if (typeof a.choice !== 'string' || !allowed.includes(a.choice)) {
    fail('invalid_enum', `invalid ${key}`);
  }
  if (!isObject(a.probabilities)) fail('invalid_schema', `${key}.probabilities missing`);
  for (const value of Object.values(a.probabilities)) {
    if (!isNum(value)) fail('invalid_schema', `${key}.probabilities must be numeric`);
  }
  if (a.confidence !== undefined && !isProb(a.confidence)) {
    fail('invalid_schema', `${key}.confidence out of range`);
  }
  return a;
}

function readNoul(answers, key) {
  const a = answers[key];
  if (!isObject(a)) fail('invalid_schema', `missing answer: ${key}`);
  if (a.type !== 'noul') fail('invalid_schema', `${key} must be a noul answer`);
  if (!isProb(a.noul)) fail('invalid_schema', `${key}.noul out of range`);
  return a.noul;
}

/**
 * Valida la risposta grezza di Jev e la traduce nella decisione compatta.
 * @param {string|object} raw corpo della risposta TypeSafe
 * @returns {{forecast_confidence:number, model_agreement:string, severe_weather_risk:string, anomaly:boolean, notify_user:boolean, notification_priority:string}}
 * @throws {JevValidationError}
 */
export function parseJevResponse(raw, options = {}) {
  const anomalyThreshold = options.anomalyThreshold ?? JEV_ANOMALY_THRESHOLD;
  const notifyThreshold = options.notifyThreshold ?? JEV_NOTIFY_THRESHOLD;
  const levelCount = options.levelCount ?? JEV_CONFIDENCE_LEVELS.length;
  const maxLevel = Math.max(1, levelCount - 1);

  let body = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) fail('empty_response', 'empty response body');
    try {
      body = JSON.parse(raw);
    } catch {
      fail('invalid_json', 'response is not valid JSON');
    }
  }
  if (!isObject(body)) fail('invalid_schema', 'response must be a JSON object');

  const answers = body.answers;
  if (!isObject(answers)) fail('invalid_schema', 'missing answers object');

  const fc = answers.forecast_confidence;
  if (!isObject(fc) || fc.type !== 'score') {
    fail('invalid_schema', 'forecast_confidence must be a score answer');
  }
  if (!isNum(fc.score)) fail('invalid_schema', 'forecast_confidence.score missing');
  const confidence = Math.min(1, Math.max(0, fc.score / maxLevel));

  const agreement = readChoice(answers, 'model_agreement', MODEL_AGREEMENT_VALUES);
  const risk = readChoice(answers, 'severe_weather_risk', SEVERE_WEATHER_RISK_VALUES);
  const priority = readChoice(answers, 'notification_priority', NOTIFICATION_PRIORITY_VALUES);
  const anomalyProb = readNoul(answers, 'anomaly');
  const notifyProb = readNoul(answers, 'notify_user');

  return {
    forecast_confidence: round2(confidence),
    model_agreement: agreement.choice,
    severe_weather_risk: risk.choice,
    anomaly: anomalyProb >= anomalyThreshold,
    notify_user: notifyProb >= notifyThreshold && priority.choice !== 'none',
    notification_priority: priority.choice,
    // Diagnostica (mai mostrata come dato meteo, solo debug/log):
    jev_model: typeof body.model === 'string' ? body.model : null,
    jev_confidence: isProb(agreement.confidence) ? agreement.confidence : null,
    jev_anomaly_probability: round2(anomalyProb),
    jev_notify_probability: round2(notifyProb),
    jev_usage: isObject(body.usage) ? body.usage : null,
  };
}

/** Validazione booleana, comoda nei test e nei guard. */
export function isValidJevResponse(raw, options) {
  try {
    parseJevResponse(raw, options);
    return true;
  } catch {
    return false;
  }
}
