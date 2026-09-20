import { describe, it, expect } from 'vitest';
import { territorialWeight, territorialTier, homeCountry, describeTerritorialWeight, TERRITORIAL_TIERS } from './geographicWeights.js';
import { getSource } from '../sources/weatherSources.js';

const milan = { latitude: 45.46, longitude: 9.19, country_code: 'IT' };
const berlin = { latitude: 52.5, longitude: 13.4, country_code: 'DE' };
const newYork = { latitude: 40.71, longitude: -74.0, country_code: 'US' };

describe('homeCountry', () => {
  it('usa il country_code quando presente, altrimenti deduce dal bbox', () => {
    expect(homeCountry(milan)).toBe('IT');
    expect(homeCountry(berlin)).toBe('DE');
    expect(homeCountry({ latitude: 45.46, longitude: 9.19 })).toBe('IT');
    expect(homeCountry({ latitude: 52.5, longitude: 13.4 })).toBe('DE');
  });
});

describe('territorialWeight (utente a Milano)', () => {
  it('italiane > europee > globali > regioni lontane', () => {
    const it = territorialWeight(getSource('italia_meteo_arpae_icon_2i'), milan);
    const it3b = territorialWeight(getSource('treb_meteo'), milan);
    const de = territorialWeight(getSource('icon_d2'), milan);
    const eu = territorialWeight(getSource('ecmwf_ifs025'), milan);
    const glob = territorialWeight(getSource('gfs_seamless'), milan);
    const remote = territorialWeight(getSource('jma_msm'), milan);

    expect(it).toBe(TERRITORIAL_TIERS.local);
    expect(it3b).toBe(TERRITORIAL_TIERS.local);
    expect(de).toBe(TERRITORIAL_TIERS.continental);
    expect(eu).toBe(TERRITORIAL_TIERS.continental);
    expect(glob).toBe(TERRITORIAL_TIERS.global);
    expect(remote).toBe(TERRITORIAL_TIERS.remote);

    expect(it).toBeGreaterThan(de);
    expect(de).toBeGreaterThan(glob);
    expect(glob).toBeGreaterThan(remote);
  });
});

describe('territorialWeight (utente a Berlino / New York)', () => {
  it('a Berlino le fonti tedesche battono quelle italiane', () => {
    expect(territorialWeight(getSource('icon_d2'), berlin)).toBe(TERRITORIAL_TIERS.local);
    expect(territorialWeight(getSource('italia_meteo_arpae_icon_2i'), berlin)).toBe(TERRITORIAL_TIERS.continental);
    expect(territorialTier(getSource('icon_d2'), berlin)).toBe('local');
  });

  it('a New York i modelli USA battono quelli europei/globali', () => {
    expect(territorialWeight(getSource('gfs_hrrr'), newYork)).toBe(TERRITORIAL_TIERS.local);
    expect(territorialWeight(getSource('gem_regional'), newYork)).toBe(TERRITORIAL_TIERS.continental);
    expect(territorialWeight(getSource('ecmwf_ifs025'), newYork)).toBe(TERRITORIAL_TIERS.global);
  });
});

describe('configurabilità e descrizione', () => {
  it('le priorità sono ordinate e configurabili', () => {
    expect(TERRITORIAL_TIERS.local).toBeGreaterThan(TERRITORIAL_TIERS.continental);
    expect(TERRITORIAL_TIERS.continental).toBeGreaterThan(TERRITORIAL_TIERS.global);
    expect(TERRITORIAL_TIERS.global).toBeGreaterThan(TERRITORIAL_TIERS.remote);
  });

  it('describeTerritorialWeight produce etichette utili', () => {
    expect(describeTerritorialWeight(getSource('italia_meteo_arpae_icon_2i'), milan)).toBe('stessa nazione');
    expect(describeTerritorialWeight(getSource('icon_d2'), milan)).toBe('stesso continente');
    expect(describeTerritorialWeight(getSource('jma_msm'), milan)).toBe('regione lontana');
  });
});
