import { describe, it, expect } from 'vitest';
import { summarizeTerritorial } from './territorialSummary.js';
import { getSource } from '../sources/weatherSources.js';

const milan = { latitude: 45.46, longitude: 9.19, country_code: 'IT' };
const berlin = { latitude: 52.5, longitude: 13.4, country_code: 'DE' };
const newYork = { latitude: 40.71, longitude: -74.0, country_code: 'US' };

function weights(pairs) {
  return Object.fromEntries(pairs);
}

describe('summarizeTerritorial', () => {
  it('a Milano le fonti locali (Italia) sono le più pesate', () => {
    const sources = {
      italia_meteo_arpae_icon_2i: getSource('italia_meteo_arpae_icon_2i'),
      treb_meteo: getSource('treb_meteo'),
      aeronautica_militare: getSource('aeronautica_militare'),
      icon_d2: getSource('icon_d2'),
      ecmwf_ifs025: getSource('ecmwf_ifs025'),
      gfs_seamless: getSource('gfs_seamless'),
      jma_msm: getSource('jma_msm'),
    };
    const w = weights([
      ['italia_meteo_arpae_icon_2i', 0.19],
      ['aeronautica_militare', 0.10],
      ['treb_meteo', 0.09],
      ['icon_d2', 0.08],
      ['ecmwf_ifs025', 0.04],
      ['gfs_seamless', 0.02],
      ['jma_msm', 0.005],
    ]);
    const summary = summarizeTerritorial(w, sources, milan);
    expect(summary.homeCountry).toBe('IT');
    expect(summary.homeLabel).toBe('Italia');
    expect(summary.dominant).toBe('local');
    expect(summary.priorityLabel).toContain('Italia');
    expect(summary.tiers.local.count).toBe(3);
    expect(summary.tiers.local.avg).toBeGreaterThan(summary.tiers.continental.avg);
    expect(summary.tiers.continental.avg).toBeGreaterThan(summary.tiers.global.avg);
  });

  it('a Berlino il gruppo locale è quello tedesco/europeo', () => {
    const sources = {
      icon_d2: getSource('icon_d2'),
      iconeu: getSource('icon_eu'),
      italia_meteo_arpae_icon_2i: getSource('italia_meteo_arpae_icon_2i'),
      gfs_seamless: getSource('gfs_seamless'),
    };
    const w = weights([
      ['icon_d2', 0.20],
      ['iconeu', 0.15],
      ['italia_meteo_arpae_icon_2i', 0.03],
      ['gfs_seamless', 0.02],
    ]);
    const summary = summarizeTerritorial(w, sources, berlin);
    expect(summary.homeLabel).toBe('Germania');
    expect(summary.dominant).toBe('local');
    expect(summary.priorityLabel).toContain('Germania');
  });

  it('a New York il gruppo locale è quello USA', () => {
    const sources = {
      gfs_hrrr: getSource('gfs_hrrr'),
      ncep_nbm_conus: getSource('ncep_nbm_conus'),
      icon_d2: getSource('icon_d2'),
      gfs_seamless: getSource('gfs_seamless'),
    };
    const w = weights([
      ['gfs_hrrr', 0.22],
      ['ncep_nbm_conus', 0.18],
      ['icon_d2', 0.02],
      ['gfs_seamless', 0.03],
    ]);
    const summary = summarizeTerritorial(w, sources, newYork);
    expect(summary.homeLabel).toBe('Stati Uniti');
    expect(summary.dominant).toBe('local');
  });

  it('senza pesi non lancia e ritorna struttura valida', () => {
    const summary = summarizeTerritorial({}, {}, milan);
    expect(summary.homeCountry).toBe('IT');
    expect(summary.tiers.local.count).toBe(0);
  });
});
