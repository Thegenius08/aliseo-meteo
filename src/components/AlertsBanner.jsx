import React from 'react';
import { AlertTriangle, Wind, Thermometer, MapPin } from 'lucide-react';
import WeatherIcon from './WeatherIcon';

const SEVERITY_STYLE = {
  estrema: {
    box: 'border-rose-500/60 bg-rose-500/15',
    pill: 'bg-rose-500 text-white border-rose-400',
    text: 'text-rose-200',
  },
  alta: {
    box: 'border-amber-400/50 bg-amber-500/10',
    pill: 'bg-amber-500 text-slate-950 border-amber-300',
    text: 'text-amber-200',
  },
  moderata: {
    box: 'border-sky-400/40 bg-sky-500/10',
    pill: 'bg-sky-500/30 text-sky-100 border-sky-400/50',
    text: 'text-sky-200',
  },
};

function AlertRowIcon({ alert }) {
  if (alert.code !== null && alert.code !== undefined) {
    return <WeatherIcon code={alert.code} isDay size={26} animate={false} />;
  }
  if (alert.type === 'wind') return <Wind size={24} className="text-teal-300" />;
  return <Thermometer size={24} className={alert.type === 'heat' ? 'text-orange-300' : 'text-cyan-300'} />;
}

export default function AlertsBanner({ alerts = [], locationName = '' }) {
  if (!alerts || alerts.length === 0) return null;
  const top = alerts[0];

  return (
    <section
      aria-live="polite"
      aria-label={`Allerte meteo attive: ${alerts.length}`}
      className={`liquid-glass p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border-2 ${
        top.severity === 'estrema'
          ? 'border-rose-500/60'
          : top.severity === 'alta'
            ? 'border-amber-400/50'
            : 'border-sky-400/40'
      }`}
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="p-2 rounded-xl bg-rose-500/25 text-rose-200 border border-rose-400/40">
          <AlertTriangle size={17} />
        </span>
        <div className="min-w-0">
          <h2 className="font-black text-white text-sm sm:text-base">
            Allerte meteo ({alerts.length})
          </h2>
          {locationName ? (
            <p className="text-[11px] sm:text-xs text-slate-300 flex items-center gap-1 truncate">
              <MapPin size={11} className="text-sky-400 flex-shrink-0" />
              <span className="truncate">Per la tua posizione: {locationName}</span>
            </p>
          ) : null}
        </div>
      </div>

      <ul className="space-y-2">
        {alerts.map((alert) => {
          const style = SEVERITY_STYLE[alert.severity] || SEVERITY_STYLE.moderata;
          return (
            <li
              key={alert.id}
              className={`flex items-start gap-2.5 p-2.5 sm:p-3 rounded-2xl border ${style.box}`}
            >
              <span className="p-1.5 rounded-xl bg-slate-950/60 border border-white/15 flex-shrink-0">
                <AlertRowIcon alert={alert} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-xs sm:text-sm text-white">{alert.title}</strong>
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.pill}`}
                  >
                    {alert.severity}
                  </span>
                  {alert.when ? (
                    <span className={`text-[11px] font-bold ${style.text}`}>{alert.when}</span>
                  ) : null}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-200 leading-relaxed mt-0.5">
                  {alert.description}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
