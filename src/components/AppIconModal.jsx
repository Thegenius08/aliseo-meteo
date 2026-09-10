import React, { useEffect, useRef } from 'react';
import useLockBodyScroll from '../hooks/useLockBodyScroll';
import { X, Palette, RotateCcw, Check } from 'lucide-react';
import { APP_ICON_OPTIONS, APP_ICON_THEMES, getAppIconDef, getAppIconTheme } from '../services/appIcon';

export default function AppIconModal({ isOpen, onClose, value, onChange, onReset }) {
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

  const currentIcon = value?.icon ?? 'storm';
  const currentTheme = value?.theme ?? 'sky';
  const previewDef = getAppIconDef(currentIcon);
  const previewTheme = getAppIconTheme(currentTheme);
  const PreviewIcon = previewDef.Icon;

  return (
    <div
      className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="appicon-title"
        aria-describedby="appicon-desc"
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
              <h2 id="appicon-title" className="text-lg md:text-xl font-black text-white">
                Icona dell'app
              </h2>
              <p id="appicon-desc" className="text-xs text-slate-300">
                Cambia simbolo e colore. Si vede in alto nella barra e nella favicon del browser.
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Chiudi personalizzazione icona"
            className="p-2 rounded-full bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        {/* Anteprima */}
        <section aria-label="Anteprima icona" className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-4">
          <div
            className={`p-3.5 rounded-2xl bg-gradient-to-tr ${previewTheme.gradient} shadow-xl ${previewTheme.shadow} border border-white/20`}
            aria-hidden="true"
          >
            <PreviewIcon size={32} className="text-white" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-white">
              {previewDef.label} • {previewTheme.label}
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              Così appare nel logo in alto e come favicon della scheda browser.
            </p>
          </div>
        </section>

        {/* Simboli */}
        <section aria-labelledby="appicon-symbols" className="space-y-2">
          <h3 id="appicon-symbols" className="text-xs font-black uppercase tracking-wider text-slate-200">
            Simbolo
          </h3>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2" role="radiogroup" aria-label="Simbolo icona">
            {APP_ICON_OPTIONS.map(({ id, label, Icon }) => {
              const selected = currentIcon === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={label}
                  aria-label={`Icona ${label}`}
                  onClick={() => onChange({ icon: id })}
                  className={`relative p-3 rounded-2xl border flex flex-col items-center gap-1 transition active:scale-95 min-h-[64px] ${
                    selected
                      ? 'bg-sky-500/20 border-sky-400/60 shadow-md'
                      : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <Icon size={22} className={selected ? 'text-sky-200' : 'text-slate-200'} />
                  <span className="text-[10px] font-bold text-slate-300 leading-none">{label}</span>
                  {selected && (
                    <span className="absolute top-1 right-1 p-0.5 rounded-full bg-sky-500 text-white" aria-hidden="true">
                      <Check size={10} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Colori */}
        <section aria-labelledby="appicon-colors" className="space-y-2">
          <h3 id="appicon-colors" className="text-xs font-black uppercase tracking-wider text-slate-200">
            Colore
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Colore icona">
            {APP_ICON_THEMES.map((t) => {
              const selected = currentTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange({ theme: t.id })}
                  aria-label={`Colore ${t.label}`}
                  className={`flex items-center gap-2.5 p-2.5 rounded-2xl border transition active:scale-[0.98] min-h-[52px] ${
                    selected
                      ? 'bg-white/10 border-white/60 shadow-md'
                      : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${t.gradient} border border-white/30 flex-shrink-0`} aria-hidden="true" />
                  <span className="text-xs font-bold text-white">{t.label}</span>
                  {selected && <Check size={14} className="ml-auto text-emerald-300" aria-hidden="true" />}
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
            Ripristina originale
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
