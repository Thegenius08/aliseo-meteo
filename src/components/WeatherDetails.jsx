import React from 'react';
import {
  Sun,
  Wind,
  Droplets,
  Gauge,
  Sparkles,
  Sunrise,
  Sunset
} from 'lucide-react';
import {
  formatWind,
  getWindDirection,
  getUVDescription,
  getAQIDescription,
  formatHour,
  formatTemp
} from '../utils/formatters';

export default function WeatherDetails({ current, daily = [], airQuality = null, unit = 'C', isDay = true }) {
  const todayDaily = daily?.[0] || {};
  // Il daily del consenso espone uvIndexMax (camelCase): leggere uv_index_max
  // dava sempre undefined e il fallback inventava "Moderato 4" anche di notte.
  const uvRaw = todayDaily.uvIndexMax ?? todayDaily.uv_index_max ?? null;
  const uvIndex = Number.isFinite(uvRaw) ? Math.round(uvRaw * 10) / 10 : null;
  const uvInfo = getUVDescription(uvIndex);

  const aqiValue = Number.isFinite(airQuality?.european_aqi) ? Math.round(airQuality.european_aqi) : null;
  const aqiInfo = getAQIDescription(aqiValue);

  const humidity = Number.isFinite(current?.humidity) ? Math.min(100, Math.max(0, Math.round(current.humidity))) : null;
  const temp = Number.isFinite(current?.temperature) ? current.temperature : null;
  const a = 17.27;
  const b = 237.7;
  const dewPoint = humidity !== null && humidity > 0 && temp !== null
    ? Math.round(((b * (((a * temp) / (b + temp)) + Math.log(humidity / 100))) / (a - (((a * temp) / (b + temp)) + Math.log(humidity / 100)))) * 10) / 10
    : null;

  const windDir = Number.isFinite(current?.windDirection) ? current.windDirection : null;
  const cardinal = getWindDirection(windDir);

  // Etichetta e valore principale dalla pressione al livello del mare (lo
  // standard meteo): la pressione in superficie cala con la quota e a Monza
  // dava "Bassa Pressione 996" con 1021 hPa al mare, cioe' alta pressione.
  const pressureMsl = Number.isFinite(current?.pressureMsl) ? current.pressureMsl : null;
  const surfacePressure = Number.isFinite(current?.surfacePressure) ? current.surfacePressure : null;
  const displayPressure = pressureMsl ?? surfacePressure;
  const pressureLabel = displayPressure === null ? 'Dato non disponibile' : displayPressure >= 1013 ? 'Alta Pressione' : 'Bassa Pressione';

  const sunriseStr = todayDaily.sunrise;
  const sunsetStr = todayDaily.sunset;
  let sunProgress = null;
  if (sunriseStr && sunsetStr) {
    const riseTime = new Date(sunriseStr).getTime();
    const setTime = new Date(sunsetStr).getTime();
    const nowTime = new Date().getTime();
    if (Number.isFinite(riseTime) && Number.isFinite(setTime) && setTime > riseTime) {
      if (nowTime <= riseTime) sunProgress = 0;
      else if (nowTime >= setTime) sunProgress = 100;
      else sunProgress = Math.round(((nowTime - riseTime) / (setTime - riseTime)) * 100);
    }
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {/* 1. Indice UV Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
            <Sun size={17} className="text-amber-400" />
            <span>Indice UV Massimo</span>
          </div>
          <span className={`text-xs font-black px-2.5 py-0.5 rounded-full border shadow-sm ${uvInfo.badge}`}>
            {uvInfo.label}
          </span>
        </div>

        <div>
          <div className="text-4xl sm:text-5xl font-black text-white text-contrast">
            {uvIndex === null ? '—' : String(uvIndex).replace('.', ',')}
            <span className="text-sm font-bold text-slate-300 ml-1.5">/ 11+</span>
          </div>
        </div>

        {/* Progress */}
        <div className="space-y-2">
          <div className="h-2 w-full bg-slate-950/80 rounded-full overflow-hidden border border-white/10 shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 rounded-full shadow-md"
              style={{ width: `${Math.min(100, ((uvIndex ?? 0) / 11) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-slate-200 font-medium leading-relaxed text-contrast-subtle">
            {isDay === false
              ? 'Massimo diurno previsto per oggi: ora è notte, indice UV attuale 0.'
              : uvInfo.advice}
          </p>
        </div>
      </div>

      {/* 2. Vento Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
            <Wind size={17} className="text-teal-400" />
            <span>Vento &amp; Raffiche</span>
          </div>
          <span className="text-xs font-black text-teal-300 bg-teal-500/20 px-2.5 py-0.5 rounded-full border border-teal-400/40">
            {windDir === null ? '—' : `${cardinal} (${Math.round(windDir)}°)`}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-4xl sm:text-5xl font-black text-white text-contrast">
              {formatWind(current?.windSpeed)}
            </div>
            <div className="text-xs text-teal-200 font-bold mt-1 text-contrast-subtle">
              Raffiche fino a: <strong className="text-white font-extrabold">{formatWind(current?.windGusts)}</strong>
            </div>
          </div>

          {/* Compass */}
          <div className="relative w-14 h-14 rounded-full border border-white/30 bg-slate-950/70 flex items-center justify-center flex-shrink-0 shadow-lg">
            <span className="absolute top-1 text-[9px] font-black text-slate-300">N</span>
            <span className="absolute bottom-1 text-[9px] font-black text-slate-400">S</span>
            <div
              className="w-1.5 h-8 bg-gradient-to-t from-teal-400 to-sky-300 rounded-full transition-transform duration-700 shadow-md"
              style={{ transform: `rotate(${windDir ?? 0}deg)`, opacity: windDir === null ? 0.25 : 1 }}
            />
          </div>
        </div>

        <p className="text-xs text-slate-200 font-medium text-contrast-subtle">
          Intensità media ponderata rilevata dai sensori anemometrici.
        </p>
      </div>

      {/* 3. Alba e Tramonto Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
          <Sunrise size={17} className="text-amber-400" />
          <span>Luce Solare &amp; Orari</span>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="flex items-center space-x-2.5 bg-slate-900/60 p-2.5 rounded-2xl border border-white/10">
            <div className="p-2 rounded-xl bg-amber-500/25 text-amber-300">
              <Sunrise size={20} />
            </div>
            <div>
              <div className="text-[10px] text-slate-300 font-bold uppercase">Alba</div>
              <div className="text-sm font-black text-white text-contrast">
                {formatHour(sunriseStr) || '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2.5 bg-slate-900/60 p-2.5 rounded-2xl border border-white/10">
            <div className="p-2 rounded-xl bg-rose-500/25 text-rose-300">
              <Sunset size={20} />
            </div>
            <div>
              <div className="text-[10px] text-slate-300 font-bold uppercase">Tramonto</div>
              <div className="text-sm font-black text-white text-contrast">
                {formatHour(sunsetStr) || '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 w-full bg-slate-950/80 rounded-full overflow-hidden border border-white/10 shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-rose-400 to-indigo-500 rounded-full shadow-md"
              style={{ width: `${sunProgress ?? 0}%` }}
            />
          </div>
          <div className="text-xs text-slate-200 font-bold flex justify-between">
            <span>Progressione luce diurna</span>
            <span className="text-amber-300">{sunProgress === null ? '—' : `${sunProgress}%`}</span>
          </div>
        </div>
      </div>

      {/* 4. Umidità Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
            <Droplets size={17} className="text-sky-400" />
            <span>Umidità Relativa</span>
          </div>
          <span className="text-xs font-black text-sky-200 bg-sky-500/20 px-2.5 py-0.5 rounded-full border border-sky-400/40">
            {humidity === null ? 'Dato non disponibile' : humidity >= 80 ? 'Molto umida' : humidity >= 60 ? 'Umida' : humidity >= 40 ? 'Confortevole' : 'Secca'}
          </span>
        </div>

        <div>
          <div className="text-4xl sm:text-5xl font-black text-white text-contrast">
            {humidity === null ? '—' : `${humidity}%`}
          </div>
          <div className="text-xs font-bold text-sky-200 mt-1 text-contrast-subtle">
            Punto di rugiada: <strong className="text-white font-extrabold">{dewPoint === null ? '—' : formatTemp(dewPoint, unit)}</strong>
          </div>
        </div>

        <p className="text-xs text-slate-200 font-medium text-contrast-subtle">
          {humidity === null ? 'Dato non disponibile.' : humidity > 70 ? 'Aria umida con possibile formazione di foschia o brina.' : 'Condizioni di umidità ottimali e confortevoli.'}
        </p>
      </div>

      {/* 5. Pressione Barica Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
            <Gauge size={17} className="text-indigo-400" />
            <span>Pressione Barica</span>
          </div>
          <span className="text-xs font-black text-indigo-200 bg-indigo-500/20 px-2.5 py-0.5 rounded-full border border-indigo-400/40">
            {pressureLabel}
          </span>
        </div>

        <div>
          <div className="text-4xl sm:text-5xl font-black text-white text-contrast">
            {displayPressure === null ? '—' : Math.round(displayPressure)}
            <span className="text-sm font-bold text-slate-300 ml-1.5">hPa</span>
          </div>
        </div>

        <p className="text-xs text-slate-200 font-medium text-contrast-subtle">
          {displayPressure === null ? <>Dato non disponibile.</> : pressureMsl !== null ? <>Al livello del mare.</> : <>In superficie.</>}
          {surfacePressure !== null && pressureMsl !== null && Math.round(surfacePressure) !== Math.round(pressureMsl)
            ? <> In superficie: <strong className="text-white font-extrabold">{Math.round(surfacePressure)} hPa</strong> (cala con la quota).</>
            : null}
        </p>
      </div>

      {/* 6. Qualità dell'Aria (AQI) Widget */}
      <div className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast-subtle">
            <Sparkles size={17} className="text-emerald-400" />
            <span>Qualità dell'Aria (AQI)</span>
          </div>
          <span className={`text-xs font-black px-2.5 py-0.5 rounded-full shadow-sm ${aqiInfo.badge}`}>
            {aqiInfo.label}
          </span>
        </div>

        <div>
          <div className="text-4xl sm:text-5xl font-black text-white flex items-baseline gap-2.5 text-contrast">
            <span>{aqiValue === null ? '—' : aqiValue}</span>
            <span className="text-xs font-bold text-slate-300 font-mono">Indice Europeo</span>
          </div>
          {airQuality && (
            <div className="text-xs font-extrabold text-slate-100 mt-1 flex gap-2">
              <span className="bg-slate-900/60 px-2 py-0.5 rounded-md border border-white/10">PM2.5: {Number.isFinite(airQuality.pm2_5) ? `${Math.round(airQuality.pm2_5)} µg/m³` : '—'}</span>
              <span className="bg-slate-900/60 px-2 py-0.5 rounded-md border border-white/10">PM10: {Number.isFinite(airQuality.pm10) ? `${Math.round(airQuality.pm10)} µg/m³` : '—'}</span>
            </div>
          )}
        </div>

        <p className="text-xs text-slate-200 font-medium text-contrast-subtle">
          {aqiInfo.advice}
        </p>
      </div>
    </div>
  );
}
