import React, { useEffect, useRef } from 'react';
import { X, Palette, RotateCcw, Check } from 'lucide-react';
import { APP_THEMES, getAppThemeDef } from '../services/appTheme';
import useLockBodyScroll from '../hooks/useLockBodyScroll';

export default function ThemeModal({ isOpen, onClose, value, onChange, onReset }) {
  useLockBodyScroll(isOpen);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => closeRef.current?.focus(), 50);
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentTheme = value?.theme ?? 'sky';
  const previewDef = getAppThemeDef(currentTheme);

  return (
    <div
      className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-title"
        aria-describedby="theme-desc"
        className="liquid-glass modal-panel border border-white/20 rounded-[2rem] max-w-2xl w-full custom-scrollbar shadow-2xl p-5 md:p-7 space-y-5 bg-slate-900/90"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-violet-500/20 text-violet-300 border border-violet-500/30">
              <Palette size={22} />
            </div>
            <div>
              <h2 id="theme-title" className="text-lg md:text-xl font-black text-white">
                Colori ed effetti
              </h2>
              <p id="theme-desc" className="text-xs text-slate-300">
                Ricolora il cielo, il sole e gli accenti. L&apos;icona si cambia solo dalla cartella app-icon/.
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Chiudi personalizzazione colori"
            className="p-2 rounded-full bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        {/* Anteprima effetto */}
        <section
          aria-label="Anteprima tema"
          className="relative overflow-hidden p-4 rounded-2xl border border-white/10"
          style={{ filter: previewDef.canvasFilter === 'none' ? undefined : previewDef.canvasFilter }}
        >
          <div className={`absolute inset-0 bg-gradient-to-tr ${previewDef.gradient} opacity-60`} aria-hidden="true" />
          <div className="relative">
            <p className="font-bold text-sm text-white">
              {previewDef.label} — così cambia l&apos;atmosfera
            </p>
            <p className="text-xs text-slate-100 mt-0.5">
              {previewDef.description}. Si applica subito a tutto lo schermo.
            </p>
          </div>
        </section>

        {/* Colori */}
        <section aria-labelledby="theme-colors" className="space-y-2">
          <h3 id="theme-colors" className="text-xs font-black uppercase tracking-wider text-slate-200">
            Colore dominante
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Colore effetti">
            {APP_THEMES.map((t) => {
              const selected = currentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange({ theme: t.id })}
                  aria-label={`Tema ${t.label}`}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border transition active:scale-[0.98] min-h-[52px] ${
                    selected
                      ? 'bg-white/10 border-white/60 shadow-md'
                      : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${t.gradient} border border-white/30 flex-shrink-0`} aria-hidden="true" />
                  <span className="text-xs font-bold text-white text-left">
                    {t.label}
                    <span className="block text-[10px] font-medium text-slate-300">{t.description}</span>
                  </span>
                  {selected && <Check size={14} className="ml-auto text-emerald-300 flex-shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onReset}
            className="px-4 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition min-h-[44px]"
          >
            <RotateCcw size={15} />
            Torna al blu originale
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-8 py-2.5 rounded-2xl bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-400 hover:to-purple-500 text-white font-extrabold text-sm shadow-xl transition active:scale-95 min-h-[44px]"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
}
