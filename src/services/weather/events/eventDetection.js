// Event detection: rileva automaticamente fenomeni significativi dall'ensemble
// finale e ne stima la priorita'. Quando piu' fonti concordano, la priorita'
// sale; quando segnala una sola fonte, il segnale resta ma con confidenza minore.

const STORM_CODES = [95, 96, 99];
const HAIL_CODES = [96, 99];
const SNOW_CODES = [71, 73, 75, 77, 85, 86];

const SEVERITY_RANK = { bassa: 1, moderata: 2, alta: 3, estrema: 4 };

function hourLabel(iso) {
  const m = typeof iso === 'string' ? iso.match(/T(\d{2}:\d{2})/) : null;
  return m ? m[1] : String(iso || '');
}

function countAgreement(rawSources, variable, index, predicate) {
  if (!rawSources) return null;
  let total = 0;
  let agree = 0;
  for (const source of Object.values(rawSources)) {
    const series = source?.values?.[variable];
    if (!Array.isArray(series) || !Number.isFinite(series[index])) continue;
    total += 1;
    if (predicate(series[index])) agree += 1;
  }
  if (total === 0) return null;
  return { agree, total, ratio: agree / total };
}

function makeEvent(type, severity, hour, details = {}) {
  return {
    id: `${type}_${hour?.time || ''}`,
    type,
    severity,
    when: hour?.time || null,
    hour: hour ? hourLabel(hour.time) : null,
    confidence: hour?.confidence ?? null,
    details,
  };
}

/**
 * @param {Array} hourly serie finale (con temperature, precipitation, weatherCode, windGusts, snowfall)
 * @param {{rawSources?:object, horizonHours?:number}} [options]
 */
export function detectWeatherEvents(hourly = [], options = {}) {
  const rawSources = options.rawSources || null;
  const horizon = Math.max(1, Math.min(options.horizonHours ?? 72, hourly.length));
  const slice = hourly.slice(0, horizon);
  const events = [];

  for (let i = 0; i < slice.length; i++) {
    const h = slice[i];

    if (STORM_CODES.includes(h.weatherCode)) {
      const hail = HAIL_CODES.includes(h.weatherCode);
      const agreement = countAgreement(rawSources, 'weatherCode', i, (v) => STORM_CODES.includes(v));
      const many = (agreement?.ratio ?? 0) >= 0.4;
      events.push(makeEvent(
        hail ? 'hail' : 'storm',
        hail ? 'estrema' : many ? 'alta' : 'moderata',
        h,
        { agreement, cape: h.cape ?? null }
      ));
    }

    if ((h.windGusts ?? 0) >= 50) {
      const agreement = countAgreement(rawSources, 'windGusts', i, (v) => v >= 50);
      const extreme = (h.windGusts ?? 0) >= 80;
      events.push(makeEvent('strongWind', extreme ? 'estrema' : 'alta', h, { gust: h.windGusts, agreement }));
    }

    if (SNOW_CODES.includes(h.weatherCode) || (h.snowfall ?? 0) > 0.2) {
      const agreement = countAgreement(rawSources, 'snowfall', i, (v) => v > 0.2);
      events.push(makeEvent('snow', (h.snowfall ?? 0) > 1 ? 'alta' : 'moderata', h, { snowfall: h.snowfall, agreement }));
    }

    if ((h.temperature ?? 99) >= 35) {
      events.push(makeEvent('heat', (h.temperature ?? 0) >= 38 ? 'estrema' : 'alta', h, { temperature: h.temperature }));
    }
    if ((h.temperature ?? 99) <= 0) {
      events.push(makeEvent('frost', (h.temperature ?? 0) <= -5 ? 'alta' : 'moderata', h, { temperature: h.temperature }));
    }
    if ((h.temperature ?? 99) <= -10) {
      events.push(makeEvent('cold', 'estrema', h, { temperature: h.temperature }));
    }

    // Rapido cambiamento termico in 3 ore.
    const next = slice[i + 3];
    if (next && Number.isFinite(h.temperature) && Number.isFinite(next.temperature)) {
      const delta = next.temperature - h.temperature;
      if (Math.abs(delta) >= 6) {
        events.push(makeEvent('rapidChange', Math.abs(delta) >= 9 ? 'alta' : 'moderata', h, { delta: Math.round(delta * 10) / 10 }));
      }
    }
  }

  // Pioggia intensa su finestre consecutive.
  const rainEvent = detectHeavyRain(slice, rawSources);
  if (rainEvent) events.push(rainEvent);

  events.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return dedupe(events).slice(0, 8);
}

function detectHeavyRain(slice, rawSources) {
  let best = null;
  for (let i = 0; i < slice.length; i++) {
    let sum = 0;
    for (let k = i; k < Math.min(i + 6, slice.length); k++) sum += slice[k].precipitation || 0;
    if (sum >= 15 && (!best || sum > best.sum)) {
      best = { sum, index: i, hour: slice[i] };
    }
  }
  if (!best) {
    const peak = slice.find((h) => (h.precipitation || 0) >= 4);
    if (!peak) return null;
    const agreement = countAgreement(rawSources, 'precipitation', slice.indexOf(peak), (v) => v >= 4);
    return makeEvent('heavyRain', 'moderata', peak, { peakMm: peak.precipitation, agreement });
  }
  const agreement = countAgreement(rawSources, 'precipitation', best.index, (v) => v >= 2);
  return makeEvent('heavyRain', best.sum >= 30 ? 'estrema' : 'alta', best.hour, { sum6h: Math.round(best.sum * 10) / 10, agreement });
}

function dedupe(events) {
  const seen = new Set();
  const out = [];
  for (const e of events) {
    const key = `${e.type}_${String(e.when).slice(0, 13)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}
