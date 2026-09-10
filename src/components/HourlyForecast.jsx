import React, { useRef, useState, useEffect, useMemo } from 'react';
import { Clock, ChevronLeft, ChevronRight, Droplets, Calendar } from 'lucide-react';
import WeatherIcon from './WeatherIcon';
import { formatHour, formatTemp, formatDayName } from '../utils/formatters';

/**
 * Ora attuale come stringa wall-clock "YYYY-MM-DDTHH:MM" nel fuso della località.
 * Le ore dell'API sono già in ora locale della zona: il confronto per stringhe
 * trova lo slot che contiene adesso, anche se il telefono è in un altro fuso.
 */
function getNowWallString(timezone) {
  try {
    const tz = timezone && timezone !== 'auto'
      ? timezone
      : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
    let hour = get('hour');
    if (hour === '24') hour = '00'; // mezzanotte esatta in alcuni browser
    return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
  } catch {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

export default function HourlyForecast({ hourly = [], daily = [], unit = 'C', timezone = 'auto' }) {
  const scrollRef = useRef(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(-1); // -1 means "Prossime 24h"
  const [nowTick, setNowTick] = useState(() => Date.now());

  // L'orologio avanza: ricontrolla lo slot corrente ogni 30s e a ogni ritorno in app
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    const handleVisible = () => {
      if (document.visibilityState === 'visible') setNowTick(Date.now());
    };
    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, []);

  // Indice dello slot orario che contiene "adesso" (ultima ora <= ora attuale)
  const nowSlotIndex = useMemo(() => {
    void nowTick; // forza il ricalcolo a ogni tick dell'orologio
    if (!hourly || hourly.length === 0) return 0;
    const nowStr = getNowWallString(timezone);
    let idx = 0;
    for (let i = 0; i < hourly.length; i++) {
      const t = hourly[i]?.time;
      if (typeof t !== 'string') continue;
      if (t <= nowStr) idx = i;
      else break;
    }
    return idx;
  }, [hourly, nowTick, timezone]);

  const nowSlotTime = hourly[nowSlotIndex]?.time;

  // Determine hours to display based on tab selection
  let displayHours = [];
  if (selectedDayIndex === -1) {
    // Finestra mobile: 24 ore a partire dallo slot corrente, non dall'ora del download
    displayHours = hourly.slice(nowSlotIndex, nowSlotIndex + 24);
  } else {
    const selectedDay = daily[selectedDayIndex];
    if (selectedDay && selectedDay.time) {
      const dayDateStr = selectedDay.time.slice(0, 10);
      displayHours = hourly.filter(h => h.time && h.time.slice(0, 10) === dayDateStr);
    } else {
      displayHours = hourly.slice(selectedDayIndex * 24, (selectedDayIndex + 1) * 24);
    }
  }

  const scroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleSelectDay = (idx) => {
    setSelectedDayIndex(idx);
    // Torna all'inizio quando cambi giorno (ma mai mentre l'ora scorre da sola)
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
    });
  };

  return (
    <div className="liquid-glass p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3">
      {/* Header with Title & Day Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast">
          <Clock size={16} className="text-sky-400" />
          <span>
            {selectedDayIndex === -1
              ? (nowSlotTime
                ? `Previsione Oraria • Dalle ${formatHour(nowSlotTime)}`
                : 'Previsione Oraria • Prossime 24 Ore')
              : `Previsione Oraria • ${formatDayName(daily[selectedDayIndex]?.time, selectedDayIndex)}`}
          </span>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => scroll('left')}
            className="p-1.5 sm:p-2 rounded-full bg-slate-900/60 hover:bg-slate-800 text-slate-100 border border-white/20 transition active:scale-90 shadow-sm"
            title="Scorri a sinistra"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            onClick={() => scroll('right')}
            className="p-1.5 sm:p-2 rounded-full bg-slate-900/60 hover:bg-slate-800 text-slate-100 border border-white/20 transition active:scale-90 shadow-sm"
            title="Scorri a destra"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Day Selector Pills for the whole week */}
      {daily && daily.length > 0 && (
        <div className="flex items-center space-x-1.5 overflow-x-auto custom-scrollbar pb-1 text-xs">
          <button
            onClick={() => handleSelectDay(-1)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all whitespace-nowrap border ${
              selectedDayIndex === -1
                ? 'bg-sky-500 text-white border-transparent shadow-md shadow-sky-500/30 font-black'
                : 'bg-slate-900/50 text-slate-300 border-white/10 hover:bg-white/10'
            }`}
          >
            Prossime 24h
          </button>

          {daily.slice(0, 7).map((d, dIdx) => (
            <button
              key={dIdx}
              onClick={() => handleSelectDay(dIdx)}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-bold transition-all whitespace-nowrap border flex items-center space-x-1 ${
                selectedDayIndex === dIdx
                  ? 'bg-sky-500 text-white border-transparent shadow-md shadow-sky-500/30 font-black'
                  : 'bg-slate-900/50 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              <span>{formatDayName(d.time, dIdx)}</span>
            </button>
          ))}
        </div>
      )}

      {/* Horizontal Scroll Container */}
      <div
        ref={scrollRef}
        className="flex space-x-2 sm:space-x-2.5 overflow-x-auto custom-scrollbar pb-2 pt-1 scroll-smooth"
      >
        {displayHours.map((item, idx) => {
          // "Adesso" = la card il cui slot orario contiene l'ora attuale:
          // prima card della finestra mobile, o lo slot corrente dentro il giorno visto
          const isNow = selectedDayIndex === -1
            ? idx === 0
            : !!nowSlotTime && item.time === nowSlotTime;
          const rainProb = item.precipitationProbability || 0;
          const isRainy = rainProb >= 25 || (item.precipitation || 0) > 0.1;

          return (
            <div
              key={item.time || idx}
              className={`flex-shrink-0 w-20 sm:w-24 py-3 px-1.5 sm:px-2 rounded-xl sm:rounded-2xl flex flex-col items-center justify-between text-center transition-all group ${
                isNow
                  ? 'bg-sky-500/35 border-2 border-sky-400/80 shadow-xl shadow-sky-500/30 scale-105'
                  : 'liquid-glass-card'
              }`}
            >
              {/* Hour Tag — Adesso copre la fascia oraria indicata sotto */}
              <div className="text-[11px] sm:text-xs font-black text-slate-100 text-contrast-subtle flex flex-col items-center leading-tight">
                {isNow ? (
                  <>
                    <span className="text-sky-200 font-black uppercase text-glow-sky">Adesso</span>
                    <span className="text-[10px] font-bold text-sky-300/90">{formatHour(item.time)}</span>
                  </>
                ) : (
                  formatHour(item.time)
                )}
              </div>

              {/* Weather Icon */}
              <div className="my-1.5 group-hover:scale-110 transition-transform">
                <WeatherIcon
                  code={item.weatherCode}
                  isDay={true}
                  size={28}
                  animate={isNow}
                />
              </div>

              {/* Temperature */}
              <div className="text-xs sm:text-sm md:text-base font-black text-white text-contrast">
                {formatTemp(item.temperature, unit)}
              </div>

              {/* Rain Probability Pill */}
              <div className="mt-1.5 w-full pt-1 border-t border-white/10 flex items-center justify-center space-x-0.5 text-[10px] sm:text-xs">
                <Droplets size={11} className={isRainy ? 'text-sky-400' : 'text-slate-400'} />
                <span className={`font-bold ${isRainy ? 'text-sky-300 font-black' : 'text-slate-200'}`}>
                  {rainProb}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
