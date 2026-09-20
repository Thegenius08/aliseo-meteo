// Schema della risposta di MICRO-CALIBRAZIONE Jev.
//
// Jev non produce testo: risponde con "score" su rubriche numeriche. Qui si
// validano e si convertono gli score in correzioni numeriche reali.
// Unica fonte di verita' per le rubriche: usata anche dal backend per costruire
// le domande, cosi' client e server restano allineati.

export const JEV_CALIBRATION_LEVELS = {
  temperatureCorrection: {
    count: 7,
    values: [-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5],
    unit: 'degC',
  },
  precipitationCorrection: {
    count: 5,
    values: [-2, -1, 0, 1, 2],
    unit: 'mm',
  },
  windCorrection: {
    count: 5,
    values: [-5, -2.5, 0, 2.5, 5],
    unit: 'kmh',
  },
  confidenceAdjustment: {
    count: 5,
    values: [-0.1, -0.05, 0, 0.05, 0.1],
    unit: 'ratio',
  },
};

export class JevCalibrationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'JevCalibrationError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new JevCalibrationError(code, message);
}

function isObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function normalizeScore(score, spec) {
  const maxIndex = spec.count - 1;
  if (!Number.isFinite(score)) fail('invalid_schema', 'score not finite');
  const clamped = Math.min(maxIndex, Math.max(0, score));
  const t = maxIndex > 0 ? clamped / maxIndex : 0;
  const min = spec.values[0];
  const max = spec.values[spec.values.length - 1];
  return Math.round((min + t * (max - min)) * 1000) / 1000;
}

/**
 * Valida e normalizza la risposta di calibrazione.
 * @throws {JevCalibrationError}
 */
export function parseJevCalibration(raw) {
  let body = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) fail('empty_response', 'empty body');
    try {
      body = JSON.parse(raw);
    } catch {
      fail('invalid_json', 'not valid JSON');
    }
  }
  if (!isObject(body)) fail('invalid_schema', 'response must be an object');
  const answers = body.answers;
  if (!isObject(answers)) fail('invalid_schema', 'missing answers');

  const out = {};
  for (const [key, spec] of Object.entries(JEV_CALIBRATION_LEVELS)) {
    const answer = answers[key];
    if (!isObject(answer)) fail('invalid_schema', `missing ${key}`);
    if (answer.type !== 'score') fail('invalid_schema', `${key} must be a score`);
    if (!Number.isFinite(answer.score)) fail('invalid_schema', `${key}.score missing`);
    out[key] = normalizeScore(answer.score, spec);
  }

  return {
    ...out,
    jev_model: typeof body.model === 'string' ? body.model : null,
    jev_usage: isObject(body.usage) ? body.usage : null,
  };
}

export function isValidJevCalibration(raw) {
  try {
    parseJevCalibration(raw);
    return true;
  } catch {
    return false;
  }
}
