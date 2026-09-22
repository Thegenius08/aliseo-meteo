import { describe, it, expect } from 'vitest';
import {
  auditRowState,
  radarText,
  nowcastText,
  rainText,
  modelRunTimeText,
  observationTimeText,
  forecastSourceText,
  pushServerText,
  pushServerCoherent,
  pushBackendText,
  jevPillState,
} from './diagnosticText.js';

describe('diagnosticText (stati semantici, nessun valore inventato)', () => {
  it('A) JEV usato: sorgente ultima previsione = JEV', () => {
    expect(forecastSourceText({
      diag: { jev: { applied: true, reason: null } },
      engineIsAdvanced: true,
    })).toBe('JEV (calibrazione applicata)');
  });

  it('B) JEV skipped_simple_stable: sorgente = Advanced Ensemble, mai jev', () => {
    const text = forecastSourceText({
      diag: { jev: { applied: false, skipped: true, reason: 'skipped_simple_stable', latencyMs: null } },
      engineIsAdvanced: true,
    });
    expect(text).toBe('Advanced Ensemble (statistico)');
    expect(text).not.toMatch(/jev/i);
  });

  it('C) observation_current non richiesta -> Non richiesto', () => {
    expect(observationTimeText(null, { sourceId: 'observation_current', requested: false }))
      .toBe('Non richiesto (observation_current non richiesta)');
    expect(observationTimeText('2026-09-22T10:00:00.000Z', null)).toBe('2026-09-22 10:00:00');
  });

  it('D) nowcast failed_no_data -> Nessun dato / Errore mai rosso inventato', () => {
    const row = { sourceId: 'nowcast_minutely15', requested: true, valid: false, used: false, exclusionReason: 'failed_no_data' };
    expect(auditRowState(row)).toBe('Nessun dato');
    expect(nowcastText('unavailable', row)).toBe('Nessun dato');
    expect(rainText(null, row)).toBe('Nessun dato (fonte non disponibile)');
  });

  it('E) radar non richiesto -> Non richiesto (stato diverso dal fallimento)', () => {
    const row = { sourceId: 'radar_rainviewer', requested: false, valid: false, used: false, exclusionReason: 'not_requested' };
    expect(auditRowState(row)).toBe('Non richiesto');
    expect(radarText({ available: false, signal: 'disabled' }, row)).toBe('Non richiesto');
    expect(radarText(null, row)).toBe('Non richiesto');
    expect(radarText({ available: true, signal: 'no_rain', maxIntensityMm: 0 }, row))
      .toBe('no_rain · 0 mm/15m');
  });

  it('F) notifiche non configurate: toni neutri, mai err', () => {
    expect(pushServerText('unavailable', 'vercel')).toEqual({ text: 'Non disponibile su Vercel', tone: 'neutral' });
    expect(pushBackendText('unsupported')).toEqual({ text: 'Non configurato (Vercel)', tone: 'neutral' });
    expect(pushBackendText('unconfigured')).toEqual({ text: 'Non configurato', tone: 'neutral' });
    expect(pushServerText('online', 'vercel')).toEqual({ text: 'Online', tone: 'ok' });
  });

  it('0 mm reale non confuso con dato assente', () => {
    expect(rainText(0, null)).toBe('0 mm');
    expect(rainText(0.7, null)).toBe('0.7 mm');
    expect(rainText(null, null)).toBe('Nessun dato');
    expect(rainText(null, { requested: false })).toBe('Non richiesto');
  });

  it('model run time sempre assente -> Non disponibile (mai orario inventato)', () => {
    expect(modelRunTimeText(null)).toMatch(/Non disponibile/);
    expect(modelRunTimeText('2026-09-22T06:00:00.000Z')).toBe('2026-09-22 06:00:00');
  });

  it('audit lifecycle completo', () => {
    expect(auditRowState({ used: true, valid: true })).toBe('Utilizzata');
    expect(auditRowState({ valid: true, used: false, requested: true })).toBe('Disponibile, non utilizzata');
    expect(auditRowState({ requested: true, valid: false, used: false, exclusionReason: 'invalid_data' })).toBe('Dato non valido');
    expect(auditRowState(null)).toBe('Non monitorata');
  });

  it('push coerente: online solo con backend ready, mai verde falso', () => {
    expect(pushServerCoherent('online', 'ready', 'local')).toEqual({ text: 'Online', tone: 'ok' });
    expect(pushServerCoherent('online', 'unsupported', 'vercel'))
      .toEqual({ text: 'Non disponibile (backend non pronto)', tone: 'neutral' });
    expect(pushServerCoherent('online', null, 'vercel').tone).toBe('neutral');
    expect(pushServerCoherent('unavailable', 'unsupported', 'vercel'))
      .toEqual({ text: 'Non disponibile su Vercel', tone: 'neutral' });
  });

  it('pill JEV: offline = warn (degradato), disabled = neutral', () => {
    expect(jevPillState('online').tone).toBe('ok');
    expect(jevPillState('offline').tone).toBe('warn');
    expect(jevPillState('disabled').tone).toBe('neutral');
    expect(jevPillState(null).tone).toBe('neutral');
  });
});
