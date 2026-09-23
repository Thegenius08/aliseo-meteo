import React from 'react';
import { LocateFixed } from 'lucide-react';
import {
  buildTimeWindow,
  formatCursorLabel,
  formatCursorTime,
  CURSOR_STEP_MS,
} from '../services/weather/display/mapTime';

// Cursore temporale UNIFICATO della mappa (-30m osservato → +12h forecast).
// - valueMs null = live-follow su NOW (posizione iniziale); lo slider mostra NOW.
// - Scrubbando si fissa un istante: sat/radar mostrano il frame reale piu'
//   vicino senza superarlo; il ritorno a NOW riattiva il live.
// - La label riporta l'orario selezionato + orari EFFETTIVI dei layer.
export default function MapTimeCursor({
  nowMs,
  valueMs,
  isLive,
  onScrub,
  onGoLive,
  satTimeMs,
  radarTimeMs,
  timezone = 'auto',
}) {
  const { startMs, endMs } = buildTimeWindow(nowMs);
  const selectedMs = isLive ? nowMs : Math.min(Math.max(valueMs, startMs), endMs);
  return (
    <div className="liquid-glass rounded-2xl px-3 py-2.5 space-y-1.5" role="group" aria-label="Cursore temporale mappa">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-black text-white">
          {formatCursorLabel(selectedMs, nowMs, timezone)}
        </p>
        {!isLive && (
          <button
            type="button"
            onClick={onGoLive}
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-sky-500/25 border border-sky-400/50 text-sky-200 text-[10px] font-black"
            title="Torna all'ora attuale (live)"
          >
            <LocateFixed size={11} />
            Ora attuale
          </button>
        )}
      </div>
      <input
        type="range"
        min={startMs}
        max={endMs}
        step={CURSOR_STEP_MS}
        value={selectedMs}
        onChange={(e) => onScrub(Number(e.target.value))}
        className="w-full accent-sky-400"
        aria-label="Seleziona orario mappa"
        aria-valuetext={formatCursorLabel(selectedMs, nowMs, timezone)}
      />
      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 font-bold">
        <span>{formatCursorTime(startMs, nowMs, timezone)} · osservato</span>
        <span>
          {satTimeMs ? `Sat ${formatCursorTime(satTimeMs, nowMs, timezone)}` : 'Sat —'}
          {' · '}
          {radarTimeMs ? `Radar ${formatCursorTime(radarTimeMs, nowMs, timezone)}` : 'Radar —'}
        </span>
        <span>previsione · {formatCursorTime(endMs, nowMs, timezone)}</span>
      </div>
    </div>
  );
}
