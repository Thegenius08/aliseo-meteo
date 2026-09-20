import { describe, it, expect } from 'vitest';
import { parseJevResponse, isValidJevResponse, JevValidationError } from './jevSchema.js';

function validBody(overrides = {}) {
  return {
    model: 'jev-1.13.0',
    answers: {
      forecast_confidence: {
        type: 'score',
        score: 3.2,
        legend: { 0: 'a', 1: 'b', 2: 'c', 3: 'd', 4: 'e' },
        probabilities: { 0: 0, 1: 0, 2: 0.1, 3: 0.7, 4: 0.2 },
        confidence: 0.8,
      },
      model_agreement: {
        type: 'choice',
        choice: 'high',
        probabilities: { very_low: 0, low: 0.1, medium: 0.1, high: 0.7, very_high: 0.1 },
        confidence: 0.7,
      },
      severe_weather_risk: {
        type: 'choice',
        choice: 'moderate',
        probabilities: { none: 0.1, low: 0.2, moderate: 0.6, high: 0.1, extreme: 0 },
        confidence: 0.7,
      },
      anomaly: { type: 'noul', noul: 0.8 },
      notify_user: { type: 'noul', noul: 0.6 },
      notification_priority: {
        type: 'choice',
        choice: 'medium',
        probabilities: { none: 0.1, low: 0.1, medium: 0.7, high: 0.1, critical: 0 },
        confidence: 0.8,
      },
    },
    usage: { input_tokens: 296, output_tokens: 20 },
    ...overrides,
  };
}

describe('parseJevResponse', () => {
  it('normalizza una risposta valida (score 3.2/4 -> 0.8)', () => {
    const out = parseJevResponse(validBody());
    expect(out.forecast_confidence).toBe(0.8);
    expect(out.model_agreement).toBe('high');
    expect(out.severe_weather_risk).toBe('moderate');
    expect(out.anomaly).toBe(true);
    expect(out.notify_user).toBe(true);
    expect(out.notification_priority).toBe('medium');
    expect(out.jev_model).toBe('jev-1.13.0');
    expect(out.jev_usage.input_tokens).toBe(296);
  });

  it('accetta una stringa JSON valida', () => {
    const out = parseJevResponse(JSON.stringify(validBody()));
    expect(out.forecast_confidence).toBe(0.8);
  });

  it('rifiuta JSON non valido', () => {
    expect(() => parseJevResponse('{ not json')).toThrow(JevValidationError);
    expect(isValidJevResponse('{ not json')).toBe(false);
  });

  it('rifiuta una risposta vuota', () => {
    expect(() => parseJevResponse('')).toThrow(/empty/i);
    expect(() => parseJevResponse(null)).toThrow(JevValidationError);
  });

  it('rifiuta un campo obbligatorio mancante', () => {
    const body = validBody();
    delete body.answers.notification_priority;
    expect(() => parseJevResponse(body)).toThrow(/notification_priority/);
  });

  it('rifiuta un enum invalido', () => {
    const body = validBody();
    body.answers.model_agreement.choice = 'super_high';
    expect(() => parseJevResponse(body)).toThrow(/invalid model_agreement/);
  });

  it('rifiuta una confidence fuori range', () => {
    const body = validBody();
    body.answers.anomaly.noul = 1.4;
    expect(() => parseJevResponse(body)).toThrow(/out of range/);
  });

  it('limita la confidence a 0..1 anche con score fuori scala', () => {
    const high = validBody();
    high.answers.forecast_confidence.score = 99;
    expect(parseJevResponse(high).forecast_confidence).toBe(1);
    const low = validBody();
    low.answers.forecast_confidence.score = -5;
    expect(parseJevResponse(low).forecast_confidence).toBe(0);
  });

  it('notify_user resta false se la priority e none', () => {
    const body = validBody();
    body.answers.notify_user.noul = 0.9;
    body.answers.notification_priority.choice = 'none';
    expect(parseJevResponse(body).notify_user).toBe(false);
  });
});
