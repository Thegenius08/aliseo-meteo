// Core JEV lato SERVER, condiviso da push-server (locale) e funzioni Vercel.
// Qui vivono le domande a Jev e la chiamata HTTP ufficiale a TypeSafe, cosi' non
// esiste una seconda implementazione. La JEV_API_KEY resta sempre lato server.

import { JEV_CONFIDENCE_LEVELS } from '../../types/jev.js';
import { JEV_CALIBRATION_LEVELS } from './jevCalibrationSchema.js';

export const JEV_DEFAULT_BASE_URL = 'https://api.typesafe.ai/v1/systemone';
export const JEV_DEFAULT_MODEL = 'jev-latest';
export const JEV_DEFAULT_TIMEOUT_MS = 4000;

// Domande ATOMICHE raggruppate in UNA sola richiesta (una chiamata Jev per analisi).
export function buildJevQuestions() {
  return {
    forecast_confidence: {
      type: 'score',
      instructions:
        'Given the state, how much can this forecast be trusted overall, considering model agreement, spread and data coherence?',
      criteria: JEV_CONFIDENCE_LEVELS,
    },
    model_agreement: {
      type: 'choice',
      instructions: 'How much do the weather models agree with each other on this forecast?',
      criteria: {
        very_low: 'Models strongly disagree; no reliable signal.',
        low: 'Models disagree on important details.',
        medium: 'Models partially agree; some uncertainty remains.',
        high: 'Models largely agree with only minor differences.',
        very_high: 'Models are tightly aligned and consistent.',
      },
    },
    severe_weather_risk: {
      type: 'choice',
      instructions: 'How severe is the weather risk in the forecast horizon?',
      criteria: {
        none: 'No hazardous weather expected.',
        low: 'Minor inconvenience possible, no real danger.',
        moderate: 'Weather that requires attention and caution.',
        high: 'Potentially dangerous weather; plan around it.',
        extreme: 'Life-threatening or destructive weather is expected.',
      },
    },
    anomaly: {
      type: 'noul',
      instructions:
        'Is there at least one anomalous signal, such as an outlier model, inconsistent spread, or data that does not fit the overall picture?',
      criteria: {
        true: 'An anomalous or inconsistent signal is present.',
        false: 'The data is coherent with no anomalous signal.',
      },
    },
    notify_user: {
      type: 'noul',
      instructions:
        'Should the user be actively notified right now about this weather, based on the severity and priority of the situation?',
      criteria: {
        true: 'The situation warrants an active notification.',
        false: 'No notification is warranted at this time.',
      },
    },
    notification_priority: {
      type: 'choice',
      instructions: 'What notification priority does this situation have?',
      criteria: {
        none: 'No notification needed.',
        low: 'Informational, could be shown passively.',
        medium: 'Worth notifying, not urgent.',
        high: 'Important, should be notified promptly.',
        critical: 'Urgent, must be notified immediately.',
      },
    },
  };
}

// Micro-calibrazione: rubriche NUMERICHE (unica fonte di verita' condivisa).
export function buildJevCalibrationQuestions() {
  const labels = {
    temperatureCorrection: (v) => `Temperature adjustment ${v > 0 ? '+' : ''}${v} C`,
    precipitationCorrection: (v) => `Precipitation adjustment ${v > 0 ? '+' : ''}${v} mm`,
    windCorrection: (v) => `Wind adjustment ${v > 0 ? '+' : ''}${v} km/h`,
    confidenceAdjustment: (v) => `Confidence adjustment ${v > 0 ? '+' : ''}${v}`,
  };
  const instructions = {
    temperatureCorrection: 'How many degrees should the ensemble temperature be adjusted, given model agreement, spread and observation bias?',
    precipitationCorrection: 'How many millimetres should the ensemble precipitation be adjusted over the period?',
    windCorrection: 'How many km/h should the ensemble wind be adjusted?',
    confidenceAdjustment: 'How much should the forecast confidence be adjusted?',
  };
  const questions = {};
  for (const [key, spec] of Object.entries(JEV_CALIBRATION_LEVELS)) {
    questions[key] = {
      type: 'score',
      instructions: instructions[key],
      criteria: spec.values.map((v) => labels[key](v)),
    };
  }
  return questions;
}

/**
 * Chiamata HTTP ufficiale TypeSafe: POST /v1/systemone + Bearer key.
 * @throws Error con `code` = timeout | rate_limit | server_error | http_error
 */
export async function callJev({
  payload,
  questions,
  apiKey,
  baseUrl = JEV_DEFAULT_BASE_URL,
  model = JEV_DEFAULT_MODEL,
  timeoutMs = JEV_DEFAULT_TIMEOUT_MS,
}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, state: payload, questions }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const status = res.status;
      const code = status === 429 ? 'rate_limit'
        : status === 401 || status === 403 ? 'auth_error'
          : status === 400 || status === 422 ? 'bad_request'
            : status === 404 ? 'not_found'
              : status >= 500 ? 'server_error'
                : 'http_error';
      const err = new Error(`Jev HTTP ${status}`);
      err.code = code;
      err.status = status; // preserva lo status reale per diagnosi/telemetria
      throw err;
    }
    return await res.json();
  } catch (err) {
    if (err?.name === 'AbortError') {
      const e = new Error('Jev timeout');
      e.code = 'timeout';
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Legge la configurazione Jev dagli env (Vercel o .env del push-server). */
export function readJevEnv(env = {}) {
  // .trim(): valori incollati nella dashboard Vercel possono avere spazi/newline
  // finali -> un Bearer key con spazio causa 401 (auth_error) da TypeSafe.
  const get = (key, fallback = '') => {
    const raw = env[key];
    return typeof raw === 'string' ? raw.trim() : (raw ?? fallback);
  };
  return {
    enabled: String(get('JEV_ENABLED', 'true')) !== 'false',
    apiKey: get('JEV_API_KEY', ''),
    baseUrl: get('JEV_BASE_URL', JEV_DEFAULT_BASE_URL).replace(/\/+$/, ''),
    model: get('JEV_MODEL', JEV_DEFAULT_MODEL),
    timeoutMs: Number(get('JEV_TIMEOUT_MS', JEV_DEFAULT_TIMEOUT_MS)) || JEV_DEFAULT_TIMEOUT_MS,
  };
}
