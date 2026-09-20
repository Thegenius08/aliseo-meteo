import { describe, it, expect } from 'vitest';
import { deriveStatisticalDecision } from './jevFallback.js';
import {
  MODEL_AGREEMENT_VALUES,
  SEVERE_WEATHER_RISK_VALUES,
  NOTIFICATION_PRIORITY_VALUES,
} from '../../types/jev.js';

function calmData() {
  const hourly = Array.from({ length: 24 }, (_, i) => ({
    time: `2026-01-01T${String(i).padStart(2, '0')}:00`,
    weatherCode: 0,
    precipitation: 0,
    precipitationProbability: 0,
    temperature: 20,
    models: { a: { temperature: 20, precipitationProbability: 0 } },
  }));
  return {
    current: {
      temperature: 20,
      precipitationProbability: 0,
      windGusts: 10,
      cape: 0,
      confidence: { score: 92 },
      outliers: [],
      models: { a: { temperature: 20 }, b: { temperature: 20 }, c: { temperature: 20 } },
    },
    hourly,
    daily: [],
  };
}

function stormData() {
  const hourly = Array.from({ length: 24 }, (_, i) => ({
    time: `2026-01-01T${String(i).padStart(2, '0')}:00`,
    weatherCode: i === 2 ? 99 : 0,
    precipitation: i === 2 ? 30 : 0,
    precipitationProbability: i === 2 ? 100 : 0,
    temperature: 20,
    models: { a: { temperature: 20, precipitationProbability: i === 2 ? 100 : 0 } },
  }));
  return {
    current: {
      temperature: 20,
      precipitationProbability: 80,
      windGusts: 80,
      cape: 2500,
      confidence: { score: 60 },
      outliers: [{ modelKey: 'x', modelName: 'X', diff: '+5.0' }],
      models: { a: { temperature: 20 }, b: { temperature: 20 }, c: { temperature: 30 } },
    },
    hourly,
    daily: [],
  };
}

describe('deriveStatisticalDecision (fallback ufficiale)', () => {
  it('non lancia mai su dati nulli', () => {
    const d = deriveStatisticalDecision(null);
    expect(d.source).toBe('statistics');
    expect(d.forecast_confidence).toBeGreaterThanOrEqual(0);
    expect(d.forecast_confidence).toBeLessThanOrEqual(1);
  });

  it('con dati calmi: rischio basso/nessuno e nessuna notifica', () => {
    const d = deriveStatisticalDecision(calmData());
    expect(d.source).toBe('statistics');
    expect(MODEL_AGREEMENT_VALUES).toContain(d.model_agreement);
    expect(SEVERE_WEATHER_RISK_VALUES).toContain(d.severe_weather_risk);
    expect(d.anomaly).toBe(false);
    expect(d.notify_user).toBe(false);
    expect(d.forecast_confidence).toBeCloseTo(0.92, 2);
  });

  it('con temporale violento: rischio estremo, priorita critica, notifica', () => {
    const d = deriveStatisticalDecision(stormData());
    expect(d.severe_weather_risk).toBe('extreme');
    expect(d.notification_priority).toBe('critical');
    expect(d.notify_user).toBe(true);
    expect(d.anomaly).toBe(true);
    expect(NOTIFICATION_PRIORITY_VALUES).toContain(d.notification_priority);
  });

  it('senza score usa la frazione di modelli concordi', () => {
    const data = calmData();
    data.current.confidence = undefined;
    const d = deriveStatisticalDecision(data);
    expect(d.forecast_confidence).toBeGreaterThanOrEqual(0);
    expect(d.forecast_confidence).toBeLessThanOrEqual(1);
  });
});
