// AdvancedEnsembleForecastEngine.
//
// Pipeline:
//   sources QC -> pesatura dinamica (geo/risoluzione/skill/var/orizzonte)
//   -> ensemble ponderato (media/mediana/percentili/spread)
//   -> outlier anomaly scoring
//   -> bias correction osservativa
//   -> micro-calibrazione JEV (opzionale, ultimo livello)
//   -> previsione finale + confidence + eventi
//
// Ogni valore conserva i livelli intermedi (ensembleRaw, ensembleWeighted,
// biasCorrected, jevCorrection, finalForecast) per capire cosa ha modificato il
// risultato. Il motore e' deterministico e degrada senza JEV.

import {
  weightedStats,
  pointsFromSources,
  agreementFromMad,
  robustPrecipitationValue,
} from '../ensemble/ensembleEngine.js';
import { detectOutliers, outlierWeightAdjustments } from '../ensemble/outlierDetection.js';
import { computeVariableWeights, independenceFactor } from '../weighting/dynamicWeights.js';
import { horizonBucket } from '../weighting/temporalWeights.js';
import { estimateObservationBias } from '../observations/observationCorrection.js';
import { computeConfidence } from '../confidence/confidenceEngine.js';
import { detectWeatherEvents } from '../events/eventDetection.js';
import { calibrateWithJev } from '../jev/jevCalibrator.js';
import { deriveRadarSignal, radarTopSignal } from '../radar/radarSignal.js';
import { satelliteSummary } from '../satellite/satelliteProvider.js';
import { estimateCurrentState } from '../current/currentStateEstimator.js';
import { classifyRegime, regimeStability } from '../regime/regimeClassifier.js';
import { calibratePrecipitationStep } from '../calibration/precipitationCalibration.js';
import { buildSourceAudit } from '../audit/sourceAudit.js';
import { summarizeTerritorial } from '../weighting/territorialSummary.js';
import { coverageAffinity } from '../weighting/geographicWeights.js';
import { nearestIndex, freshnessScore } from '../normalization/temporalAlignment.js';
import { VARIABLES, WEATHER_SOURCES } from '../sources/weatherSources.js';

const OUTPUT_VARIABLES = [
  VARIABLES.TEMPERATURE,
  VARIABLES.APPARENT_TEMPERATURE,
  VARIABLES.HUMIDITY,
  VARIABLES.PRECIPITATION,
  VARIABLES.PRECIPITATION_PROBABILITY,
  VARIABLES.WIND_SPEED,
  VARIABLES.WIND_GUSTS,
  VARIABLES.WIND_DIRECTION,
  VARIABLES.CLOUD_COVER,
  VARIABLES.VISIBILITY,
  VARIABLES.PRESSURE,
  VARIABLES.SNOWFALL,
  VARIABLES.CAPE,
  VARIABLES.FREEZING_LEVEL,
  VARIABLES.UV_INDEX,
  VARIABLES.WEATHER_CODE,
];

const REPRESENTATIVE_HOURS = { now: 2, short: 12, medium: 48, long: 120, extended: 200 };

// Variabili a cui si applica la bias correction osservativa.
const BIAS_VARIABLES = new Set([
  VARIABLES.TEMPERATURE, VARIABLES.APPARENT_TEMPERATURE, VARIABLES.HUMIDITY,
  VARIABLES.PRECIPITATION, VARIABLES.PRESSURE, VARIABLES.WIND_SPEED,
  VARIABLES.WIND_GUSTS, VARIABLES.CLOUD_COVER,
]);

const SPREAD_SCALE = {
  [VARIABLES.TEMPERATURE]: 3,
  [VARIABLES.PRECIPITATION]: 4,
  [VARIABLES.PRECIPITATION_PROBABILITY]: 25,
  [VARIABLES.WIND_SPEED]: 8,
  [VARIABLES.WIND_GUSTS]: 10,
  [VARIABLES.PRESSURE]: 4,
  [VARIABLES.CLOUD_COVER]: 25,
  [VARIABLES.HUMIDITY]: 12,
};

function isFiniteNum(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function meanOf(points) {
  const vals = points.map((p) => p.value).filter(Number.isFinite);
  if (vals.length === 0) return null;
  return Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 1000) / 1000;
}

function weightedMode(points) {
  const votes = {};
  for (const p of points) {
    if (!Number.isFinite(p.value)) continue;
    votes[p.value] = (votes[p.value] || 0) + p.weight;
  }
  let best = null;
  let bestW = -1;
  for (const [value, w] of Object.entries(votes)) {
    if (w > bestW) { bestW = w; best = Number(value); }
  }
  return best;
}

function circularMean(points) {
  let sin = 0;
  let cos = 0;
  for (const p of points) {
    if (!Number.isFinite(p.value)) continue;
    const rad = (p.value * Math.PI) / 180;
    sin += Math.sin(rad) * p.weight;
    cos += Math.cos(rad) * p.weight;
  }
  if (sin === 0 && cos === 0) return null;
  let deg = (Math.atan2(sin, cos) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg);
}

function weightedReliability(sources, weights) {
  let sum = 0;
  let wsum = 0;
  for (const [id, w] of Object.entries(weights || {})) {
    const src = sources[id];
    // L'affidabilita' effettiva sconta l'indipendenza: le fonti DERIVATE da
    // componenti gia' presenti non devono gonfiare la confidence.
    const rel = (src?.reliability ?? 0.7) * independenceFactor(src, sources);
    sum += rel * w;
    wsum += w;
  }
  return wsum > 0 ? sum / wsum : 0.6;
}

function observationAgreementFromBias(applied) {
  const biases = Object.values(applied || {}).map((b) => Math.abs(b.bias));
  if (biases.length === 0) return null;
  const avg = biases.reduce((s, b) => s + b, 0) / biases.length;
  return Math.max(0, Math.min(1, Math.exp(-avg / 3)));
}

/**
 * @param {object} input
 * @param {object} input.sources fonti gia' passate dal quality control
 * @param {string[]} input.times
 * @param {object} input.location {latitude, longitude}
 */
export async function runAdvancedEnsemble(input = {}) {
  const {
    sources = {},
    times = [],
    location = null,
    horizonHours = 72,
    observations = {},
    flags = {},
    skill = null,
    jevTransport,
    jevCache,
    jevBreaker,
    requestedSources = [],
    derivedIds = [],
    requestTime = null,
    lastCalibrationAt = null,
    now = () => Date.now(),
  } = input;

  const length = Math.max(0, Math.min(times.length, horizonHours));
  const buckets = Object.keys(REPRESENTATIVE_HOURS);

  // Il nowcast e' a 15': NON entra nell'ensemble orario (sarebbe indicizzato
  // come se fosse orario, spostando temperatura/precipitazioni). Resta fonte
  // di stato corrente, radar e calibrazione. I modelli NWP orari restano.
  const seriesSources = {};
  for (const [id, source] of Object.entries(sources)) {
    if (source?.timeStepMinutes && source.timeStepMinutes !== 60) continue;
    seriesSources[id] = source;
  }

  // --- Allineamento temporale: usa l'ora CORRENTE, non la prima riga ---
  const requestDate = requestTime ? new Date(requestTime) : new Date(now());
  const nowIndex = requestTime ? nearestIndex(times, location?.timezone, requestDate) : 0;
  const forecastValidTime = times[nowIndex] ?? times[0] ?? null;
  // Senza requestTime non penalizziamo la freschezza (nessun istante di riferimento noto).
  const dataFreshness = requestTime ? freshnessScore(forecastValidTime, location?.timezone, requestDate) : 1;

  // Pesi per i bucket temporali REALMENTE usati dagli indici 0..length-1
  // (evita di calcolare i bucket long/extended quando l'orizzonte non li tocca).
  const lastBucket = horizonBucket(Math.max(0, length - 1));
  const neededBuckets = buckets.slice(0, buckets.indexOf(lastBucket) + 1);
  const weightsByBucket = {};
  for (const bucket of neededBuckets) {
    const byVariable = {};
    for (const variable of OUTPUT_VARIABLES) {
      byVariable[variable] = computeVariableWeights({
        sources, variable, location, horizonHours: REPRESENTATIVE_HOURS[bucket], skill,
      });
    }
    weightsByBucket[bucket] = byVariable;
  }
  const weightsAt = (index, variable) => {
    const bucket = horizonBucket(index);
    return weightsByBucket[bucket]?.[variable]?.weights || {};
  };

  const series = {};
  const outlierDiag = {};
  for (const variable of OUTPUT_VARIABLES) {
    const arr = new Array(length);
    for (let i = 0; i < length; i++) {
      const weights = weightsAt(i, variable);
      const points = pointsFromSources(seriesSources, variable, i, weights);
      let stats = weightedStats(points);
      if (stats) stats.rawMean = meanOf(points);

      if (stats && (variable === VARIABLES.TEMPERATURE || variable === VARIABLES.PRECIPITATION)) {
        const detection = detectOutliers(points);
        const adjustments = outlierWeightAdjustments(detection);
        const hasAdjust = Object.keys(adjustments).length > 0;
        if (hasAdjust) {
          const adjusted = points.map((p) => ({ ...p, weight: p.weight * (adjustments[p.sourceId] ?? 1) }));
          stats = weightedStats(adjusted);
          stats.rawMean = meanOf(points);
        }
        // Diagnostica outlier riferita all'ORA CORRENTE (nowIndex), non a index 0.
        if (i === nowIndex) outlierDiag[variable] = detection;
      }
      arr[i] = stats;
    }
    series[variable] = arr;
  }

  // --- Radar/nowcast (usato da stato corrente, calibrazione e JEV) ---
  const radar = flags.ENABLE_RADAR_CORRECTION === false
    ? { available: false, signal: 'disabled' }
    : deriveRadarSignal(sources.nowcast_minutely15);

  // --- Bias correction osservativa (solo osservazioni reali) ---
  const ensembleAt0 = {};
  for (const variable of OUTPUT_VARIABLES) ensembleAt0[variable] = series[variable]?.[nowIndex] || null;
  const { biasModel, applied: obsApplied } = flags.ENABLE_OBSERVATION_CORRECTION === false
    ? { biasModel: null, applied: {} }
    : estimateObservationBias(observations, ensembleAt0);

  // --- Stato corrente REALE + regime meteo ---
  const currentState = estimateCurrentState({
    observations,
    nowcastSource: sources.nowcast_minutely15 || null,
    radarSignal: radar,
    ensembleAt0,
  });
  const regime = classifyRegime({
    currentState,
    forecast0: {
      temperature: ensembleAt0.temperature?.median ?? null,
      precipitation: ensembleAt0.precipitation?.median ?? null,
      precipitationProbability: ensembleAt0.precipitationProbability?.median ?? null,
      cloudCover: ensembleAt0.cloudCover?.median ?? null,
      windGusts: ensembleAt0.windGusts?.median ?? null,
      snowfall: ensembleAt0.snowfall?.median ?? null,
      visibility: ensembleAt0.visibility?.median ?? null,
      weatherCode: weightedMode(pointsFromSources(seriesSources, VARIABLES.WEATHER_CODE, nowIndex, weightsAt(nowIndex, VARIABLES.WEATHER_CODE))),
    },
  });
  const stability = regimeStability(regime);

  // --- Accordo modelli robusto (MAD robusta: ignora gli outlier) ---
  const temp0 = series[VARIABLES.TEMPERATURE]?.[nowIndex] || null;
  const modelAgreement = temp0 ? agreementFromMad(temp0, SPREAD_SCALE[VARIABLES.TEMPERATURE]) : null;
  const tempWeights = weightsAt(nowIndex, VARIABLES.TEMPERATURE);
  const dryAgreement = currentState.dryScore;
  // Calcolati una sola volta (identici nella confidence iniziale e finale).
  const tempReliability = weightedReliability(sources, tempWeights);
  const obsAgreement = observationAgreementFromBias(obsApplied);

  const preConfidence = computeConfidence({
    modelAgreement,
    sourceReliability: tempReliability,
    observationAgreement: obsAgreement,
    regionalSkill: tempReliability,
    dataFreshness,
    ensembleSpread: modelAgreement,
    radarAgreement: radar.available ? 0.7 : null,
    regimeStability: stability,
    dryAgreement,
    horizonHours: Math.max(6, length),
  });

  // --- Micro-calibrazione JEV: saltata sui casi semplici e stabili ---
  const simpleStable = regime === 'CLEAR_STABLE' && (currentState.dryScore ?? 0) >= 0.75;
  const hasAnomaly = (outlierDiag[VARIABLES.TEMPERATURE]?.outliers?.length || 0) > 0;
  const divergence = temp0?.spread ?? 0;
  const jevWanted = flags.ENABLE_JEV !== false && flags.ENABLE_JEV_MICRO_CALIBRATION !== false && !simpleStable;

  const precipProb0 = series[VARIABLES.PRECIPITATION_PROBABILITY]?.[nowIndex]?.median
    ?? series[VARIABLES.PRECIPITATION_PROBABILITY]?.[nowIndex]?.mean ?? null;
  const topSignals = [];
  const radarSignal = radarTopSignal(radar);
  if (radarSignal) topSignals.push(radarSignal);
  if (modelAgreement !== null) {
    topSignals.push({
      type: 'ensemble',
      signal: modelAgreement >= 0.7 ? 'high_agreement' : modelAgreement <= 0.4 ? 'low_agreement' : 'partial_agreement',
    });
  }
  const jev = await calibrateWithJev(
    { forecastTime: times[nowIndex] || null },
    {
      enabled: jevWanted,
      transport: jevTransport,
      cache: jevCache,
      breaker: jevBreaker,
      location,
      horizonHours: 6,
      confidence: preConfidence.score / 100,
      divergence,
      anomaly: hasAnomaly,
      observationBias: obsApplied,
      lastCalibrationAt,
      now,
      ensemble: {
        temperature: temp0,
        precipitationProbability: precipProb0,
        precipitation: series[VARIABLES.PRECIPITATION]?.[nowIndex]?.median ?? null,
        wind: series[VARIABLES.WIND_SPEED]?.[nowIndex]?.median ?? null,
        windGusts: series[VARIABLES.WIND_GUSTS]?.[nowIndex]?.median ?? null,
      },
      topSignals,
    }
  );
  const corrections = jev.corrections || {};
  const jevReason = !jevWanted
    ? (simpleStable ? 'skipped_simple_stable' : jev.reason)
    : jev.reason;

  // --- Previsione finale con i livelli intermedi ---
  const layer = (variable, index, correction = 0) => {
    const stats = series[variable]?.[index];
    if (!stats) return { ensembleRaw: null, ensembleWeighted: null, biasCorrected: null, jevCorrection: null, finalForecast: null };
    // Precipitazioni: aggregazione ROBUSTA (media sensibile agli outlier).
    const ensembleWeighted = variable === VARIABLES.PRECIPITATION
      ? (robustPrecipitationValue(stats) ?? stats.mean)
      : stats.mean;
    const bias = biasModel && BIAS_VARIABLES.has(variable) ? biasModel.bias(variable) : 0;
    const biasCorrected = isFiniteNum(ensembleWeighted) ? round(ensembleWeighted + bias) : null;
    const jevCorrection = isFiniteNum(biasCorrected) ? correction : 0;
    const finalForecast = isFiniteNum(biasCorrected) ? round(biasCorrected + jevCorrection) : null;
    return {
      ensembleRaw: stats.rawMean ?? null,
      ensembleWeighted: round(ensembleWeighted),
      biasCorrected,
      jevCorrection: round(jevCorrection),
      finalForecast,
      percentile: { p10: stats.p10, p25: stats.p25, p50: stats.p50, p75: stats.p75, p90: stats.p90 },
      spread: stats.spread,
      iqr: stats.iqr,
      count: stats.count,
    };
  };

  const precipitationDebug = [];
  const hourly = [];
  for (let i = 0; i < length; i++) {
    const temperature = layer(VARIABLES.TEMPERATURE, i, corrections.temperatureCorrection || 0);
    const precip = layer(VARIABLES.PRECIPITATION, i, corrections.precipitationCorrection || 0);
    const wind = layer(VARIABLES.WIND_SPEED, i, corrections.windCorrection || 0);
    const cape = series[VARIABLES.CAPE]?.[i]?.median ?? null;

    // Probabilita' di pioggia calibrata con le evidenze reali (non media cieca).
    // Orizzonte REALE dalla prospettiva di adesso (lead time), non indice assoluto.
    const precipCal = calibratePrecipitationStep({
      probabilityStats: series[VARIABLES.PRECIPITATION_PROBABILITY]?.[i] || null,
      amountStats: series[VARIABLES.PRECIPITATION]?.[i] || null,
      currentState,
      regime,
      horizonHours: Math.max(0, i - nowIndex),
      cape,
    });
    precipitationDebug.push(precipCal);

    // Confidence PER ORA: accordo reale all'istante (temp + prob. pioggia) +
    // orizzonte REALE (lead time) + evidenze disponibili a quell'ora.
    const tempStatsH = series[VARIABLES.TEMPERATURE]?.[i] || null;
    const ppStatsH = series[VARIABLES.PRECIPITATION_PROBABILITY]?.[i] || null;
    const agParts = [];
    const tempAg = tempStatsH ? agreementFromMad(tempStatsH, SPREAD_SCALE[VARIABLES.TEMPERATURE]) : null;
    const ppAg = ppStatsH ? agreementFromMad(ppStatsH, SPREAD_SCALE[VARIABLES.PRECIPITATION_PROBABILITY]) : null;
    if (tempAg !== null) agParts.push(tempAg);
    if (ppAg !== null) agParts.push(ppAg);
    const hourAgreement = agParts.length ? agParts.reduce((s, v) => s + v, 0) / agParts.length : null;
    const hourConf = computeConfidence({
      modelAgreement: hourAgreement,
      sourceReliability: tempReliability,
      observationAgreement: obsAgreement,
      regionalSkill: tempReliability,
      dataFreshness,
      ensembleSpread: hourAgreement,
      radarAgreement: i === nowIndex && radar.available ? 0.7 : null,
      regimeStability: stability,
      dryAgreement: i === nowIndex ? dryAgreement : null,
      jevCalibration: i === nowIndex && jev.applied ? 0.85 : null,
      horizonHours: Math.max(1, i - nowIndex),
    }).score;

    hourly.push({
      time: times[i],
      temperature: temperature.finalForecast,
      apparentTemperature: layer(VARIABLES.APPARENT_TEMPERATURE, i).finalForecast,
      relativeHumidity: layer(VARIABLES.HUMIDITY, i).finalForecast,
      precipitation: precip.finalForecast,
      precipitationProbability: precipCal.finalProbability,
      windSpeed: wind.finalForecast,
      windGusts: layer(VARIABLES.WIND_GUSTS, i).finalForecast,
      windDirection: circularMean(pointsFromSources(seriesSources, VARIABLES.WIND_DIRECTION, i, weightsAt(i, VARIABLES.WIND_DIRECTION))),
      cloudCover: layer(VARIABLES.CLOUD_COVER, i).finalForecast,
      visibility: layer(VARIABLES.VISIBILITY, i).finalForecast,
      pressureMsl: layer(VARIABLES.PRESSURE, i).finalForecast,
      snowfall: layer(VARIABLES.SNOWFALL, i).finalForecast,
      cape: layer(VARIABLES.CAPE, i).finalForecast,
      freezingLevel: layer(VARIABLES.FREEZING_LEVEL, i).finalForecast,
      uvIndex: layer(VARIABLES.UV_INDEX, i).finalForecast,
      weatherCode: weightedMode(pointsFromSources(seriesSources, VARIABLES.WEATHER_CODE, i, weightsAt(i, VARIABLES.WEATHER_CODE))),
      confidence: hourConf,
      layers: {
        temperature,
        precipitation: precip,
        windSpeed: wind,
        precipitationProbability: precipCal,
      },
    });
  }

  // --- Confidence finale (include regime, evidenze e aggiustamento JEV) ---
  const finalConfidence = computeConfidence({
    modelAgreement,
    sourceReliability: tempReliability,
    observationAgreement: obsAgreement,
    regionalSkill: tempReliability,
    dataFreshness,
    ensembleSpread: modelAgreement,
    radarAgreement: radar.available ? 0.7 : null,
    regimeStability: stability,
    dryAgreement,
    jevCalibration: jev.applied ? 0.85 : null,
    horizonHours: Math.max(6, length),
  });
  const confidenceScore = Math.max(0, Math.min(100,
    Math.round(finalConfidence.score + (corrections.confidenceAdjustment || 0) * 100)
  ));

  const events = detectWeatherEvents(hourly, { rawSources: sources, horizonHours: Math.min(length, 72) });

  const sourcesAvailable = Object.values(sources).filter((s) => s.hasAny).length;
  const sourcesUsed = Object.keys(tempWeights).length;

  // --- Contributi reali alla temperatura (chi ha spostato il valore) ---
  const tempPoints = pointsFromSources(seriesSources, VARIABLES.TEMPERATURE, nowIndex, tempWeights);
  const tempMean = temp0?.mean ?? 0;
  const contributions = {};
  for (const p of tempPoints) contributions[p.sourceId] = round(p.weight * (p.value - tempMean));

  // --- Fonti ELEGGIBILI per questa posizione (indipendenti dai dati ricevuti) ---
  const eligibleIds = new Set();
  for (const source of WEATHER_SOURCES) {
    if (source.coverage?.type === 'global' || !Number.isFinite(location?.latitude)) {
      eligibleIds.add(source.id);
    } else if (coverageAffinity(source.coverage, location.latitude, location.longitude, 600) > 0.05) {
      eligibleIds.add(source.id);
    }
  }

  // --- REAL SOURCE AUDIT (ciclo di vita completo + invarianti) ---
  const audit = buildSourceAudit({
    eligibleIds,
    requested: requestedSources,
    derivedIds,
    sources,
    weightsByVariable: { temperature: tempWeights },
    contributions,
    reasonById: weightsByBucket.short?.[VARIABLES.TEMPERATURE]?.reasonById || {},
  });

  // --- Riepilogo territoriale per la UI del Forecast Confidence ---
  const territorial = summarizeTerritorial(tempWeights, sources, location);

  return {
    engine: 'advanced',
    times: times.slice(0, length),
    hourly,
    confidence: { score: confidenceScore, factors: finalConfidence.factors, horizonFactor: finalConfidence.horizonFactor },
    events,
    diagnostics: {
      sourcesAvailable,
      sourcesUsed,
      modelCount: sourcesAvailable,
      topWeights: weightsByBucket.short?.[VARIABLES.TEMPERATURE]?.top || [],
      weightReasons: weightsByBucket.short?.[VARIABLES.TEMPERATURE]?.reasonById || {},
      outliers: outlierDiag[VARIABLES.TEMPERATURE]?.outliers || [],
      regimes: outlierDiag[VARIABLES.TEMPERATURE]?.regimes || [],
      observationBias: biasModel ? biasModel.snapshot() : {},
      preConfidence: preConfidence.score,
      nowIndex,
      timestamps: {
        requestTime: requestDate.toISOString(),
        forecastValidTime,
        modelRunTime: null, // Open-Meteo forecast API non espone il run time
        currentObservationTime: observations?.time ?? null,
      },
      freshness: dataFreshness,
      eligibleSources: audit.eligible,
      sourceLifecycle: {
        configured: audit.configured,
        eligible: audit.eligible,
        requested: audit.requested,
        successful: audit.successful,
        valid: audit.valid,
        used: audit.used,
        failed: audit.failed,
        excluded: audit.excluded,
        invariantViolated: audit.invariantViolated,
      },
      byCategory: audit.byCategory,
      regime,
      regimeStability: stability,
      modelAgreement,
      dryAgreement,
      // Accuracy storica reale: presente solo se esistono abbastanza verifiche.
      // Non viene mai inventata: qui resta null finche' non ci sono dati reali.
      historicalAccuracy: input.historicalAccuracy ?? null,
      currentState,
      radar,
      satellite: satelliteSummary(),
      precipitationDebug: precipitationDebug.slice(0, 12),
      precipitationDebug0: precipitationDebug[0] || null,
      audit,
      territorial,
      jev: {
        applied: jev.applied,
        skipped: !jevWanted,
        source: jev.source,
        reason: jevReason,
        httpStatus: jev.httpStatus ?? null,
        cache: jev.cache ?? null,
        latencyMs: jev.latencyMs ?? null,
        corrections: jev.corrections || null,
        usage: jev.usage || null,
      },
      spread: temp0?.spread ?? null,
      mad: temp0?.mad ?? null,
    },
  };
}

function round(n) {
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : n;
}
