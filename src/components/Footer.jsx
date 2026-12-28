import React from 'react';

const SOURCES = [
  'Stima Italia 1 (derivata)',
  'Stima Italia 2 (derivata)',
  '🇮🇹 ItaliaMeteo ARPAE 2km',
  '🇪🇺 ECMWF IFS 0.25°',
  '🇪🇺 ECMWF AIFS',
  '🇩🇪 ICON Seamless',
  '🇩🇪 ICON Global',
  '🇩🇪 ICON EU',
  '🇩🇪 ICON D2',
  '🇺🇸 GFS Seamless',
  '🇺🇸 GFS Global',
  '🇫🇷 Météo-France Seamless',
  '🇫🇷 ARPEGE World',
  '🇨🇦 GEM Seamless',
  '🇨🇦 GEM Global',
  '🇬🇧 UK Met Office',
  '🇳🇱 KNMI AROME',
  '🇩🇰 DMI Harmonie',
  '🇳🇴 MET Norway',
  '🇯🇵 JMA',
  '🇨🇳 CMA GRAPES',
];

/** Footer con crediti, fonti attive e accesso alla privacy. Solo presentazione. */
export default function Footer({ version, sourceCount = 0, onOpenPrivacy }) {
  // Timbro build (define di Vite; 'dev' nei test/durante npm run dev senza define).
  let buildId = 'dev';
  try {
    if (typeof __BUILD_ID__ !== 'undefined' && __BUILD_ID__) buildId = __BUILD_ID__;
  } catch {
    // ambiente senza define: resta 'dev', nessun impatto funzionale
  }
  return (
    <footer className="w-full relative z-30 pt-8 pb-[max(env(safe-area-inset-bottom,0px),2rem)] px-4 sm:px-6 md:px-8 border-t border-white/15 mt-12 bg-slate-950/50 backdrop-blur-2xl text-xs text-slate-400">
      <div className="max-w-7xl mx-auto flex flex-col items-center gap-5">
        <div className="flex flex-col items-center gap-2">
          <span className="text-lg font-black text-white tracking-tight text-contrast">Aliseo</span>
          <span className="flex items-center gap-2 text-xs text-slate-300">
            Version {version}
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-black uppercase tracking-wider">
              Beta
            </span>
          </span>
          <span className="text-[10px] text-slate-500 font-mono" title="Identificativo della build in esecuzione">
            build {buildId}
          </span>
          <span className="text-slate-300 text-xs">
            Motore statistico{sourceCount ? ` su ${sourceCount} fonti attive` : ' multi-fonte'} · elenco sotto: pool core configurato, non le sole fonti attive
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
          {SOURCES.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>

        <div className="pt-3 border-t border-white/10 w-full flex flex-col items-center gap-2">
          <p className="text-[11px] text-slate-400 text-center leading-relaxed">
            Dati meteo: <a className="underline underline-offset-2 hover:text-sky-300" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo.com</a> (CC BY 4.0, dati elaborati)
            {' '}• Radar: <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.rainviewer.com/" target="_blank" rel="noopener noreferrer">RainViewer</a>
            {' '}• Satellite: Contains modified <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.eumetsat.int/" target="_blank" rel="noopener noreferrer">EUMETSAT</a> Meteosat product {new Date().getFullYear()}
            {' '}• Mappe: <a className="underline underline-offset-2 hover:text-sky-300" href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>/<a className="underline underline-offset-2 hover:text-sky-300" href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> © <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>
            {' '}• Geocoding: <a className="underline underline-offset-2 hover:text-sky-300" href="https://www.bigdatacloud.com/" target="_blank" rel="noopener noreferrer">BigDataCloud</a>
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenPrivacy}
              className="text-[11px] font-bold text-slate-300 underline underline-offset-2 hover:text-white transition min-h-[32px] px-2"
            >
              Privacy e dati
            </button>
            <span className="text-sm font-black bg-gradient-to-r from-sky-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent tracking-widest uppercase">
              by Fvma
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
