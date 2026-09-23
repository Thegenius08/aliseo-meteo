import React from 'react';

// Legenda meteorologica classica e dinamica: mostra SOLO i layer visibili,
// ognuno con la sua scala reale (mai la scala di un altro layer).
// - Satellite IR: scala di grigi (bianco = nubi alte/fredde, scuro = superficie).
// - Radar: scala riflettivita' classica azzurro→verde→giallo→rosso (dBZ).
// - Nubi previste: copertura 0-100% in scala di grigi (come il canvas).
// - Vento: scala di intensita' + valore corrente.
// Stile compatto liquid-glass, con unita', min/max e timestamp del dato.

function ScaleRow({ min, max, gradient, unit }) {
  return (
    <div>
      <div
        className="h-2 w-full rounded-full border border-white/20"
        style={{ background: gradient }}
        aria-hidden="true"
      />
      <div className="mt-0.5 flex justify-between text-[10px] text-slate-300 font-bold">
        <span>{min}</span>
        {unit && <span className="text-slate-500">{unit}</span>}
        <span>{max}</span>
      </div>
    </div>
  );
}

export default function MapLegend({
  showSatellite = false,
  showRadar = false,
  showForecast = false,
  showWind = false,
  satTimestamp = null,
  satSource = '',
  satResolution = '',
  satMode = 'day',
  radarTime = null,
  windSpeed = null,
}) {
  if (!showSatellite && !showRadar && !showForecast && !showWind) return null;
  return (
    <div className="liquid-glass rounded-2xl px-3 py-2.5 space-y-2.5" role="img" aria-label="Legenda dei layer meteorologici attivi">
      {showSatellite && (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-black text-white">
              Nubi (satellite{satMode === 'night' ? ', infrarosso' : ''})
            </p>
            {satTimestamp && <p className="text-[10px] text-slate-400">{satTimestamp}</p>}
          </div>
          {satMode === 'night' ? (
            <ScaleRow
              min="Superficie"
              max="Nubi alte"
              unit="IR"
              gradient="linear-gradient(90deg,#0b1020 0%,#3a4356 45%,#c8cfd8 75%,#ffffff 100%)"
            />
          ) : (
            <ScaleRow
              min="Superficie"
              max="Nubi"
              unit="VIS"
              gradient="linear-gradient(90deg,#2a2f38 0%,#6b7280 45%,#d1d5db 75%,#ffffff 100%)"
            />
          )}
          <p className="text-[10px] text-slate-500">
            Fonte: {satSource} · osservazione, non previsione{satResolution ? ` · ${satResolution}` : ''}
          </p>
        </div>
      )}
      {showRadar && (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-black text-white">Precipitazioni (radar)</p>
            {radarTime && <p className="text-[10px] text-slate-400">{radarTime}</p>}
          </div>
          <ScaleRow
            min="Deboli"
            max="Estreme"
            unit="dBZ"
            gradient="linear-gradient(90deg,#38bdf8 0%,#4ade80 35%,#facc15 60%,#f97316 80%,#ef4444 100%)"
          />
          <p className="text-[10px] text-slate-500">Blu ≈ deboli · rosso ≈ intense</p>
        </div>
      )}
      {showForecast && (
        <div className="space-y-1">
          <p className="text-[11px] font-black text-white">Nubi previste (modelli)</p>
          <ScaleRow
            min="0%"
            max="100%"
            unit="copertura"
            gradient="linear-gradient(90deg,rgba(148,163,184,0) 0%,rgba(120,138,160,0.5) 55%,rgba(60,74,95,0.85) 100%)"
          />
        </div>
      )}
      {showWind && (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-black text-white">Vento</p>
            {windSpeed !== null && windSpeed !== undefined && (
              <p className="text-[10px] text-slate-300 font-bold">{Math.round(windSpeed)} km/h attuali</p>
            )}
          </div>
          <ScaleRow
            min="Calma"
            max="Forte"
            unit="km/h"
            gradient="linear-gradient(90deg,#475569 0%,#38bdf8 45%,#fbbf24 100%)"
          />
        </div>
      )}
    </div>
  );
}
