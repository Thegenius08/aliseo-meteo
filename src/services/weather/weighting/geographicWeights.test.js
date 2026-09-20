import { describe, it, expect } from 'vitest';
import { geographicWeight, coverageAffinity, distanceKm, describeGeographicWeight } from './geographicWeights.js';
import { REGIONS, getSource } from '../sources/weatherSources.js';

const globalSource = { coverage: REGIONS.global, resolution: 25 };
const italySource = { coverage: REGIONS.italy, resolution: 2 };
const germanySource = { coverage: REGIONS.central_europe, resolution: 7 };

describe('geographicWeights', () => {
  it('le fonti globali hanno peso 1 ovunque', () => {
    expect(geographicWeight(globalSource, 45.4, 9.1)).toBe(1);
    expect(geographicWeight(globalSource, 40.7, -74)).toBe(1);
  });

  it('boost per la regione ottimale', () => {
    expect(geographicWeight(italySource, 45.4, 9.1)).toBeGreaterThan(1.05);
  });

  it('il peso e\' CONTINUO e cala con la distanza (nessuna regola binaria)', () => {
    const milan = geographicWeight(italySource, 45.4, 9.1);
    const zurich = geographicWeight(italySource, 47.4, 8.5);
    const berlin = geographicWeight(italySource, 52.5, 13.4);
    const newYork = geographicWeight(italySource, 40.7, -74);
    expect(milan).toBeGreaterThan(zurich);
    expect(zurich).toBeGreaterThan(berlin);
    expect(berlin).toBeGreaterThan(newYork);
    expect(newYork).toBeLessThan(0.05);
  });

  it('sorgenti tedesche forti in Germania, deboli in Sicilia', () => {
    expect(geographicWeight(germanySource, 52.5, 13.4)).toBeGreaterThan(geographicWeight(germanySource, 37.5, 15.0));
  });

  it('coverageAffinity e distanza sono coerenti', () => {
    expect(coverageAffinity(REGIONS.italy, 45, 9)).toBe(1);
    expect(coverageAffinity(REGIONS.italy, 60, 9)).toBeLessThan(1);
    expect(distanceKm(45, 9, 45, 9)).toBe(0);
    expect(distanceKm(45, 9, 46, 9)).toBeGreaterThan(100);
  });

  it('describeGeographicWeight produce etichette utili', () => {
    expect(describeGeographicWeight(italySource, 45, 9)).toBe('regione ottimale');
    expect(describeGeographicWeight(italySource, 40.7, -74)).toBe('fuori copertura');
  });
});

describe('registry coverage', () => {
  it('le fonti italiane hanno copertura bbox italiana', () => {
    expect(getSource('italia_meteo_arpae_icon_2i').coverage.name).toBe('italy');
  });
});
