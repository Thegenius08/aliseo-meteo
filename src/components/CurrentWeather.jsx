import React from 'react';
import { Heart, RefreshCw, MapPin } from 'lucide-react';
import WeatherIcon from './WeatherIcon';
import JevBadge from './JevBadge';
import { GlassHero } from './glass/index.js';
import { resolveWeatherDisplay } from '../services/weather/display/weatherDisplay';
import { formatTemp, formatHour } from '../utils/formatters';
import { formatDataAge } from '../services/forecastClient';

export default function CurrentWeather({
  location,
  current,
  daily,
  unit = 'C',
  sourceCount = 0,
  updatedAt = null,
  stale = false,
  isFavorite = false,
  onToggleFavorite,
  onRefresh,
  isRefreshing = false,
  jevApplied = false,
  jevLatencyMs = null
}) {
  const todayDaily = daily?.[0] || {};
  // Fonte di verita' unica: icona e testo dalla stessa condizione + giorno/notte.
  const display = resolveWeatherDisplay({
    code: current?.weatherCode ?? null,
    time: null,
    sunrise: todayDaily.sunrise || null,
    sunset: todayDaily.sunset || null,
    timezone: location?.timezone || 'auto',
    // Solo se il dato API e' presente; altrimenti si deriva da alba/tramonto o dall'ora.
    fallbackIsDay: typeof current?.isDay === 'boolean' ? current.isDay : null,
    // Campi fisici: la condizione canonica riconcilia codice + precipitazioni + nuvole.
    precipitation: current?.precipitation ?? null,
    precipitationProbability: current?.precipitationProbability ?? null,
    snowfall: current?.snowfall ?? null,
    cloudCover: current?.cloudCover ?? null,
    temperature: current?.temperature ?? null,
    windGusts: current?.windGusts ?? null,
    cape: current?.cape ?? null,
  });
  const weatherInfo = { label: display.label };

  return (
    /* Hero prominent: lente Liquid Glass reale (rifrazione del cielo live
       dove supportata, frost elegante altrove). Contenuto sempre nitido.
       NOTA: niente classe `liquid-glass` qui — il suo backdrop-filter CSS
       si sommerebbe al filtro della lente e impasterebbe il testo. */
    <GlassHero className="p-4 sm:p-7 md:p-9 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] relative overflow-hidden text-center flex flex-col items-center justify-between min-h-[300px] sm:min-h-[350px]">
      {/* Dynamic ambient highlight glow */}
      <div className="absolute -top-20 -left-20 w-80 h-80 bg-sky-400/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />

      {/* Top Bar with location & actions */}
      <div className="w-full flex items-center justify-between relative z-10 gap-2">
        <div className="flex items-center space-x-1.5 sm:space-x-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-slate-900/60 border border-white/25 text-xs text-slate-100 backdrop-blur-md shadow-md max-w-[220px] sm:max-w-none">
          <MapPin size={13} className="text-sky-400 flex-shrink-0" />
          <span className="font-bold text-contrast-subtle truncate">
            {location?.admin1 ? `${location.admin1}, ` : ''}{location?.country || 'Italia'}
          </span>
          {updatedAt ? (
            <span className="font-medium text-slate-300 flex-shrink-0" title={stale ? 'Dati non aggiornati' : 'Ultimo aggiornamento'}>
              • {stale ? '⚠️ ' : ''}{formatDataAge(updatedAt)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2">
          <button
            type="button"
            aria-label={isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
            aria-pressed={!!isFavorite}
            onClick={onToggleFavorite}
            className={`p-2 sm:p-2.5 rounded-full border transition-all active:scale-90 ${
              isFavorite
                ? 'bg-rose-500/30 border-rose-400/60 text-rose-300 shadow-lg shadow-rose-500/30'
                : 'bg-slate-900/60 border-white/20 text-slate-200 hover:text-rose-400 hover:bg-slate-800'
            }`}
            title={isFavorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
          >
            <Heart size={15} className={isFavorite ? 'fill-rose-400' : ''} />
          </button>

          <button
            type="button"
            aria-label="Aggiorna previsioni"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2 sm:p-2.5 bg-slate-900/60 hover:bg-slate-800 border border-white/20 text-slate-100 rounded-full transition-all active:scale-90 disabled:opacity-50"
            title="Aggiorna previsioni"
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin text-sky-400' : ''} />
          </button>
        </div>
      </div>

      {/* Dati datati: dillo chiaro con via d'uscita */}
      {stale && (
        <button
          type="button"
          onClick={onRefresh}
          className="relative z-10 w-full mt-1 p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-100 text-xs font-bold"
        >
          Non riesco ad aggiornare: ultimi dati disponibili. Tocca per riprovare.
        </button>
      )}

      {/* Apple iOS Weather Hero Section */}
      <div className="my-auto py-2 relative z-10 flex flex-col items-center">
        {/* City Title */}
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black text-white tracking-tight text-contrast flex items-center justify-center gap-2 drop-shadow-md">
          <span className="truncate max-w-[260px] sm:max-w-none">{location?.name || 'Località'}</span>
          {location?.country_code && (
            <span className="text-[10px] sm:text-xs font-black px-2 py-0.5 rounded-lg bg-sky-500/30 text-sky-200 border border-sky-400/50 uppercase shadow-sm flex-shrink-0">
              {location.country_code}
            </span>
          )}
        </h1>

        {/* Large Clean iOS Temperature Display with Floating Animation */}
        <div className="my-1 sm:my-2 flex items-center justify-center space-x-2 sm:space-x-4">
          <div className="animate-float-subtle flex-shrink-0">
            <WeatherIcon
              display={display}
              size={48}
              animate={true}
            />
          </div>
          <div className="text-6xl sm:text-8xl md:text-9xl font-extralight text-white tracking-tighter leading-none select-none text-contrast drop-shadow-2xl">
            {formatTemp(current?.temperature, unit)}
          </div>
        </div>

        {/* Verdetto secco sull'accordo modelli, accanto alla temperatura */}
        {current?.confidence?.score ? (
          <div
            className={`mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-black border shadow-sm ${
              current.confidence.score >= 80
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : current.confidence.score >= 65
                  ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
                  : 'bg-rose-500/25 border-rose-400/50 text-rose-200'
            }`}
            title="Quanto i modelli sono d'accordo tra loro"
          >
            <span aria-hidden="true">{current.confidence.score >= 80 ? '✓' : current.confidence.score >= 65 ? '~' : '!'}</span>
            {current.confidence.label || (current.confidence.score >= 80 ? 'Alta' : current.confidence.score >= 65 ? 'Media' : 'Bassa')} {current.confidence.score}%
          </div>
        ) : null}

        {/* Condition Text with High Contrast */}
        <div className="text-base sm:text-xl font-bold text-slate-100 capitalize text-contrast flex items-center justify-center gap-2">
          <span>{weatherInfo.label}</span>
          {jevApplied && <JevBadge latencyMs={jevLatencyMs} />}
        </div>

        {/* Min / Max & Perceived Subtext Pill with Strong Contrast */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 mt-2.5 text-[11px] sm:text-sm font-bold">
          <span className="px-2.5 sm:px-3 py-1 rounded-full bg-amber-500/25 border border-amber-400/40 text-amber-200 shadow-sm text-contrast-subtle">
            Max: {formatTemp(todayDaily.tempMax, unit)}
          </span>
          <span className="px-2.5 sm:px-3 py-1 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 shadow-sm text-contrast-subtle">
            Min: {formatTemp(todayDaily.tempMin, unit)}
          </span>
          <span className="px-2.5 sm:px-3 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 shadow-sm text-contrast-subtle">
            Percepita: {formatTemp(current?.apparentTemperature, unit)}
          </span>
        </div>
      </div>

      {/* Footer Pill: 10 Sources Consensus Quality Badge */}
      <div className="w-full pt-3 sm:pt-4 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between text-xs gap-2 relative z-10">
        <div className="flex items-center space-x-2 bg-slate-900/60 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full border border-white/20 shadow-md">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-85"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
          </span>
          <span className="font-bold text-slate-100 text-contrast-subtle text-[11px] sm:text-xs">
            Consenso {sourceCount ? `${sourceCount} Fonti` : 'Multi-Fonte'} (Stime Italia derivate, ECMWF...)
          </span>
        </div>

        <div className="text-slate-300 font-mono text-[11px] font-bold text-contrast-subtle bg-slate-900/50 px-2.5 py-0.5 rounded-full border border-white/10">
          {/* Ora REALE dell'ultimo aggiornamento dati, non l'ora di render */}
          Aggiornato: {updatedAt ? formatHour(new Date(updatedAt).toISOString()) : '—'}
        </div>
      </div>
    </GlassHero>
  );
}
