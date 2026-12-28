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
  const s = Number.isFinite(score) ? Math.round(score) : 0;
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

  const out = [];
  for (const [date, hrs] of byDate) {
    const legacy = (baseDaily || []).find((d) => dayKey(d.time) === date) || {};
    const temps = hrs.map((h) => h.temperature).filter(isNum);
    // Somme/max solo se almeno un'ora ha il dato: oltre orizzonte -> null.
    const precipVals = hrs.map((h) => h.precipitation).filter(isNum);
    const precip = precipVals.length ? precipVals.reduce((s, v) => s + v, 0) : null;
    const snowVals = hrs.map((h) => h.snowfall).filter(isNum);
    const snow = snowVals.length ? snowVals.reduce((s, v) => s + v, 0) : null;
    const probVals = hrs.map((h) => h.precipitationProbability).filter(isNum);
    const probMax = probVals.length ? Math.max(...probVals) : null;
    const windVals = hrs.map((h) => h.windSpeed).filter(isNum);
    const windMax = windVals.length ? Math.max(...windVals) : null;
    const maxT = temps.length ? Math.max(...temps) : legacy.tempMax;
    const minT = temps.length ? Math.min(...temps) : legacy.tempMin;
    // Copertura nuvolosa media della giornata (per la classificazione canonica).
    const cloudVals = hrs.map((h) => h.cloudCover).filter(isNum);
    const cloudAvg = cloudVals.length
      ? Math.round(cloudVals.reduce((s, v) => s + v, 0) / cloudVals.length)
      : (isNum(legacy.cloudCover) ? legacy.cloudCover : null);
    // Fascia oraria con precipitazione (per non dichiarare "simultaneo" ciò che
    // avviene in momenti diversi: l'etichetta oraria resta esplicita).
    const wetHours = hrs.filter((h) => (isNum(h.precipitation) && h.precipitation >= 0.1) || (isNum(h.snowfall) && h.snowfall >= 0.1));
    const precipitationWindow = wetHours.length
      ? { start: wetHours[0].time, end: wetHours[wetHours.length - 1].time, hours: wetHours.length }
      : null;

    out.push({
      ...legacy,
      time: legacy.time || `${date}T00:00`,
      tempMax: round1(maxT),
      tempMin: round1(minT),
      tempMaxBound: legacy.tempMaxBound ?? round1(maxT),
      tempMinBound: legacy.tempMinBound ?? round1(minT),
      maxTempStdDev: legacy.maxTempStdDev ?? 0,
      minTempStdDev: legacy.minTempStdDev ?? 0,
      precipitationSum: precip === null ? null : round1(precip),
      precipitationProbabilityMax: probMax === null ? null : Math.round(probMax),
      cloudCover: cloudAvg,
      precipitationWindow,
      windSpeedMax: windMax === null ? null : round1(windMax),
      snowfallSum: snow === null ? null : round2(snow),
      weatherCode: mostSevereCode(hrs),
      engine: 'advanced',
    });
  }
  return out;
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

  const byTime = new Map(advanced.hourly.map((h) => [h.time, h]));
  const baseHourly = Array.isArray(base.hourly) ? base.hourly : [];
  const hourly = baseHourly.map((h, i) => {
    const a = byTime.get(h.time) || advanced.hourly[i];
    if (!a) return h;
    return {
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
    };
  });

  // Eventuali ore extra prodotte dall'advanced ma non presenti nel legacy.
  if (advanced.hourly.length > baseHourly.length) {
    for (let i = baseHourly.length; i < advanced.hourly.length; i++) {
      hourly.push({ ...advanced.hourly[i], engine: 'advanced' });
    }
  }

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
  const a0 = advanced.hourly[nowIndex] || byTime.get(baseCurrent.time) || advanced.hourly[0] || {};
  // Stesso conteggio unico della UI: fonti usate, non il pool disponibile.
  const diag = advanced.diagnostics || {};
  const sourceCount = [diag.audit?.used, diag.sourcesUsed, diag.sourcesAvailable]
    .find((n) => typeof n === 'number' && n > 0) ?? 0;

  const current = {
    ...baseCurrent,
    temperature: pick(a0.temperature, baseCurrent.temperature),
    apparentTemperature: pick(a0.apparentTemperature, baseCurrent.apparentTemperature),
    humidity: pick(a0.relativeHumidity, baseCurrent.humidity),
    precipitation: pick(a0.precipitation, baseCurrent.precipitation),
    precipitationProbability: pick(a0.precipitationProbability, baseCurrent.precipitationProbability),
    windSpeed: pick(a0.windSpeed, baseCurrent.windSpeed),
    windGusts: pick(a0.windGusts, baseCurrent.windGusts),
    windDirection: pick(a0.windDirection, baseCurrent.windDirection),
    cloudCover: pick(a0.cloudCover, baseCurrent.cloudCover),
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
