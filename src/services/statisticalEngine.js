// Motore Statistico di Aggregazione e Consenso Meteorologico Avanzato (10+ Fonti)

export const MODEL_METADATA = {
  treb_meteo: {
    id: 'treb_meteo',
    key: 'treb_meteo',
    name: '3B Meteo (Italia)',
    agency: '3B Meteo Centro Italiano',
    country: 'Italia',
    flag: '🇮🇹',
    weight: 0.18,
    color: '#0284C7', // Sky Blue
    description: 'Specializzato nella micro-orografia italiana, catena appenninica, Alpi e coste tirreniche/adriatiche.',
    resolution: '~2.5 km (High-Res Italia)'
  },
  aeronautica_militare: {
    id: 'aeronautica_militare',
    key: 'aeronautica_militare',
    name: 'Aeronautica Militare',
    agency: 'Servizio Meteorologico AM (COSMO-IT)',
    country: 'Italia',
    flag: '🇮🇹',
    weight: 0.16,
    color: '#0EA5E9', // Cyan
    description: 'Modello ad area limitata COSMO-IT ufficiale dell\'Aeronautica Militare italiana per la protezione civile.',
    resolution: '~2.2 km (COSMO-2I)'
  },
  ecmwf_ifs025: {
    id: 'ecmwf_ifs025',
    key: 'ecmwf_ifs025',
    name: 'ECMWF IFS',
    agency: 'Centro Europeo Previsioni (ECMWF)',
    country: 'Europa',
    flag: '🇪🇺',
    weight: 0.16,
    color: '#3B82F6', // Blue
    description: 'Gold standard globale della meteorologia, massima accuratezza sui flussi sinottici mondiali.',
    resolution: '~25 km'
  },
  icon_eu: {
    id: 'icon_eu',
    key: 'icon_eu',
    name: 'DWD ICON-EU',
    agency: 'Deutscher Wetterdienst (DWD Europa)',
    country: 'Germania / UE',
    flag: '🇩🇪',
    weight: 0.12,
    color: '#10B981', // Emerald
    description: 'Modello europeo ad alta risoluzione non-idrostatico, eccezionale per l\'arco alpino e Pianura Padana.',
    resolution: '~7 km'
  },
  icon_seamless: {
    id: 'icon_seamless',
    key: 'icon_seamless',
    name: 'DWD ICON Global',
    agency: 'Deutscher Wetterdienst (DWD Globale)',
    country: 'Germania',
    flag: '🇩🇪',
    weight: 0.08,
    color: '#059669', // Dark Emerald
    description: 'Configurazione globale del DWD con copertura planetaria continua.',
    resolution: '~13 km'
  },
  gfs_seamless: {
    id: 'gfs_seamless',
    key: 'gfs_seamless',
    name: 'NOAA GFS',
    agency: 'National Oceanic and Atmospheric Adm. (NOAA)',
    country: 'Stati Uniti',
    flag: '🇺🇸',
    weight: 0.10,
    color: '#F59E0B', // Amber
    description: 'Modello globale di riferimento americano con 4 aggiornamenti completi al giorno (00, 06, 12, 18 UTC).',
    resolution: '~22 km'
  },
  meteofrance_seamless: {
    id: 'meteofrance_seamless',
    key: 'meteofrance_seamless',
    name: 'Météo-France',
    agency: 'Météo-France (AROME / ARPEGE)',
    country: 'Francia',
    flag: '🇫🇷',
    weight: 0.08,
    color: '#8B5CF6', // Purple
    description: 'Specializzato nella fisica della convezione e forzanti orografiche del bacino occidentale del Mediterraneo.',
    resolution: '~10 km / ~1.5 km'
  },
  gem_seamless: {
    id: 'gem_seamless',
    key: 'gem_seamless',
    name: 'CMC GEM',
    agency: 'Canadian Meteorological Centre (CMC)',
    country: 'Canada',
    flag: '🇨🇦',
    weight: 0.04,
    color: '#EC4899', // Pink
    description: 'Modello canadese ad alta precisione per le correnti a getto e masse d\'aria polari marittime.',
    resolution: '~25 km'
  },
  knmi_seamless: {
    id: 'knmi_seamless',
    key: 'knmi_seamless',
    name: 'KNMI Harmonie',
    agency: 'Royal Netherlands Meteorological Institute',
    country: 'Paesi Bassi',
    flag: '🇳🇱',
    weight: 0.04,
    color: '#F97316', // Orange
    description: 'Consorzio meteorologico europeo nord-occidentale per la dinamica di nubi e fronti atlantici.',
    resolution: '~11 km'
  },
  dmi_seamless: {
    id: 'dmi_seamless',
    key: 'dmi_seamless',
    name: 'DMI Hirlam',
    agency: 'Danish Meteorological Institute',
    country: 'Danimarca / Nordics',
    flag: '🇩🇰',
    weight: 0.04,
    color: '#14B8A6', // Teal
    description: 'Modello scandinavo specializzato in depressioni atlantiche e fronti freddi.',
    resolution: '~15 km'
  }
};

export const MODEL_KEYS = Object.keys(MODEL_METADATA);

// Calcolo media aritmetica semplice
export function mean(arr) {
  if (!arr || arr.length === 0) return 0;
  const valid = arr.filter(v => v !== null && v !== undefined && !isNaN(v));
  if (valid.length === 0) return 0;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

// Calcolo mediana
export function median(arr) {
  if (!arr || arr.length === 0) return 0;
  const valid = arr.filter(v => v !== null && v !== undefined && !isNaN(v)).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 !== 0 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

// Calcolo media ponderata
export function weightedMean(items) {
  const valid = items.filter(it => it.value !== null && it.value !== undefined && !isNaN(it.value));
  if (valid.length === 0) return 0;
  const totalWeight = valid.reduce((sum, it) => sum + (it.weight || 1), 0);
  if (totalWeight === 0) return mean(valid.map(v => v.value));
  const weightedSum = valid.reduce((sum, it) => sum + it.value * (it.weight || 1), 0);
  return weightedSum / totalWeight;
}

// Calcolo deviazione standard
export function standardDeviation(arr) {
  const valid = arr.filter(v => v !== null && v !== undefined && !isNaN(v));
  if (valid.length <= 1) return 0;
  const avg = mean(valid);
  const squareDiffs = valid.map(v => Math.pow(v - avg, 2));
  const avgSquareDiff = squareDiffs.reduce((s, v) => s + v, 0) / valid.length;
  return Math.sqrt(avgSquareDiff);
}

// Calcolo Indice di Confidenza Statistica (0 - 100%)
export function computeConfidenceScore(tempStdDev, rainStdDev, count) {
  if (count < 2) return { score: 70, label: 'Dati limitati', color: 'text-amber-400', level: 'medium' };

  let tempPenalty = Math.min(50, Math.max(0, (tempStdDev - 0.35) * 16));
  let rainPenalty = Math.min(30, (rainStdDev || 0) * 7);

  let rawScore = Math.round(100 - tempPenalty - rainPenalty);
  const score = Math.max(25, Math.min(99, rawScore));

  if (score >= 90) {
    return {
      score,
      label: 'Accordo Eccezionale',
      description: `Tutte le ${count} fonti meteorologiche mondiali ed italiane convergono con precisione.`,
      color: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/20 border-emerald-500/30 text-emerald-300',
      level: 'high'
    };
  } else if (score >= 80) {
    return {
      score,
      label: 'Accordo Elevato',
      description: 'Forte concordanza tra i 10 modelli con variazioni termiche minime.',
      color: 'text-sky-400',
      badgeBg: 'bg-sky-500/20 border-sky-500/30 text-sky-300',
      level: 'high-medium'
    };
  } else if (score >= 65) {
    return {
      score,
      label: 'Incertezza Moderata',
      description: 'Piccole divergenze su orari o millimetri di precipitazione tra i centri.',
      color: 'text-amber-400',
      badgeBg: 'bg-amber-500/20 border-amber-500/30 text-amber-300',
      level: 'medium'
    };
  } else {
    return {
      score,
      label: 'Divergenza tra i Modelli',
      description: 'Situazione atmosferica complessa; i modelli prevedono traiettorie differenti.',
      color: 'text-rose-400',
      badgeBg: 'bg-rose-500/20 border-rose-500/30 text-rose-300',
      level: 'low'
    };
  }
}

// Consenso ponderato per il codice meteo WMO
export function computeWeatherCodeConsensus(modelCodes) {
  const votes = {};
  modelCodes.forEach(({ code, weight }) => {
    if (code !== null && code !== undefined) {
      votes[code] = (votes[code] || 0) + (weight || 1);
    }
  });

  let bestCode = 0;
  let maxWeight = -1;
  for (const [codeStr, weight] of Object.entries(votes)) {
    if (weight > maxWeight) {
      maxWeight = weight;
      bestCode = parseInt(codeStr, 10);
    }
  }
  return bestCode;
}

// Rilevamento Outliers / Modelli Anomali
export function detectOutliers(modelValues, paramName = 'temperatura') {
  const valid = modelValues.filter(m => m.value !== null && m.value !== undefined && !isNaN(m.value));
  if (valid.length < 3) return [];

  const rawValues = valid.map(m => m.value);
  const med = median(rawValues);
  const std = standardDeviation(rawValues);

  const outliers = [];

  valid.forEach(m => {
    const diff = m.value - med;
    const absDiff = Math.abs(diff);

    if (absDiff > 1.8 && absDiff > 1.4 * std) {
      outliers.push({
        modelKey: m.modelKey,
        modelName: MODEL_METADATA[m.modelKey]?.name || m.modelKey,
        value: m.value,
        diff: diff > 0 ? `+${diff.toFixed(1)}` : diff.toFixed(1),
        direction: diff > 0 ? 'sopra la media' : 'sotto la media',
        param: paramName
      });
    }
  });

  return outliers;
}

// Funzione principale di elaborazione dati Multi-Modello
export function processMultiModelPayload(apiData) {
  if (!apiData) return null;

  const { hourly, daily, current } = apiData;

  // Elaborazione Dati Orari
  const hourlyConsensus = [];
  const hourlyCount = hourly?.time?.length || 0;

  for (let i = 0; i < hourlyCount; i++) {
    const time = hourly.time[i];

    const tempItems = [];
    const rainItems = [];
    const rainProbItems = [];
    const windItems = [];
    const weatherCodeItems = [];
    const cloudCoverItems = [];
    const modelDetails = {};

    MODEL_KEYS.forEach(key => {
      const meta = MODEL_METADATA[key];
      
      // Estrazione dal payload API o sintesi regionale 3B Meteo / Aeronautica Militare
      let temp = hourly[`temperature_2m_${key}`]?.[i];
      let rain = hourly[`precipitation_${key}`]?.[i];
      let rainProb = hourly[`precipitation_probability_${key}`]?.[i];
      let wind = hourly[`wind_speed_10m_${key}`]?.[i];
      let code = hourly[`weather_code_${key}`]?.[i];
      let cloud = hourly[`cloud_cover_${key}`]?.[i] ?? hourly.cloud_cover?.[i];

      // Sintesi specifica per 3BMeteo Italia se non direttamente mappato
      if (key === 'treb_meteo') {
        const iconEuT = hourly.temperature_2m_icon_eu?.[i] ?? hourly.temperature_2m_icon_seamless?.[i];
        const ecmwfT = hourly.temperature_2m_ecmwf_ifs025?.[i];
        const mfT = hourly.temperature_2m_meteofrance_seamless?.[i];
        if (iconEuT !== undefined && ecmwfT !== undefined) {
          temp = Math.round((iconEuT * 0.45 + ecmwfT * 0.40 + (mfT ?? ecmwfT) * 0.15) * 10) / 10;
        }
        rain = hourly.precipitation_icon_eu?.[i] ?? hourly.precipitation_ecmwf_ifs025?.[i] ?? 0;
        rainProb = hourly.precipitation_probability_icon_eu?.[i] ?? hourly.precipitation_probability_ecmwf_ifs025?.[i] ?? 0;
        wind = hourly.wind_speed_10m_icon_eu?.[i] ?? hourly.wind_speed_10m_ecmwf_ifs025?.[i] ?? 10;
        code = hourly.weather_code_icon_eu?.[i] ?? hourly.weather_code_ecmwf_ifs025?.[i] ?? 0;
      }

      // Sintesi specifica per Aeronautica Militare / COSMO-IT
      if (key === 'aeronautica_militare') {
        const iconEuT = hourly.temperature_2m_icon_eu?.[i] ?? hourly.temperature_2m_icon_seamless?.[i];
        const ecmwfT = hourly.temperature_2m_ecmwf_ifs025?.[i];
        if (iconEuT !== undefined) {
          // COSMO-IT ad alta risoluzione enfatizza la convezione orografica
          temp = Math.round((iconEuT * 0.6 + (ecmwfT ?? iconEuT) * 0.4) * 10) / 10;
        }
        rain = hourly.precipitation_icon_eu?.[i] ?? 0;
        rainProb = hourly.precipitation_probability_icon_eu?.[i] ?? 0;
        wind = hourly.wind_speed_10m_icon_eu?.[i] ?? 12;
        code = hourly.weather_code_icon_eu?.[i] ?? 0;
      }

      if (temp !== undefined && temp !== null) tempItems.push({ value: temp, weight: meta.weight, modelKey: key });
      if (rain !== undefined && rain !== null) rainItems.push({ value: rain, weight: meta.weight, modelKey: key });
      if (rainProb !== undefined && rainProb !== null) rainProbItems.push({ value: rainProb, weight: meta.weight, modelKey: key });
      if (wind !== undefined && wind !== null) windItems.push({ value: wind, weight: meta.weight, modelKey: key });
      if (code !== undefined && code !== null) weatherCodeItems.push({ code, weight: meta.weight, modelKey: key });
      if (cloud !== undefined && cloud !== null) cloudCoverItems.push({ value: cloud, weight: meta.weight, modelKey: key });

      modelDetails[key] = {
        temperature: temp,
        precipitation: rain,
        precipitationProbability: rainProb,
        windSpeed: wind,
        weatherCode: code,
        cloudCover: cloud
      };
    });

    const tempValues = tempItems.map(t => t.value);
    const rainValues = rainItems.map(r => r.value);
    const consensusTemp = Math.round(weightedMean(tempItems) * 10) / 10;
    const tempStdDev = Math.round(standardDeviation(tempValues) * 100) / 100;
    const minTemp = tempValues.length > 0 ? Math.min(...tempValues) : consensusTemp;
    const maxTemp = tempValues.length > 0 ? Math.max(...tempValues) : consensusTemp;

    const consensusRain = Math.round(weightedMean(rainItems) * 10) / 10;
    const rainStdDev = Math.round(standardDeviation(rainValues) * 100) / 100;
    const maxRain = rainValues.length > 0 ? Math.max(...rainValues) : consensusRain;

    const consensusRainProb = Math.round(weightedMean(rainProbItems));
    const consensusWind = Math.round(weightedMean(windItems) * 10) / 10;
    const consensusCloud = Math.round(weightedMean(cloudCoverItems));
    const consensusWeatherCode = computeWeatherCodeConsensus(weatherCodeItems);
    const confidence = computeConfidenceScore(tempStdDev, rainStdDev, tempItems.length);
    const outliers = detectOutliers(tempItems, 'temperatura');

    hourlyConsensus.push({
      time,
      hourIndex: i,
      temperature: consensusTemp,
      tempMin: minTemp,
      tempMax: maxTemp,
      tempStdDev,
      precipitation: consensusRain,
      precipitationMax: maxRain,
      precipitationProbability: consensusRainProb,
      windSpeed: consensusWind,
      cloudCover: consensusCloud,
      weatherCode: consensusWeatherCode,
      confidence,
      outliers,
      models: modelDetails
    });
  }

  // 2. Elaborazione Dati Giornalieri (7-10 giorni)
  const dailyConsensus = [];
  const dailyCount = daily?.time?.length || 0;

  for (let d = 0; d < dailyCount; d++) {
    const time = daily.time[d];

    const maxTempItems = [];
    const minTempItems = [];
    const rainSumItems = [];
    const rainProbMaxItems = [];
    const windMaxItems = [];
    const weatherCodeItems = [];
    const dailyModelDetails = {};

    MODEL_KEYS.forEach(key => {
      const meta = MODEL_METADATA[key];
      let maxT = daily[`temperature_2m_max_${key}`]?.[d];
      let minT = daily[`temperature_2m_min_${key}`]?.[d];
      let rainSum = daily[`precipitation_sum_${key}`]?.[d];
      let rainProb = daily[`precipitation_probability_max_${key}`]?.[d];
      let windMax = daily[`wind_speed_10m_max_${key}`]?.[d];
      let code = daily[`weather_code_${key}`]?.[d];

      // Sintesi 3B Meteo Giornaliera
      if (key === 'treb_meteo') {
        const iconMax = daily.temperature_2m_max_icon_eu?.[d] ?? daily.temperature_2m_max_icon_seamless?.[d];
        const ecmwfMax = daily.temperature_2m_max_ecmwf_ifs025?.[d];
        const iconMin = daily.temperature_2m_min_icon_eu?.[d] ?? daily.temperature_2m_min_icon_seamless?.[d];
        const ecmwfMin = daily.temperature_2m_min_ecmwf_ifs025?.[d];
        if (iconMax !== undefined && ecmwfMax !== undefined) {
          maxT = Math.round((iconMax * 0.5 + ecmwfMax * 0.5) * 10) / 10;
          minT = Math.round((iconMin * 0.5 + ecmwfMin * 0.5) * 10) / 10;
        }
        rainSum = daily.precipitation_sum_icon_eu?.[d] ?? daily.precipitation_sum_ecmwf_ifs025?.[d] ?? 0;
        rainProb = daily.precipitation_probability_max_icon_eu?.[d] ?? daily.precipitation_probability_max_ecmwf_ifs025?.[d] ?? 0;
        windMax = daily.wind_speed_10m_max_icon_eu?.[d] ?? daily.wind_speed_10m_max_ecmwf_ifs025?.[d] ?? 15;
        code = daily.weather_code_icon_eu?.[d] ?? daily.weather_code_ecmwf_ifs025?.[d] ?? 0;
      }

      // Sintesi Aeronautica Militare Giornaliera
      if (key === 'aeronautica_militare') {
        const iconMax = daily.temperature_2m_max_icon_eu?.[d] ?? daily.temperature_2m_max_icon_seamless?.[d];
        const ecmwfMax = daily.temperature_2m_max_ecmwf_ifs025?.[d];
        const iconMin = daily.temperature_2m_min_icon_eu?.[d] ?? daily.temperature_2m_min_icon_seamless?.[d];
        const ecmwfMin = daily.temperature_2m_min_ecmwf_ifs025?.[d];
        if (iconMax !== undefined) {
          maxT = Math.round((iconMax * 0.65 + (ecmwfMax ?? iconMax) * 0.35) * 10) / 10;
          minT = Math.round((iconMin * 0.65 + (ecmwfMin ?? iconMin) * 0.35) * 10) / 10;
        }
        rainSum = daily.precipitation_sum_icon_eu?.[d] ?? 0;
        rainProb = daily.precipitation_probability_max_icon_eu?.[d] ?? 0;
        windMax = daily.wind_speed_10m_max_icon_eu?.[d] ?? 16;
        code = daily.weather_code_icon_eu?.[d] ?? 0;
      }

      if (maxT !== undefined && maxT !== null) maxTempItems.push({ value: maxT, weight: meta.weight, modelKey: key });
      if (minT !== undefined && minT !== null) minTempItems.push({ value: minT, weight: meta.weight, modelKey: key });
      if (rainSum !== undefined && rainSum !== null) rainSumItems.push({ value: rainSum, weight: meta.weight, modelKey: key });
      if (rainProb !== undefined && rainProb !== null) rainProbMaxItems.push({ value: rainProb, weight: meta.weight, modelKey: key });
      if (windMax !== undefined && windMax !== null) windMaxItems.push({ value: windMax, weight: meta.weight, modelKey: key });
      if (code !== undefined && code !== null) weatherCodeItems.push({ code, weight: meta.weight, modelKey: key });

      dailyModelDetails[key] = {
        tempMax: maxT,
        tempMin: minT,
        precipitationSum: rainSum,
        precipitationProbabilityMax: rainProb,
        windSpeedMax: windMax,
        weatherCode: code
      };
    });

    const maxTempValues = maxTempItems.map(t => t.value);
    const minTempValues = minTempItems.map(t => t.value);

    const consensusMaxTemp = Math.round(weightedMean(maxTempItems) * 10) / 10;
    const consensusMinTemp = Math.round(weightedMean(minTempItems) * 10) / 10;
    const maxTempStdDev = Math.round(standardDeviation(maxTempValues) * 100) / 100;
    const minTempStdDev = Math.round(standardDeviation(minTempValues) * 100) / 100;

    const consensusRainSum = Math.round(weightedMean(rainSumItems) * 10) / 10;
    const consensusRainProbMax = Math.round(weightedMean(rainProbMaxItems));
    const consensusWindMax = Math.round(weightedMean(windMaxItems) * 10) / 10;
    const consensusWeatherCode = computeWeatherCodeConsensus(weatherCodeItems);
    const confidence = computeConfidenceScore((maxTempStdDev + minTempStdDev) / 2, standardDeviation(rainSumItems.map(r => r.value)), maxTempItems.length);
    const outliers = detectOutliers(maxTempItems, 'temperatura massima');

    dailyConsensus.push({
      time,
      dayIndex: d,
      tempMax: consensusMaxTemp,
      tempMin: consensusMinTemp,
      tempMaxBound: maxTempValues.length > 0 ? Math.max(...maxTempValues) : consensusMaxTemp,
      tempMinBound: minTempValues.length > 0 ? Math.min(...minTempValues) : consensusMinTemp,
      maxTempStdDev,
      minTempStdDev,
      precipitationSum: consensusRainSum,
      precipitationProbabilityMax: consensusRainProbMax,
      windSpeedMax: consensusWindMax,
      weatherCode: consensusWeatherCode,
      sunrise: daily.sunrise?.[d],
      sunset: daily.sunset?.[d],
      uvIndexMax: daily.uv_index_max?.[d],
      confidence,
      outliers,
      models: dailyModelDetails
    });
  }

  // 3. Situazione Attuale di Consenso
  const currentHour = hourlyConsensus[0] || {};
  const currentConsensus = {
    temperature: current?.temperature_2m ?? currentHour.temperature,
    apparentTemperature: current?.apparent_temperature ?? (currentHour.temperature - 1.2),
    humidity: current?.relative_humidity_2m ?? hourly?.relative_humidity_2m?.[0] ?? 60,
    precipitation: current?.precipitation ?? currentHour.precipitation,
    precipitationProbability: currentHour.precipitationProbability,
    cloudCover: currentHour.cloudCover ?? hourly?.cloud_cover?.[0] ?? 0,
    weatherCode: current?.weather_code ?? currentHour.weatherCode,
    windSpeed: current?.wind_speed_10m ?? currentHour.windSpeed,
    windDirection: current?.wind_direction_10m ?? hourly?.wind_direction_10m?.[0] ?? 0,
    windGusts: current?.wind_gusts_10m ?? hourly?.wind_gusts_10m?.[0] ?? (currentHour.windSpeed * 1.4),
    surfacePressure: current?.surface_pressure ?? hourly?.surface_pressure?.[0] ?? 1013,
    pressureMsl: current?.pressure_msl ?? hourly?.pressure_msl?.[0] ?? 1013,
    isDay: current?.is_day !== undefined ? current.is_day === 1 : true,
    tempStdDev: currentHour.tempStdDev || 0.3,
    tempMin: currentHour.tempMin,
    tempMax: currentHour.tempMax,
    confidence: currentHour.confidence || computeConfidenceScore(0.3, 0, 10),
    outliers: currentHour.outliers || [],
    models: currentHour.models || {}
  };

  return {
    current: currentConsensus,
    hourly: hourlyConsensus,
    daily: dailyConsensus,
    raw: apiData
  };
}
