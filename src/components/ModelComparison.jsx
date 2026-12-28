import React, { useState } from 'react';
import { Layers, Droplets, Wind, HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import WeatherIcon from './WeatherIcon';
import { MODEL_METADATA, MODEL_KEYS } from '../services/statisticalEngine';
import { formatTemp, formatWind } from '../utils/formatters';

export default function ModelComparison({ current, unit = 'C', activeCount = 0, onOpenInfo }) {
  const [isOpen, setIsOpen] = useState(false);
  const models = current?.models || {};
  const consensusTemp = current?.temperature;
  const sources = Number.isFinite(activeCount) ? Math.max(0, activeCount) : 0;
  const deltaFor = (temp) => (Number.isFinite(temp) && Number.isFinite(consensusTemp)
    ? Math.round((temp - consensusTemp) * (unit === 'F' ? 9 / 5 : 1) * 10) / 10 : null);
  const fmtDelta = (d) => `${d > 0 ? '+' : ''}${String(d).replace('.', ',')}°${unit}`;

  return (
    <div className="liquid-glass p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] transition-all duration-300">
      {/* Header bar / Toggle Button */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex-1 flex items-center justify-between text-left group outline-none select-none py-1"
          aria-expanded={isOpen}
        >
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-indigo-500/25 text-indigo-300 border border-indigo-400/40 shadow-md">
              <Layers size={18} className="sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h3 className="font-black text-white text-xs sm:text-sm md:text-base tracking-tight text-contrast">
                  Confronto {sources} Fonti Meteo
                </h3>
                <span className="text-[10px] px-2 py-0.2 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/50 uppercase font-black shadow-sm">
                  {sources} Centri
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-300 font-medium text-contrast-subtle line-clamp-1">
                {isOpen
                  ? 'Stime Italia derivate, ECMWF, GFS, ICON, Météo-France...'
                  : 'Tocca per espandere e vedere i dettagli di ciascun modello'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-2 pl-2 flex-shrink-0">
            <span className="text-[11px] font-bold text-sky-300 hidden sm:inline">
              {isOpen ? 'Riduci' : 'Mostra'}
            </span>
            <div className="p-1.5 sm:p-2 rounded-xl bg-slate-900/70 border border-white/15 group-hover:border-sky-400 text-slate-300 group-hover:text-white transition shadow-sm">
              {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </div>
        </button>

        <button
          type="button"
          aria-label="Guida alle fonti del consenso"
          onClick={onOpenInfo}
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900/60 hover:bg-sky-600/30 border border-white/15 text-slate-300 hover:text-white transition text-xs font-bold flex-shrink-0"
          title="Guida alle fonti del consenso"
        >
          <HelpCircle size={15} />
        </button>
      </div>

      {/* Quick compact summary pills when collapsed */}
      {!isOpen && (
        <div className="flex items-center space-x-1.5 overflow-x-auto custom-scrollbar pt-2 pb-0.5 text-xs">
          {MODEL_KEYS.map((key) => {
            const meta = MODEL_METADATA[key];
            const mData = models[key] || {};
            const temp = mData.temperature;
            const delta = deltaFor(temp);

            return (
              <button
                key={key}
                onClick={() => setIsOpen(true)}
                className="flex-shrink-0 flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-900/50 hover:bg-white/15 border border-white/10 text-[11px] font-bold transition whitespace-nowrap"
                title={`${meta.name} (${meta.country})`}
              >
                <span>{meta.flag}</span>
                <span className="text-slate-200">{meta.shortName || meta.name.split(' ')[0]}:</span>
                <span className="text-white font-extrabold">{formatTemp(temp, unit)}</span>
                <span className={`text-[10px] ${delta === null ? 'text-slate-400' : delta === 0 ? 'text-emerald-400' : delta > 0 ? 'text-amber-300' : 'text-sky-300'}`}>
                  {delta === null ? '—' : delta === 0 ? '✓' : fmtDelta(delta)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Expanded detailed matrix - compact & clean */}
      {isOpen && (
        <div className="pt-3 space-y-3 animate-in fade-in duration-200">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-2.5">
            {MODEL_KEYS.map((key) => {
              const meta = MODEL_METADATA[key];
              const mData = models[key] || {};
              const temp = mData.temperature;
              const delta = deltaFor(temp);
              const isOutlier = delta !== null && Math.abs(temp - consensusTemp) >= 2.0;

              return (
                <div
                  key={key}
                  className={`liquid-glass-card p-2.5 sm:p-3 rounded-xl sm:rounded-2xl relative overflow-hidden flex flex-col justify-between ${
                    isOutlier ? 'border-amber-400/50 bg-amber-500/10' : ''
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center space-x-1.5 min-w-0">
                        <span className="text-base sm:text-lg flex-shrink-0">{meta.flag}</span>
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-xs text-white truncate text-contrast-subtle">
                            {meta.name}
                          </h4>
                          <span className="text-[10px] text-slate-300 font-medium block truncate">
                            {meta.country}
                          </span>
                        </div>
                      </div>

                      <span
                        className="text-[9px] font-black px-1.5 py-0.5 rounded-md border flex-shrink-0 text-white"
                        style={{
                          backgroundColor: `${meta.color}40`,
                          borderColor: `${meta.color}80`
                        }}
                        title={`Peso: ${Math.round(meta.weight * 100)}%`}
                      >
                        {Math.round(meta.weight * 100)}%
                      </span>
                    </div>

                    {/* Temp & Delta */}
                    <div className="my-1.5 flex items-center justify-between">
                      <div>
                        <div className="text-lg sm:text-xl font-black text-white text-contrast">
                          {formatTemp(temp, unit)}
                        </div>
                        <div className="text-[10px] font-bold">
                          {delta === null ? (
                            <span className="text-slate-400 font-extrabold">Dato non disponibile</span>
                          ) : delta === 0 ? (
                            <span className="text-emerald-300 font-extrabold">In linea</span>
                          ) : (
                            <span className={delta > 0 ? 'text-amber-300' : 'text-sky-300'}>
                              {fmtDelta(delta)} vs media
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-1.5 rounded-lg bg-slate-900/60 border border-white/10">
                        <WeatherIcon
                          code={mData.weatherCode ?? current?.weatherCode}
                          isDay={current?.isDay}
                          size={22}
                          animate={false}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Micro metrics */}
                  <div className="pt-1.5 border-t border-white/10 space-y-0.5 text-[10px] text-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-0.5 text-slate-300">
                        <Droplets size={10} className="text-sky-400" /> Pioggia:
                      </span>
                      <span className="font-bold text-white">
                        {Number.isFinite(mData.precipitationProbability) ? `${Math.round(Math.min(100, Math.max(0, mData.precipitationProbability)))}%` : '—'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-0.5 text-slate-300">
                        <Wind size={10} className="text-teal-400" /> Vento:
                      </span>
                      <span className="font-bold text-white">
                        {formatWind(mData.windSpeed)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick close bar */}
          <div className="flex justify-center pt-1">
            <button
              onClick={() => setIsOpen(false)}
              className="text-xs font-bold text-slate-300 hover:text-white px-3 py-1 rounded-lg bg-slate-900/60 hover:bg-slate-800 border border-white/15 transition flex items-center gap-1"
            >
              <ChevronUp size={14} />
              <span>Nascondi dettaglio fonti</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
