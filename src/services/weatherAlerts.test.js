import { describe, it, expect } from 'vitest';
import { deriveAlerts, currentHourIndex } from './weatherAlerts.js';

// Serie oraria da mezzanotte locale, come la restituisce Open-Meteo.
function hourly48(patch = {}) {
  return Array.from({ length: 72 }, (_, i) => {
    const day = 1 + Math.floor(i / 24);
    const hour = i % 24;
    return {
      time: `2026-01-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00`,
      temperature: 10,
      precipitation: 0,
      precipitationProbability: 0,
      windSpeed: 5,
      weatherCode: 1,
      ...(patch[i] || {}),
    };
  });
}

const at18Rome = { timezone: 'Europe/Rome', now: '2026-01-01T17:00:00Z' }; // 18:00 a Roma

describe('deriveAlerts: finestre ancorate all ora corrente', () => {
  it('currentHourIndex alle 18:00 locali vale 18, non 0', () => {
    expect(currentHourIndex(hourly48(), 'Europe/Rome', at18Rome.now)).toBe(18);
    // Stesso istante in UTC: 17:00 -> indice 17 (il fuso conta).
    expect(currentHourIndex(hourly48(), 'UTC', at18Rome.now)).toBe(17);
  });

  it('temporale gia passato (03:00) non genera allerta alle 18:00', () => {
    const data = { current: {}, daily: [], hourly: hourly48({ 3: { weatherCode: 95 } }) };
    const alerts = deriveAlerts(data, 6, at18Rome);
    expect(alerts.find((a) => a.type === 'storm')).toBeUndefined();
  });

  it('temporale alle 20:00 (prossime 12h da adesso) genera allerta', () => {
    const data = { current: {}, daily: [], hourly: hourly48({ 20: { weatherCode: 95 } }) };
    const alerts = deriveAlerts(data, 6, at18Rome);
    const storm = alerts.find((a) => a.type === 'storm');
    expect(storm).toBeTruthy();
    expect(storm.when).toContain('20:00');
  });

  it('pioggia intensa passata ignorata, quella entro 24h da adesso segnalata', () => {
    const past = { current: {}, daily: [], hourly: hourly48({ 2: { precipitation: 10 } }) };
    expect(deriveAlerts(past, 6, at18Rome).find((a) => a.type === 'rain')).toBeUndefined();

    // Indice 30 = domani 06:00, entro le 24h dalle 18:00 di oggi.
    const soon = { current: {}, daily: [], hourly: hourly48({ 30: { precipitation: 10 } }) };
    expect(deriveAlerts(soon, 6, at18Rome).find((a) => a.type === 'rain')).toBeTruthy();

    // Indice 50 = oltre le 24h da adesso: nessuna allerta pioggia.
    const far = { current: {}, daily: [], hourly: hourly48({ 50: { precipitation: 10 } }) };
    expect(deriveAlerts(far, 6, at18Rome).find((a) => a.type === 'rain')).toBeUndefined();
  });
});
