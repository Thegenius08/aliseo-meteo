// ForecastAdapter: traduce l'output del ForecastOrchestrator in UN UNICO formato
// compatibile con i componenti UI esistenti.
//
// Regola d'oro: la UI non sa (e non deve sapere) quale motore ha prodotto i dati.
// Il formato di ritorno coincide con quello storico di processMultiModelPayload
// ({ current, hourly, daily, raw, minutely15 }) + il campo `engine`.
//
// Se l'advanced non e' disponibile o incompleto, si restituisce il legacy INTATTO.

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function pick(primary, fallback) {
  return isNum(primary) ? primary : fallback;
}
const clampPct = (v) => (isNum(v) ? Math.min(100, Math.max(0, v)) : v);
const nonNeg = (v) => (isNum(v) ? Math.max(0, v) : v);
function sanitizeHour(h) {
  if (!h || typeof h !== 'object') return h;
  const out = { ...h };
  for (const k of ['precipitation', 'windSpeed', 'windGusts', 'snowfall', 'rain', 'showers']) {
    if (k in out) out[k] = nonNeg(out[k]);
  }
  for (const k of ['precipitationProbability', 'cloudCover', 'confidence']) {
    if (k in out) out[k] = clampPct(out[k]);
  }
  return out;
}
function sanitizeDaily(d) {
  if (!d || typeof d !== 'object') return d;
  let { tempMax, tempMin } = d;
  if (isNum(tempMax) && isNum(tempMin) && tempMax < tempMin) { const t = tempMax; tempMax = tempMin; tempMin = t; }
  return { ...d, tempMax, tempMin,
    precipitationSum: nonNeg(d.precipitationSum),
    precipitationProbabilityMax: isNum(d.precipitationProbabilityMax) ? Math.round(clampPct(d.precipitationProbabilityMax)) : d.precipitationProbabilityMax,
    windSpeedMax: nonNeg(d.windSpeedMax), snowfallSum: nonNeg(d.snowfallSum),
    rainSum: nonNeg(d.rainSum), showersSum: nonNeg(d.showersSum),
    cloudCover: clampPct(d.cloudCover) };
}

function round1(n) {
  return isNum(n) ? Math.round(n * 10) / 10 : n;
}

function round2(n) {
  return isNum(n) ? Math.round(n * 100) / 100 : n;
}

function dayKey(time) {
  return typeof time === 'string' ? time.slice(0, 10) : '';
}

function mostSevereCode(hrs) {
  let best = null;
  for (const h of hrs) {
    if (!isNum(h.weatherCode)) continue;
    if (best === null || h.weatherCode > best) best = h.weatherCode;
  }
  return best; // null se nessuna ora ha un codice: niente sereno inventato
}

/** Oggetto `confidence` nella stessa forma usata da ConsensusGauge/Sheets. */
export function confidenceDescriptor(score, sourceCount = 0) {
  const s = Number.isFinite(score) ? Math.min(100, Math.max(0, Math.round(score))) : 0;
  if (!Number.isFinite(score) || s === 0) {
    return { score: 0, label: 'Dato non disponibile', description: 'Accordo non calcolabile: dati insufficienti.', color: 'text-slate-400', badgeBg: 'bg-slate-500/20 border-slate-500/30 text-slate-300', level: 'unknown' };
  }
  if (s >= 90) {
    return {
      score: s,
      label: 'Alta',
      description: `Accordo elevato tra le ${sourceCount || 'molte'} fonti: previsione solida.`,
      color: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300',
      level: 'high',
    };
  }
  if (s >= 80) {
    return {
      score: s,
      label: 'Alta',
      description: `Forte concordanza tra le ${sourceCount || 'molte'} fonti.`,
      color: 'text-sky-400',
      badgeBg: 'bg-sky-500/20 border-sky-500/30 text-sky-300',
      level: 'high-medium',
    };
  }
  if (s >= 65) {
    return {
      score: s,
      label: 'Media',
      description: 'Piccole divergenze tra i modelli: previsione usabile ma ricontrolla i dettagli.',
      color: 'text-amber-400',
      badgeBg: 'bg-amber-500/20 border-amber-500/30 text-amber-300',
      level: 'medium',
    };
  }
  return {
    score: s,
    label: 'Bassa',
    description: 'Situazione incerta: i modelli divergono, prendi il trend con cautela.',
    color: 'text-rose-400',
    badgeBg: 'bg-rose-500/20 border-rose-500/30 text-rose-300',
    level: 'low',
  };
}

function buildDaily(baseDaily, hourly) {
  const byDate = new Map();
  for (const h of hourly) {
    const key = dayKey(h.time);
    if (!key) continue;
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(h);
  }
  const legacyByDate = new Map();
  for (const d of baseDaily || []) {
    const key = dayKey(d?.time);
    if (key && !legacyByDate.has(key)) legacyByDate.set(key, d);
  }
  const dates = [...new Set([...legacyByDate.keys(), ...byDate.keys()])].sort();
  const out = [];
  for (const date of dates) {
    const hrs = byDate.get(date) || [];
    const legacy = legacyByDate.get(date) || {};
    if (hrs.length === 0) { out.push(sanitizeDaily({ ...legacy })); continue; }
    const temps = hrs.map((h) => h.temperature).filter(isNum);
    const precipVals = hrs.map((h) => h.precipitation).filter(isNum).map((v) => Math.max(0, v));
    const snowVals = hrs.map((h) => h.snowfall).filter(isNum).map((v) => Math.max(0, v));
    const probVals = hrs.map((h) => h.precipitationProbability).filter(isNum).map((v) => Math.min(100, Math.max(0, v)));
    const windVals = hrs.map((h) => h.windSpeed).filter(isNum).map((v) => Math.max(0, v));
    // Giorno parziale (<20 ore con dato): gli aggregati legacy completi vincono
    // sulle somme ricalcolate; il ricalcolo si usa solo se legacy manca.
    const partial = hrs.length < 20;
    const useLegacyAgg = partial && isNum(legacy.precipitationSum);
    const precip = useLegacyAgg ? legacy.precipitationSum
      : (precipVals.length ? precipVals.reduce((s, v) => s + v, 0) : (isNum(legacy.precipitationSum) ? legacy.precipitationSum : null));
    const snow = partial && isNum(legacy.snowfallSum) ? legacy.snowfallSum
      : (snowVals.length ? snowVals.reduce((s, v) => s + v, 0) : (isNum(legacy.snowfallSum) ? legacy.snowfallSum : null));
    const probMax = probVals.length ? Math.max(...probVals) : (isNum(legacy.precipitationProbabilityMax) ? legacy.precipitationProbabilityMax : null);
    const windMax = windVals.length ? Math.max(...windVals) : (isNum(legacy.windSpeedMax) ? legacy.windSpeedMax : null);
    let maxT = temps.length ? Math.max(...temps) : (isNum(legacy.tempMax) ? legacy.tempMax : null);
    let minT = temps.length ? Math.min(...temps) : (isNum(legacy.tempMin) ? legacy.tempMin : null);
    if (isNum(maxT) && isNum(minT) && maxT < minT) { const t = maxT; maxT = minT; minT = t; }
    const cloudVals = hrs.map((h) => h.cloudCover).filter(isNum).map((v) => Math.min(100, Math.max(0, v)));
    const cloudAvg = cloudVals.length
      ? Math.round(cloudVals.reduce((s, v) => s + v, 0) / cloudVals.length)
      : (isNum(legacy.cloudCover) ? Math.min(100, Math.max(0, legacy.cloudCover)) : null);
    const wetHours = hrs.filter((h) => (isNum(h.precipitation) && h.precipitation >= 0.1) || (isNum(h.snowfall) && h.snowfall >= 0.1));
    const precipitationWindow = wetHours.length
      ? { start: wetHours[0].time, end: wetHours[wetHours.length - 1].time, hours: wetHours.length }
      : (legacy.precipitationWindow ?? null);
    out.push(sanitizeDaily({
      ...legacy,
      time: legacy.time || `${date}T00:00`,
      tempMax: round1(maxT),
      tempMin: round1(minT),
      tempMaxBound: legacy.tempMaxBound ?? round1(maxT),
      tempMinBound: legacy.tempMinBound ?? round1(minT),
      maxTempStdDev: legacy.maxTempStdDev ?? null,
      minTempStdDev: legacy.minTempStdDev ?? null,
      precipitationSum: precip === null ? null : round1(Math.max(0, precip)),
      precipitationProbabilityMax: probMax === null ? null : Math.round(Math.min(100, Math.max(0, probMax))),
      cloudCover: cloudAvg,
      precipitationWindow,
      windSpeedMax: windMax === null ? null : round1(Math.max(0, windMax)),
      snowfallSum: snow === null ? null : round2(Math.max(0, snow)),
      weatherCode: mostSevereCode(hrs) ?? legacy.weatherCode ?? null,
      engine: 'advanced',
    }));
  }
  return out.sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/**
 * @param {object} input
 * @param {object} input.consensus previsione legacy gia' processata (o null)
 * @param {object} input.advanced  output di AdvancedEnsembleForecastEngine (o null)
 * @returns {object} previsione unificata compatibile con la UI
 */
export function adaptForecast(input = {}) {
  const { consensus = null, advanced = null, raw = null, minutely15 = null, advancedFallback = null } = input;
  const base = consensus || { current: {}, hourly: [], daily: [], raw };

  if (!advanced || !Array.isArray(advanced.hourly) || advanced.hourly.length === 0) {
    return {
      ...base,
      raw: raw ?? base.raw,
      ...(minutely15 ? { minutely15 } : {}),
      engine: 'legacy',
      ...(advancedFallback ? { advancedFallback } : {}),
    };
  }

  const queues = new Map();
  for (const ah of advanced.hourly) {
    if (!queues.has(ah.time)) queues.set(ah.time, []);
    queues.get(ah.time).push(ah);
  }
  const takeAdvanced = (time) => {
    const q = queues.get(time);
    return q && q.length ? q.shift() : null;
  };
  const baseHourly = Array.isArray(base.hourly) ? base.hourly : [];
  const hourly = baseHourly.map((h) => {
    const a = takeAdvanced(h.time);
    if (!a) return sanitizeHour(h);
    return sanitizeHour({
      ...h,
      temperature: pick(a.temperature, h.temperature),
      apparentTemperature: pick(a.apparentTemperature, h.apparentTemperature),
      relativeHumidity: pick(a.relativeHumidity, h.relativeHumidity),
      precipitation: pick(a.precipitation, h.precipitation),
      precipitationProbability: pick(a.precipitationProbability, h.precipitationProbability),
      windSpeed: pick(a.windSpeed, h.windSpeed),
      windGusts: pick(a.windGusts, h.windGusts),
      windDirection: pick(a.windDirection, h.windDirection),
      cloudCover: pick(a.cloudCover, h.cloudCover),
      visibility: pick(a.visibility, h.visibility),
      pressureMsl: pick(a.pressureMsl, h.pressureMsl),
      snowfall: pick(a.snowfall, h.snowfall),
      cape: pick(a.cape, h.cape),
      freezingLevel: pick(a.freezingLevel, h.freezingLevel),
      uvIndex: pick(a.uvIndex, h.uvIndex),
      weatherCode: pick(a.weatherCode, h.weatherCode),
      // Confidence PER ORA dal motore avanzato (0..100).
      confidence: isNum(a.confidence) ? a.confidence : h.confidence,
      engine: 'advanced',
      ...(a.layers ? { advanced: { layers: a.layers } } : {}),
    });
  });

  // Ore advanced senza corrispondente legacy (per time+occorrenza).
  for (const q of queues.values()) {
    for (const ah of q) hourly.push(sanitizeHour({ ...ah, engine: 'advanced' }));
  }
  hourly.sort((a, b) => String(a.time).localeCompare(String(b.time)));

  const baseCurrent = base.current || {};
  // "Adesso" = ora valida piu' vicina al momento della richiesta (non la prima riga).
  // Il motore espone nowIndex in diagnostics (advancedEnsembleEngine); il
  // fallback su advanced.nowIndex copre eventuali payload legacy/test.
  const rawNowIndex = Number.isInteger(advanced.diagnostics?.nowIndex)
    ? advanced.diagnostics.nowIndex
    : advanced.nowIndex;
  const nowIndex = Number.isInteger(rawNowIndex)
    ? Math.min(Math.max(rawNowIndex, 0), advanced.hourly.length - 1)
    : 0;
  const a0 = advanced.hourly[nowIndex] || {};
  // Stesso conteggio unico della UI: fonti usate, non il pool disponibile.
  const diag = advanced.diagnostics || {};
  const sourceCount = [diag.audit?.used, diag.sourcesUsed, diag.sourcesAvailable]
    .find((n) => typeof n === 'number' && n > 0) ?? 0;

  const current = {
    ...baseCurrent,
    temperature: pick(a0.temperature, baseCurrent.temperature),
    apparentTemperature: pick(a0.apparentTemperature, baseCurrent.apparentTemperature),
    humidity: pick(a0.relativeHumidity, baseCurrent.humidity),
    precipitation: nonNeg(pick(a0.precipitation, baseCurrent.precipitation)),
    precipitationProbability: clampPct(pick(a0.precipitationProbability, baseCurrent.precipitationProbability)),
    windSpeed: nonNeg(pick(a0.windSpeed, baseCurrent.windSpeed)),
    windGusts: nonNeg(pick(a0.windGusts, baseCurrent.windGusts)),
    windDirection: pick(a0.windDirection, baseCurrent.windDirection),
    cloudCover: clampPct(pick(a0.cloudCover, baseCurrent.cloudCover)),
    visibility: pick(a0.visibility, baseCurrent.visibility),
    pressureMsl: pick(a0.pressureMsl, baseCurrent.pressureMsl),
    surfacePressure: baseCurrent.surfacePressure ?? a0.pressureMsl,
    weatherCode: pick(a0.weatherCode, baseCurrent.weatherCode),
    cape: pick(a0.cape, baseCurrent.cape),
    freezingLevel: pick(a0.freezingLevel, baseCurrent.freezingLevel),
    confidence: confidenceDescriptor(advanced.confidence?.score, sourceCount),
    forecastConfidence: advanced.confidence?.score ?? null,
    time: a0.time ?? baseCurrent.time ?? null,
    forecastValidTime: a0.time ?? null,
    requestTime: advanced.diagnostics?.timestamps?.requestTime ?? null,
    currentObservationTime: advanced.diagnostics?.timestamps?.currentObservationTime ?? null,
  };

  const daily = buildDaily(base.daily, hourly);

  return {
    ...base,
    raw: raw ?? base.raw,
    current,
    hourly,
    daily,
    ...(minutely15 ? { minutely15 } : {}),
    engine: 'advanced',
    advanced,
    forecastConfidence: advanced.confidence?.score ?? null,
    confidenceFactors: advanced.confidence?.factors || null,
  };
}
