import React from 'react';
import { X, Cpu, BarChart2, Globe2, Sparkles } from 'lucide-react';
import { MODEL_METADATA, MODEL_KEYS } from '../services/statisticalEngine';
import useLockBodyScroll from '../hooks/useLockBodyScroll';

export default function ModelInfoModal({ isOpen, onClose }) {
  useLockBodyScroll(isOpen);
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl animate-in fade-in duration-200">
      <div className="liquid-glass modal-panel border border-white/20 rounded-[2.5rem] max-w-3xl w-full custom-scrollbar shadow-2xl p-6 md:p-8 space-y-6 bg-slate-900/90">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Cpu size={22} />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">
                Architettura Multi-Fonte &amp; Consenso Statistico
              </h2>
              <p className="text-xs text-slate-300">
                Integrazione scientifica dei centri meteorologici italiani, europei e globali
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Chiudi guida"
            className="p-2 rounded-full bg-white/10 text-slate-300 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        {/* Philosophy Intro */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-500/15 to-indigo-500/15 border border-sky-500/30 space-y-2 text-sm text-slate-200">
          <div className="font-bold text-sky-300 flex items-center gap-1.5">
            <Sparkles size={16} />
            Perché aggregare tante fonti meteorologiche contemporaneamente?
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            In regioni geograficamente complesse come l'Italia (stretta tra le Alpi, la dorsale appenninica e due mari), i modelli globali a bassa risoluzione spesso falliscono nella previsione di piogge locali, venti di caduta (Föhn/Garbino) e temporali termoconvettivi.
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            <strong>Aliseo</strong> combina la sorgente ad altissima risoluzione per l'Italia (<strong>ItaliaMeteo ARPAE 2km</strong>), due <strong>Stime Italia derivate</strong> (miscele calcolate in app da modelli già presenti, non enti interrogati) e i supercomputer globali ed europei (<strong>ECMWF IFS + AIFS</strong>, <strong>ICON-EU/D2/Global/Seamless</strong>, <strong>GFS</strong>, <strong>Météo-France ARPEGE</strong>, <strong>GEM</strong>, <strong>UKMO</strong>, <strong>KNMI-AROME</strong>, <strong>DMI</strong>, <strong>MET Norway</strong>, <strong>JMA</strong>, <strong>CMA-GRAPES</strong>), con pesi differenziati per variabile (i convettivi pesano di più su pioggia e vento, ECMWF sulle temperature) e probabilità calibrata sul numero di modelli d'accordo, eliminando i falsi allarmi e calcolando la previsione più accurata e solida possibile.
          </p>
        </div>

        {/* 10 Models Breakdown */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Globe2 size={16} className="text-indigo-400" />
            Il Pool Modelli del Consenso ({MODEL_KEYS.length} voci, incluse 2 stime derivate)
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {MODEL_KEYS.map((key) => {
              const m = MODEL_METADATA[key];
              return (
                <div
                  key={key}
                  className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="text-2xl">{m.flag}</span>
                      <div>
                        <h4 className="font-bold text-sm text-white">{m.name}</h4>
                        <span className="text-[11px] text-slate-400">{m.agency}</span>
                      </div>
                    </div>
                    <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-white/10 text-sky-300 border border-white/20">
                      Peso: {Math.round(m.weight * 100)}%
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {m.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/5">
                    <span>Risoluzione: <strong className="text-slate-200">{m.resolution}</strong></span>
                    <span>Paese: <strong className="text-slate-200">{m.country}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Algorithm details */}
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2 text-xs text-slate-300">
          <h4 className="font-bold text-white flex items-center gap-1.5 text-sm">
            <BarChart2 size={16} className="text-teal-400" />
            Formula di Consenso &amp; Calcolo Outlier
          </h4>
          <ul className="space-y-1.5 pl-4 list-disc text-slate-300">
            <li>
              <strong>Media Ponderata:</strong> Pesi scientifici calibrati su base regionale ed affidabilità storica.
            </li>
            <li>
              <strong>Indice di Confidenza (0-100%):</strong> Funzione non-lineare basata sulla deviazione standard ($\sigma$). Se tutti i modelli predicono temperature con scarto &le; 0.35°C, la confidenza raggiunge il 98%.
            </li>
            <li>
              <strong>Rilevamento Outliers:</strong> Qualsiasi modello che devia di oltre 1.8 deviazioni standard dalla mediana viene automaticamente isolato ed etichettato come anomalia.
            </li>
          </ul>
        </div>

        <div className="text-center pt-2">
          <button
            onClick={onClose}
            className="px-8 py-3 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-extrabold text-sm rounded-2xl shadow-xl transition active:scale-95"
          >
            Ho Capito, Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
