import { describe, it, expect } from 'vitest';
import { computeAgreement, describeDispersion, disagreementList } from './consensus.js';

// Modelli finti ma nella STESSA forma prodotta da statisticalEngine
const model = (temperature, precipitationProbability = 0, precipitation = 0) => ({
  temperature,
  precipitationProbability,
  precipitation,
});

describe('computeAgreement', () => {
  it('conta i modelli concordi sulla temperatura quando è asciutto', () => {
    const current = {
      temperature: 20,
      precipitationProbability: 5,
      precipitation: 0,
      models: {
        a: model(20), b: model(21), c: model(19.5), d: model(26), e: model(20.5),
      },
    };
    const r = computeAgreement(current);
    expect(r.kind).toBe('temp');
    expect(r.agree).toBe(4); // il modello a 26° è fuori dai ±1.5°
    expect(r.total).toBe(5);
    expect(r.label).toContain('4 modelli su 5');
  });

  it('conta i modelli concordi sulla pioggia quando piove', () => {
    const current = {
      temperature: 15,
      precipitationProbability: 80,
      precipitation: 3,
      models: {
        a: model(15, 90, 4), b: model(15, 70, 2), c: model(15, 10, 0),
        d: model(15, 60, 1), e: model(15, 5, 0),
      },
    };
    const r = computeAgreement(current);
    expect(r.kind).toBe('rain');
    expect(r.agree).toBe(3); // a, b, d
    expect(r.label).toContain('pioggia');
  });

  it('ritorna null senza modelli sufficienti (non inventa nulla)', () => {
    expect(computeAgreement({ temperature: 20, models: {} })).toBeNull();
    expect(computeAgreement({ temperature: 20, models: { a: model(20) } })).toBeNull();
    expect(computeAgreement(null)).toBeNull();
  });

  it('ignora modelli senza temperatura valida', () => {
    const current = {
      temperature: 10,
      models: { a: model(10), b: model(10), c: model(10), d: { temperature: null } },
    };
    const r = computeAgreement(current);
    expect(r.total).toBe(3); // d è escluso dal conteggio
  });
});

describe('describeDispersion', () => {
  it('traduce lo stdDev in livelli leggibili', () => {
    expect(describeDispersion(0.3).level).toBe('molto bassa');
    expect(describeDispersion(0.9).level).toBe('contenuta');
    expect(describeDispersion(1.8).level).toBe('media');
    expect(describeDispersion(3).level).toBe('elevata');
  });

  it('ritorna null se il dato manca', () => {
    expect(describeDispersion(undefined)).toBeNull();
    expect(describeDispersion(null)).toBeNull();
  });
});

describe('disagreementList', () => {
  it('mappa gli outlier già prodotti dal motore', () => {
    const current = { outliers: [{ modelName: 'NOAA GFS', diff: '+2.4', direction: 'sopra la media' }] };
    const list = disagreementList(current);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('NOAA GFS');
    expect(list[0].diff).toBe('+2.4');
  });

  it('lista vuota se non ci sono outlier', () => {
    expect(disagreementList({})).toEqual([]);
  });
});
