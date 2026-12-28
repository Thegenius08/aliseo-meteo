import React from 'react';
import { ShieldCheck, AlertTriangle, Activity, Sparkles, Info, CheckCircle2 } from 'lucide-react';

export default function ConsensusGauge({ confidence, stdDev, outliers = [], sourceCount = 0, onOpenInfo }) {
  const sources = Number.isFinite(sourceCount) ? Math.max(0, sourceCount) : 0;
  const hasScore = Number.isFinite(confidence?.score) && confidence.score > 0;
  const score = hasScore ? Math.min(100, Math.max(0, Math.round(confidence.score))) : 0;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  let strokeColor = '#34D399'; // Emerald
  if (score < 65) strokeColor = '#F43F5E'; // Rose
  else if (score < 80) strokeColor = '#FBBF24'; // Amber
  else if (score < 90) strokeColor = '#38BDF8'; // Sky

  return (
    <div className="liquid-glass p-4 sm:p-6 md:p-7 rounded-2xl sm:rounded-3xl md:rounded-[2.5rem] relative overflow-hidden flex flex-col justify-between min-h-[280px] sm:min-h-[350px]">
      {/* Background glow */}
      <div
        className="absolute -right-12 -bottom-12 w-48 h-48 rounded-full blur-3xl opacity-30 pointer-events-none"
        style={{ backgroundColor: strokeColor }}
      />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 rounded-xl sm:rounded-2xl bg-sky-500/25 text-sky-300 border border-sky-400/40 shadow-md">
            <ShieldCheck size={18} className="sm:w-5 sm:h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-white text-xs sm:text-sm uppercase tracking-wider text-contrast">
              Accordo modelli
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-200 font-medium text-contrast-subtle">
              Quanto i modelli dicono la stessa cosa{sources ? ` (${sources} fonti attive)` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-label="Dettagli accordo modelli"
          onClick={onOpenInfo}
          className="p-1.5 sm:p-2 rounded-full bg-slate-900/60 hover:bg-slate-800 text-slate-100 border border-white/20 transition active:scale-90"
          title={sources ? `Dettagli sul calcolo statistico a ${sources} fonti` : 'Dettagli sul calcolo statistico'}
        >
          <Info size={15} />
        </button>
      </div>

      {/* Radial Gauge & Percentage */}
      <div className="my-auto py-2 sm:py-3 flex items-center justify-center gap-4 sm:gap-6">
        <div className="relative flex items-center justify-center flex-shrink-0">
          <svg className="w-28 h-28 transform -rotate-90 filter drop-shadow-[0_0_12px_rgba(56,189,248,0.4)]" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r={radius}
              stroke="rgba(255, 255, 255, 0.15)"
              strokeWidth="8"
              fill="transparent"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              stroke={strokeColor}
              strokeWidth="8"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
              className="transition-all duration-1000 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-3xl font-black text-white tracking-tight leading-none text-contrast">
              {hasScore ? `${score}%` : '—'}
            </span>
            <span className="text-[10px] font-black text-sky-300 uppercase tracking-widest mt-1 text-contrast-subtle">
              Fiducia
            </span>
          </div>
        </div>

        {/* Status text with high contrast */}
        <div className="flex-1 space-y-2">
          <span className={`inline-block px-3.5 py-1 text-xs font-black rounded-full border shadow-md ${confidence?.badgeBg || 'bg-sky-500/30 text-sky-200 border-sky-400/50'}`}>
            {hasScore ? (confidence?.label || '—') : 'Dato non disponibile'}
          </span>
          <p className="text-xs text-slate-100 font-medium leading-relaxed text-contrast-subtle">
            {hasScore ? (confidence?.description || '—') : 'Accordo non calcolabile: dati insufficienti.'}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <div className="flex items-center gap-1.5 bg-slate-900/60 border border-white/15 px-2.5 py-1 rounded-xl text-slate-200 shadow-sm">
              <Activity size={13} className="text-sky-400" />
              <span>Scarto: <strong className="text-white font-bold">{Number.isFinite(stdDev) ? `±${stdDev.toFixed(1).replace('.', ',')}°C` : '—'}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-900/60 border border-white/15 px-2.5 py-1 rounded-xl text-slate-200 shadow-sm">
              <Sparkles size={13} className="text-amber-400" />
              <span>Pool: <strong className="text-white font-bold">{sources ? `${sources} Fonti` : 'Multi-fonte'}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Outlier Alert or Perfect Alignment badge */}
      {outliers && outliers.length > 0 ? (
        <div className="p-3 bg-amber-500/20 border border-amber-400/50 rounded-2xl flex items-start space-x-2 text-xs text-amber-100 shadow-md">
          <AlertTriangle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold text-amber-300">Anomalia Rilevata: </span>
            {outliers.map((o, idx) => (
              <span key={idx} className="font-semibold text-slate-100">
                {o.modelName} stima uno scarto di {o.diff}°C rispetto alla mediana.
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-2.5 bg-slate-900/60 rounded-2xl flex items-center justify-between text-xs text-slate-100 border border-white/15 shadow-sm">
          <div className="flex items-center space-x-2 text-emerald-300 font-extrabold">
            <CheckCircle2 size={16} />
            <span>{sources > 0 && hasScore ? 'Nessun modello anomalo' : 'Dato non disponibile'}</span>
          </div>
          <span className="text-xs font-bold text-slate-300">{sources ? `Accordo su ${sources} fonti` : '0 fonti attive'}</span>
        </div>
      )}
    </div>
  );
}
