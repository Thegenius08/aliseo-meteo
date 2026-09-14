import React from 'react';
import { uncertaintyFor, horizonNote } from '../services/uncertainty';
import { formatDayName } from '../utils/formatters';

const DOT = {
  1: 'bg-emerald-400',
  2: 'bg-amber-400',
  3: 'bg-rose-400',
};

/**
 * Quanto fidarsi giorno per giorno: accordo modelli + distanza temporale.
 * Niente percentuali di accuratezza: solo coerenza onesta.
 */
export default function ReliabilityStrip({ daily = [] }) {
  const days = daily.slice(0, 7);
  if (days.length === 0) return null;
  const note = horizonNote(days.length - 1);

  return (
    <section aria-label="Affidabilità per giorno" className="liquid-glass p-4 sm:p-5 md:p-6 rounded-2xl sm:rounded-3xl">
      <h2 className="ds-eyebrow">Quanto fidarsi, giorno per giorno</h2>
      <ul className="mt-3 space-y-2">
        {days.map((d, i) => {
          const u = uncertaintyFor((d.maxTempStdDev + d.minTempStdDev) / 2, i);
          return (
            <li key={d.time || i} className="flex items-center gap-2.5 text-xs sm:text-sm">
              <span className="w-20 flex-shrink-0 font-bold text-slate-200 truncate">
                {formatDayName(d.time, i)}
              </span>
              <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${DOT[u.level]}`} aria-hidden="true" />
              <span className="font-bold text-white flex-shrink-0">{u.label}</span>
              <span className="text-slate-400 truncate hidden sm:inline">{u.hint}</span>
            </li>
          );
        })}
      </ul>
      {note && <p className="mt-3 text-[11px] text-slate-400 leading-relaxed">{note}</p>}
    </section>
  );
}
