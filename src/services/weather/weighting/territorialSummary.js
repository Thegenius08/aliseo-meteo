// Riepilogo TERRITORIALE dei pesi, per la UI del Forecast Confidence.
//
// Dice, in modo comprensibile, quale gruppo territoriale pesa di più:
// a Milano/località italiane → le fonti locali/italiane; all'estero → le fonti
// di quel territorio (o i modelli globali). Usa i pesi REALI del forecast.

import { territorialTier, homeCountry } from './geographicWeights.js';

const COUNTRY_LABELS = {
  IT: 'Italia', FR: 'Francia', DE: 'Germania', GB: 'Regno Unito', IE: 'Irlanda',
  ES: 'Spagna', PT: 'Portogallo', CH: 'Svizzera', AT: 'Austria', NL: 'Paesi Bassi',
  BE: 'Belgio', DK: 'Danimarca', NO: 'Norvegia', SE: 'Svezia', FI: 'Finlandia',
  PL: 'Polonia', CZ: 'Rep. Ceca', GR: 'Grecia', US: 'Stati Uniti', CA: 'Canada',
  MX: 'Messico', JP: 'Giappone', KR: 'Corea del Sud', CN: 'Cina', AU: 'Australia',
  NZ: 'Nuova Zelanda', EU: 'Europa', GLOBAL: 'Mondo',
};

const TIER_LABELS = {
  local: 'locali',
  near: 'vicine',
  continental: 'continentali',
  global: 'globali',
  remote: 'di altre regioni',
};

const EMPTY_TIER = () => ({ weight: 0, count: 0 });

export function countryLabel(code) {
  return COUNTRY_LABELS[code] || code || 'Mondo';
}

/**
 * @param {Record<string, number>} weights pesi normalizzati (es. temperatura)
 * @param {Record<string, object>} sources sorgenti (per provider/coverage)
 * @param {object} location { latitude, longitude, country_code }
 */
export function summarizeTerritorial(weights, sources, location) {
  const tiers = {
    local: EMPTY_TIER(),
    near: EMPTY_TIER(),
    continental: EMPTY_TIER(),
    global: EMPTY_TIER(),
    remote: EMPTY_TIER(),
  };

  let total = 0;
  for (const [id, weight] of Object.entries(weights || {})) {
    if (!(weight > 0)) continue;
    const tier = territorialTier(sources?.[id] || { id }, location);
    const bucket = tiers[tier] || tiers.remote;
    bucket.weight += weight;
    bucket.count += 1;
    total += weight;
  }

  const tiersSummary = {};
  let dominant = 'global';
  let bestAvg = -1;
  let localTop = null;
  for (const [tier, bucket] of Object.entries(tiers)) {
    const share = total > 0 ? Math.round((bucket.weight / total) * 1000) / 1000 : 0;
    const avg = bucket.count > 0 ? Math.round((bucket.weight / bucket.count) * 10000) / 10000 : 0;
    tiersSummary[tier] = { weight: Math.round(bucket.weight * 10000) / 10000, count: bucket.count, share, avg };
    if (bucket.count > 0 && avg > bestAvg) {
      bestAvg = avg;
      dominant = tier;
    }
    if (tier === 'local' && bucket.count > 0) localTop = tiersSummary[tier];
  }

  const home = homeCountry(location);
  const dominantLabel = TIER_LABELS[dominant] || dominant;
  const localShare = tiersSummary.local.share;

  return {
    homeCountry: home,
    homeLabel: countryLabel(home),
    dominant,
    dominantLabel,
    priorityLabel: dominant === 'local'
      ? `le fonti locali (${countryLabel(home)}) hanno il peso maggiore`
      : `le fonti ${dominantLabel} hanno il peso maggiore`,
    tiers: tiersSummary,
    localShare,
    topLocalShare: localTop ? localTop.avg : 0,
    totalWeight: Math.round(total * 10000) / 10000,
  };
}
