import React, { useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Droplets, Clock, Wind, Sunrise, Sunset } from 'lucide-react';
import WeatherIcon from './WeatherIcon';
import { formatDayName, formatTemp, formatHour, formatWind } from '../utils/formatters';
import { isDayAtWall, wallMinutes, resolveWeatherDisplay } from '../services/weather/display/weatherDisplay';

export default function DailyForecast({ daily = [], hourly = [], unit = 'C' }) {
  const [expandedDay, setExpandedDay] = useState(null);

  const allMins = daily.map(d => d.tempMin).filter(v => Number.isFinite(v));
  const allMaxs = daily.map(d => d.tempMax).filter(v => Number.isFinite(v));
  const globalMin = allMins.length > 0 ? Math.min(...allMins) : 0;
  const globalMax = allMaxs.length > 0 ? Math.max(...allMaxs) : 32;
  const tempRange = Math.max(1, globalMax - globalMin);

  const toggleDay = (idx) => {
    setExpandedDay(expandedDay === idx ? null : idx);
  };

  return (
    <div className="liquid-glass p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 sm:space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast">
          <Calendar size={16} className="text-indigo-400" />
          <span>Previsioni a 10 Giorni • Dettaglio Ora per Ora</span>
        </div>
        <span className="text-[10px] sm:text-xs text-sky-300 font-bold bg-sky-500/20 px-2 py-0.5 rounded-full border border-sky-400/30">
          Tocca un giorno
        </span>
      </div>

      {/* Daily Rows */}
      <div className="space-y-1.5 sm:space-y-2">
        {daily.map((day, idx) => {
          const isExpanded = expandedDay === idx;
          const rainProb = Number.isFinite(day.precipitationProbabilityMax) ? Math.round(Math.min(100, Math.max(0, day.precipitationProbabilityMax))) : null;

          // Giorno oltre orizzonte (temp null): barra vuota, niente 0 inventato.
          const hasTemps = Number.isFinite(day.tempMin) && Number.isFinite(day.tempMax);
          const leftPercent = hasTemps ? Math.max(0, Math.min(100, ((day.tempMin - globalMin) / tempRange) * 100)) : 0;
          const widthPercent = hasTemps ? Math.max(10, Math.min(100 - leftPercent, ((day.tempMax - day.tempMin) / tempRange) * 100)) : 0;

          // Estrai le 24 ore di questo giorno SOLO se il giorno e' espanso:
          // evita 10 filtri su ~240 slot a ogni render quando tutto e' chiuso.
          const dayDateStr = day.time ? day.time.slice(0, 10) : '';
          const dayHours = isExpanded && dayDateStr
            ? hourly.filter(h => h.time && h.time.slice(0, 10) === dayDateStr)
            : [];

          // Giorno/notte da stringhe wall-clock locali (mai getHours del device:
          // con timezone diversa dal telefono l'icona sarebbe sbagliata).

          // Condizione CANONICA della giornata: stessa logica di ore/attuale,
          // applicata ai valori aggregati del giorno (non copia dell'ora corrente).
          const dayDisplay = resolveWeatherDisplay({
            code: day.weatherCode ?? null,
            time: day.time,
            sunrise: day.sunrise || null,
            sunset: day.sunset || null,
            fallbackIsDay: true,
            precipitation: day.precipitationSum ?? null,
            precipitationProbability: day.precipitationProbabilityMax ?? null,
            snowfall: day.snowfallSum ?? null,
            cloudCover: day.cloudCover ?? null,
            temperature: day.tempMax ?? null,
          });

          return (
            <div
              key={idx}
              className={`liquid-glass-card rounded-xl sm:rounded-2xl overflow-hidden transition-all duration-300 ${
                isExpanded ? 'border-sky-400/60 shadow-lg shadow-sky-500/10' : ''
              }`}
            >
              {/* Row Button */}
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-label={`${isExpanded ? 'Chiudi' : 'Apri'} dettaglio ${formatDayName(day.time, idx)}`}
                onClick={() => toggleDay(idx)}
                className="w-full p-2.5 sm:p-3.5 flex items-center justify-between text-left hover:bg-white/10 transition group"
              >
                {/* Day name, icon & rain */}
                <div className="flex items-center space-x-2 sm:space-x-3 flex-1 sm:flex-none sm:w-40 min-w-0">
                  <span className="font-extrabold text-xs sm:text-sm text-white truncate group-hover:text-sky-300 transition text-contrast-subtle">
                    {formatDayName(day.time, idx)}
                  </span>
                  <div className="flex-shrink-0">
                    <WeatherIcon display={dayDisplay} size={22} animate={false} />
                  </div>
                  {rainProb !== null && rainProb > 15 && (
                    <span className="text-[10px] sm:text-xs font-black text-sky-300 flex items-center gap-0.5 flex-shrink-0">
                      <Droplets size={11} className="text-sky-400" />
                      {rainProb}%
                    </span>
                  )}
                </div>

                {/* iOS Gradient Temperature Bar with High Contrast Numbers */}
                <div className="flex items-center space-x-1.5 sm:space-x-3 flex-1 min-w-0 mx-2 sm:mx-3">
                  <span className="text-[11px] sm:text-xs font-black text-sky-300 w-auto min-w-0 text-right text-contrast-subtle flex-shrink-0 tabular-nums">
                    {formatTemp(day.tempMin, unit)}
                  </span>

                  <div className="flex-1 h-1.5 sm:h-2 bg-slate-950/80 rounded-full relative overflow-hidden border border-white/10 shadow-inner">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 via-amber-400 to-rose-500 shadow-sm"
                      style={{
                        left: `${leftPercent}%`,
                        width: `${widthPercent}%`
                      }}
                    />
                  </div>

                  <span className="text-[11px] sm:text-xs font-black text-amber-300 w-auto min-w-0 text-left text-contrast-subtle flex-shrink-0 tabular-nums">
                    {formatTemp(day.tempMax, unit)}
                  </span>
                </div>

                {/* Chevron toggle */}
                <div className="text-slate-300 pl-1 group-hover:text-white transition flex-shrink-0">
                  {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </div>
              </button>

              {/* Expanded Hour-by-Hour Section for This Day */}
              {isExpanded && (
                <div className="p-3 sm:p-4 bg-slate-950/85 border-t border-white/15 space-y-2.5 animate-in fade-in duration-200">
                  {/* Header info for the day */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center space-x-1.5 text-sky-300 font-extrabold">
                      <Clock size={14} className="text-sky-400" />
                      <span>Previsioni ora per ora di {formatDayName(day.time, idx)}</span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-300 font-medium">
                      {day.sunrise && (
                        <span className="flex items-center gap-1">
                          <Sunrise size={12} className="text-amber-400" /> {formatHour(day.sunrise)}
                        </span>
                      )}
                      {day.sunset && (
                        <span className="flex items-center gap-1">
                          <Sunset size={12} className="text-rose-400" /> {formatHour(day.sunset)}
                        </span>
                      )}
                      {day.precipitationSum > 0 && (
                        <span className="text-sky-300 font-bold">
                          Pioggia: {String(day.precipitationSum).replace('.', ',')} mm
                          {day.precipitationWindow
                            ? ` • ${formatHour(day.precipitationWindow.start)}–${formatHour(day.precipitationWindow.end)}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 24-Hour Slider for the selected day */}
                  {dayHours.length > 0 ? (
                    <div className="flex space-x-2 overflow-x-auto custom-scrollbar pb-2 pt-1">
                      {dayHours.map((hItem, hIdx) => {
                        // Senza alba/tramonto del giorno: fascia convenzionale 06-20 locali.
                        const slotMins = wallMinutes(hItem.time);
                        const fallbackDay = slotMins === null ? true : slotMins >= 360 && slotMins < 1200;
                        const isDayHour = isDayAtWall(hItem.time, day.sunrise, day.sunset, fallbackDay);
                        const rProb = Number.isFinite(hItem.precipitationProbability) ? Math.round(Math.min(100, Math.max(0, hItem.precipitationProbability))) : null;
                        const isRainyHour = (rProb !== null && rProb >= 25) || (hItem.precipitation || 0) > 0.1;
                        // Icona canonica dell'ora (stessa logica di tutto il resto).
                        const hourDisplay = resolveWeatherDisplay({
                          code: hItem.weatherCode ?? null,
                          time: hItem.time,
                          sunrise: day.sunrise || null,
                          sunset: day.sunset || null,
                          fallbackIsDay: isDayHour,
                          precipitation: hItem.precipitation ?? null,
                          precipitationProbability: hItem.precipitationProbability ?? null,
                          snowfall: hItem.snowfall ?? null,
                          cloudCover: hItem.cloudCover ?? null,
                          temperature: hItem.temperature ?? null,
                          windGusts: hItem.windGusts ?? null,
                          cape: hItem.cape ?? null,
                        });

                        return (
                          <div
                            key={hIdx}
                            className="flex-shrink-0 w-20 sm:w-24 py-2.5 px-1.5 rounded-xl sm:rounded-2xl liquid-glass-card flex flex-col items-center justify-between text-center transition group hover:bg-white/15"
                          >
                            {/* Hour label */}
                            <span className="text-[11px] sm:text-xs font-black text-slate-200 text-contrast-subtle">
                              {formatHour(hItem.time)}
                            </span>

                            {/* Weather Icon */}
                            <div className="my-1.5 group-hover:scale-110 transition-transform">
                              <WeatherIcon display={hourDisplay} size={26} animate={false} />
                            </div>

                            {/* Temperature */}
                            <span className="text-xs sm:text-sm font-black text-white text-contrast">
                              {formatTemp(hItem.temperature, unit)}
                            </span>

                            {/* Rain probability */}
                            <div className="mt-1 w-full pt-1 border-t border-white/10 flex items-center justify-center space-x-0.5 text-[10px]">
                              <Droplets size={10} className={isRainyHour ? 'text-sky-400' : 'text-slate-400'} />
                              <span className={`font-bold ${isRainyHour ? 'text-sky-300 font-black' : 'text-slate-300'}`}>
                                {rProb === null ? '—' : `${rProb}%`}
                              </span>
                            </div>

                            {/* Wind speed */}
                            {hItem.windSpeed !== undefined && (
                              <div className="text-[9px] text-slate-400 flex items-center gap-0.5 mt-0.5">
                                <Wind size={9} className="text-teal-400" />
                                <span>{formatWind(hItem.windSpeed)}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-400">
                      Dati orari dettagliati non disponibili per questa giornata.
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
