import React, { useMemo } from 'react';
import { Clock, Droplets, ShieldCheck, Umbrella } from 'lucide-react';
import WeatherIcon from './WeatherIcon';
import {
  detectPrecipitationEvents,
  categorizePrecip,
  intensityLabel,
} from '../services/statisticalEngine';
import { currentHourIndex } from '../services/weatherAlerts';

const TYPE_META = {
  rain: { label: 'Pioggia', code: 63, bar: 'bg-sky-400', text: 'text-sky-300', soft: 'bg-sky-500/20 border-sky-400/40' },
  hail: { label: 'Grandine', code: 99, bar: 'bg-fuchsia-400', text: 'text-fuchsia-300', soft: 'bg-fuchsia-500/20 border-fuchsia-400/40' },
  snow: { label: 'Neve', code: 75, bar: 'bg-cyan-200', text: 'text-cyan-200', soft: 'bg-cyan-500/20 border-cyan-300/40' },
  storm: { label: 'Temporale', code: 95, bar: 'bg-amber-400', text: 'text-amber-300', soft: 'bg-amber-500/20 border-amber-400/40' },
};

function fmtCountdown(min) {
  if (min <= 1) return 'sta per iniziare';
  if (min < 60) return `tra ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `tra ${h}h` : `tra ${h}h ${String(m).padStart(2, '0')}m`;
}

function fmtShort(min) {
  if (min < 60) return `${min}′`;
  const m = min % 60;
  return m === 0 ? `${Math.floor(min / 60)}h` : `${Math.floor(min / 60)}h ${m}′`;
}

function absToHHMM(abs) {
  const mins = ((Math.round(abs) % 1440) + 1440) % 1440;
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

function dayWord(event) {
  if (event.isToday) return 'oggi';
  return `il ${event.startDate.slice(8, 10)}/${event.startDate.slice(5, 7)}`;
}

export default function PrecipNowcast({ hourly = [], minutely15 = null, timezone = 'auto', locationName = '', nowTick = 0, isDay = true, sourceCount = 0 }) {
  // nowTick arriva dall'orologio condiviso (useNowTick): nessun timer locale
  const events = useMemo(() => {
    void nowTick; // forza il ricalcolo a ogni tick dell'orologio
    return detectPrecipitationEvents(hourly, minutely15, timezone, 48);
  }, [hourly, minutely15, timezone, nowTick]);

  // Striscia ad alta risoluzione: quarti d'ora se disponibili, ore altrimenti
  const strip = useMemo(() => {
    void nowTick; // forza il ricalcolo a ogni tick dell'orologio
    if (minutely15 && minutely15.length) {
      // Ora locale della zona in formato ISO: confronto diretto con gli slot API
      const nowWall = (() => {
        try {
          const tz = timezone && timezone !== 'auto' ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone;
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false,
          }).formatToParts(new Date());
          const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
          let hour = get('hour');
          if (hour === '24') hour = '00';
          return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
        } catch {
          return '';
        }
      })();
      // Primi 24 quarti da quello corrente (6 ore)
      const upcoming = minutely15
        .filter((q) => typeof q.time === 'string' && (!nowWall || q.time >= nowWall))
        .slice(0, 24);
      return {
        mode: '15min',
        items: upcoming.map((q) => ({
          time: q.time,
          label: q.time.slice(11, 16),
          mm: q.precipitation || 0,
          cat: (q.precipitation || 0) > 0.05 ? (categorizePrecip(q.weatherCode) === 'none' ? 'rain' : categorizePrecip(q.weatherCode)) : 'none',
        })),
      };
    }
    // Fallback orario: dalle prossime 12 ore a partire da adesso (fuso
    // localita'), non da mezzanotte.
    const nowIdx = currentHourIndex(hourly, timezone);
    return {
      mode: 'hour',
      items: hourly.slice(nowIdx, nowIdx + 12).map((h) => ({
        time: h.time,
        label: h.time.slice(11, 16),
        mm: h.precipitation || 0,
        cat: (h.precipitation || 0) >= 0.2 || (h.precipitationProbability || 0) >= 40
          ? (categorizePrecip(h.weatherCode) === 'none' ? 'rain' : categorizePrecip(h.weatherCode))
          : 'none',
      })),
    };
  }, [hourly, minutely15, timezone, nowTick]);

  const hero = events[0] || null;
  const hasData = (Array.isArray(hourly) && hourly.some((h) => Number.isFinite(h?.precipitation) || Number.isFinite(h?.precipitationProbability)))
    || (Array.isArray(minutely15) && minutely15.length > 0);
  const heroMeta = hero ? TYPE_META[hero.type] : null;

  return (
    <div className="liquid-glass p-3.5 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] space-y-3 sm:space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-100 text-contrast">
          <Umbrella size={16} className="text-sky-400" />
          <span>Nowcast Precipitazioni • {strip.mode === '15min' ? 'Precisione al quarto d\u2019ora' : 'Precisione oraria'}</span>
        </div>
        {locationName ? (
          <span className="text-[11px] text-slate-300 font-bold truncate max-w-[45%]">{locationName}</span>
        ) : null}
      </div>

      {/* Hero: prossima precipitazione con conto alla rovescia live */}
      {!hero ? (
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/40">
          <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex-shrink-0">
            <ShieldCheck size={20} />
          </span>
          <div>
            <p className="font-black text-white text-sm sm:text-base">{hasData ? 'Niente pioggia, grandine o neve per 48 ore' : 'Dato non disponibile'}</p>
            <p className="text-[11px] sm:text-xs text-slate-300">{hasData ? `${sourceCount ? `Consenso di ${sourceCount} fonti` : 'Consenso multi-fonte'}: resta asciutto.` : 'Precipitazioni non calcolabili senza dati orari.'}</p>
          </div>
        </div>
      ) : (
        <div className={`p-3.5 sm:p-4 rounded-2xl border ${heroMeta.soft}`}>
          <div className="flex items-center gap-3">
            <span className="flex-shrink-0">
              <WeatherIcon code={heroMeta.code} isDay={isDay} size={40} animate />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-black text-white text-base sm:text-xl leading-tight">
                {hero.status === 'ongoing'
                  ? `${heroMeta.label} in corso`
                  : `${heroMeta.label} ${fmtCountdown(hero.countdownMin)}`}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-200 mt-0.5">
                {hero.status === 'ongoing'
                  ? `Finisce alle ${absToHHMM(hero.endAbs)} • intensità ${intensityLabel(hero.peakRate)}`
                  : `${hero.isToday ? 'Oggi' : dayWord(hero)} ${hero.startTime} → ${absToHHMM(hero.endAbs)} • intensità ${intensityLabel(hero.peakRate)}`}
              </p>
            </div>
            <div className="flex-shrink-0 text-center">
              <div className="flex items-center gap-1 text-sky-200 text-sm font-black">
                <Clock size={13} />
                <span>{hero.status === 'ongoing' ? fmtShort(hero.endsInMin) : fmtShort(hero.countdownMin)}</span>
              </div>
              <div className="text-[10px] text-slate-300 font-bold">
                {hero.status === 'ongoing' ? 'alla fine' : 'al via'}
              </div>
            </div>
          </div>

          {/* Dettagli riga */}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-950/50 border border-white/10 px-2 py-1.5">
              <div className="flex items-center justify-center gap-1 text-[10px] text-slate-300 font-bold uppercase">
                <Droplets size={11} className="text-sky-400" /> Totale
              </div>
              <div className="text-sm font-black text-white">
                {hero.type === 'snow' && hero.snowCm > 0 ? `${hero.snowCm} cm` : `${hero.totalMm} mm`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/50 border border-white/10 px-2 py-1.5">
              <div className="text-[10px] text-slate-300 font-bold uppercase">Picco /15min</div>
              <div className="text-sm font-black text-white">{hero.peakRate} mm</div>
            </div>
            <div className="rounded-xl bg-slate-950/50 border border-white/10 px-2 py-1.5">
              <div className="text-[10px] text-slate-300 font-bold uppercase">Modelli d&apos;accordo</div>
              <div className="text-sm font-black text-white">{hero.agreement !== null ? `${hero.agreement}%` : '—'}</div>
            </div>
          </div>

          {hero.agreement !== null && (
            <div className="mt-2 h-1.5 rounded-full bg-slate-900/70 overflow-hidden">
              <div
                className={`h-full rounded-full ${heroMeta.bar} transition-all`}
                style={{ width: `${hero.agreement}%` }}
              />
            </div>
          )}

          {/* Fisica dell'evento dai provider: energia convettiva e quota neve */}
          {((hero.type === 'storm' || hero.type === 'hail') && hero.cape > 0) || (hero.type === 'snow' && hero.snowLine !== null) ? (
            <p className="mt-2 text-[11px] sm:text-xs text-slate-200 font-semibold">
              {(hero.type === 'storm' || hero.type === 'hail') && hero.cape > 0
                ? `⚡ CAPE ${Math.round(hero.cape)} J/kg ${hero.cape >= 1000 ? '(energia molto alta)' : hero.cape >= 400 ? '(energia moderata)' : '(energia bassa)'}`
                : `❄ Quota neve ~${Math.round(hero.snowLine)} m s.l.m.`}
            </p>
          ) : null}
        </div>
      )}

      {/* Striscia temporale ad alta risoluzione */}
      {strip.items.length > 0 && (
        <div>
          <div className="flex items-end gap-[3px] h-20 sm:h-24" role="img" aria-label="Precipitazioni previste per fasce di 15 minuti">
            {strip.items.map((it, i) => {
              const meta = TYPE_META[it.cat];
              const h = it.mm <= 0 ? 4 : Math.min(100, 8 + (it.mm / 2) * 92);
              return (
                <div key={it.time + i} className="flex-1 flex flex-col items-center justify-end gap-1 min-w-0" title={`${it.label} — ${it.mm} mm`}>
                  <div
                    className={`w-full rounded-t-md ${it.cat === 'none' ? 'bg-white/10' : meta.bar + ' shadow-md'}`}
                    style={{ height: `${h}%`, opacity: it.cat === 'none' ? 0.5 : 0.95 }}
                  />
                  {(i === 0 || it.label.endsWith(':00')) && (
                    <span className={`text-[9px] font-bold ${i === 0 ? 'text-sky-300' : 'text-slate-400'}`}>
                      {i === 0 ? 'ora' : it.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            {strip.mode === '15min'
              ? 'Ogni barra = 15 minuti (blu pioggia • fucsia grandine • azzurro neve • ambra temporale)'
              : 'Serie a 15 min non disponibile qui: fasce orarie dal consenso multi-fonte'}
          </p>
        </div>
      )}

      {/* Prossimi eventi */}
      {events.length > 1 && (
        <ul className="space-y-1.5">
          {events.slice(1).map((ev) => {
            const meta = TYPE_META[ev.type];
            return (
              <li
                key={ev.id}
                className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-slate-950/50 border border-white/10"
              >
                <WeatherIcon code={meta.code} isDay={isDay} size={24} animate={false} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-white truncate">
                    {meta.label} {ev.status === 'ongoing' ? 'in corso' : fmtCountdown(ev.countdownMin)}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {ev.isToday ? 'Oggi' : dayWord(ev)} {ev.startTime} → {absToHHMM(ev.endAbs)} • {ev.totalMm} mm
                  </p>
                </div>
                {ev.agreement !== null && (
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border flex-shrink-0 ${meta.soft} ${meta.text}`}>
                    {ev.agreement}%
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
