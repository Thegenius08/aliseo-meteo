import { describe, it, expect } from 'vitest';
import { buildSourceAudit } from './sourceAudit.js';
import { WEATHER_SOURCES } from '../sources/weatherSources.js';

describe('buildSourceAudit', () => {
  it('distingue configured/requested/successful/used/excluded e motiva le esclusioni', () => {
    const requested = [
      { id: 'ecmwf_ifs025', latencyMs: 120 },
      { id: 'icon_d2', latencyMs: 120 },
      { id: 'jma_msm', latencyMs: 120 },
    ];
    const sources = {
      ecmwf_ifs025: { hasAny: true, values: { temperature: [10, 11], precipitation: [0, 0] }, quality: 0.9, reliability: 0.95 },
      icon_d2: { hasAny: true, values: { temperature: [10, 12] }, quality: 0.85, reliability: 0.9 },
      // jma_msm richiesto ma nessun dato valido
    };
    const audit = buildSourceAudit({
      requested,
      sources,
      weightsByVariable: { temperature: { ecmwf_ifs025: 0.6, icon_d2: 0.4 } },
      contributions: { ecmwf_ifs025: 0.3 },
      reasonById: { ecmwf_ifs025: 'regione ottimale' },
    });

    expect(audit.configured).toBe(WEATHER_SOURCES.length);
    expect(audit.requested).toBe(3);
    expect(audit.successful).toBe(2);
    expect(audit.used).toBe(2);
    expect(audit.excluded).toBe(WEATHER_SOURCES.length - 2);

    const jma = audit.rows.find((r) => r.sourceId === 'jma_msm');
    expect(jma.requested).toBe(true);
    expect(jma.responseReceived).toBe(false);
    expect(jma.exclusionReason).toBe('no_valid_data');

    const ecmwf = audit.rows.find((r) => r.sourceId === 'ecmwf_ifs025');
    expect(ecmwf.weightAfter).toBeCloseTo(0.6, 3);
    expect(ecmwf.contribution).toBeCloseTo(0.3, 3);
    expect(ecmwf.reasonForWeight).toBe('regione ottimale');
    expect(ecmwf.variablesReceived).toContain('temperature');

    const nonReq = audit.rows.find((r) => !r.requested && r.sourceType !== 'derived');
    expect(nonReq.exclusionReason).toBe('not_requested');
  });
});
