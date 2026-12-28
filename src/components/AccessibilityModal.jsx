import React, { useEffect, useRef } from 'react';
import useLockBodyScroll from '../hooks/useLockBodyScroll';
import {
  X,
  Accessibility,
  Type,
  Minus,
  Plus,
  RotateCcw,
  Contrast,
  ZapOff,
  Bold,
  AlignJustify,
  BookOpen,
  Droplets,
  Underline,
  Focus,
  Cpu,
} from 'lucide-react';
import { countActiveA11y } from '../services/accessibility';
import { TIER_LABELS } from '../services/perfQuality';

function Toggle({ checked, onChange, label, description, icon: Icon, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      onClick={() => onChange(!checked)}
      className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition active:scale-[0.98] ${
        checked
          ? 'bg-sky-500/20 border-sky-400/60 shadow-md shadow-sky-500/10'
          : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
      }`}
    >
      <span className="flex items-start gap-2.5 min-w-0">
        <span
          className={`p-2 rounded-xl border flex-shrink-0 ${
            checked
              ? 'bg-sky-500/30 text-sky-200 border-sky-400/50'
              : 'bg-white/5 text-slate-300 border-white/10'
          }`}
        >
          <Icon size={16} />
        </span>
        <span className="min-w-0">
          <span className="block font-bold text-xs sm:text-sm text-white">{label}</span>
          {description && (
            <span className="block text-[11px] sm:text-xs text-slate-300 leading-relaxed mt-0.5">
              {description}
            </span>
          )}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors ${
          checked ? 'bg-sky-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export default function AccessibilityModal({ isOpen, onClose, settings, onChange, onReset, detectedQuality = 'high' }) {
  useLockBodyScroll(isOpen);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  const activeCount = countActiveA11y(settings);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => closeRef.current?.focus(), 50);
    function onKey(e) {
      if (e.key === 'Escape') onCloseRef.current();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const fontScale = settings?.fontScale ?? 100;
  const setFontScale = (v) => {
    const clamped = Math.min(150, Math.max(85, Math.round(v)));
    onChange({ fontScale: clamped });
  };

  const contrast = settings?.contrast ?? 'normal';
  const contrastOptions = [
    { id: 'normal', label: 'Normale', desc: 'Design Liquid Glass originale' },
    { id: 'high', label: 'Alto', desc: 'Testi bianchi, sfondi scuri solidi' },
    { id: 'ultra', label: 'Altissimo', desc: 'Nero/giallo, zero trasparenze' },
  ];

  const quality = settings?.quality ?? 'auto';
  const qualityOptions = [
    { id: 'auto', label: 'Automatica', desc: `Il telefono decide da solo (rilevato: ${TIER_LABELS[detectedQuality] || detectedQuality})` },
    { id: 'high', label: 'Alta', desc: 'Tutti gli effetti al massimo' },
    { id: 'medium', label: 'Media', desc: 'Meno particelle e sfocature' },
    { id: 'low', label: 'Bassa', desc: 'Massimo risparmio batteria' },
  ];

  return (
    <div
      className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="a11y-title"
        aria-describedby="a11y-desc"
        className="liquid-glass modal-panel border border-white/20 rounded-[2rem] max-w-2xl w-full custom-scrollbar shadow-2xl p-5 md:p-7 space-y-5 bg-slate-900/90"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-teal-500/20 text-teal-300 border border-teal-500/30">
              <Accessibility size={22} />
            </div>
            <div>
              <h2 id="a11y-title" className="text-lg md:text-xl font-black text-white flex items-center gap-2">
                Accessibilità
                {activeCount > 0 && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/25 text-teal-200 border border-teal-400/40 font-black uppercase">
                    {activeCount} attive
                  </span>
                )}
              </h2>
              <p id="a11y-desc" className="text-xs text-slate-300">
                Testo, contrasti, movimento e leggibilità. Salvato automaticamente.
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Chiudi pannello accessibilità"
            className="p-2 rounded-full bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sezione Testo */}
        <section aria-labelledby="a11y-text-heading" className="space-y-3">
          <h3 id="a11y-text-heading" className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Type size={15} className="text-sky-400" />
            Dimensione testo — {fontScale}%
          </h3>
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFontScale(fontScale - 5)}
                disabled={fontScale <= 85}
                aria-label="Riduci dimensione testo"
                className="p-2.5 rounded-xl bg-slate-900/70 border border-white/15 text-white hover:bg-slate-800 disabled:opacity-40 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <Minus size={16} />
              </button>
              <input
                type="range"
                min={85}
                max={150}
                step={5}
                value={fontScale}
                onChange={(e) => setFontScale(Number(e.target.value))}
                aria-label={`Dimensione testo ${fontScale} percento`}
                aria-valuetext={`${fontScale}%`}
                className="flex-1 accent-sky-400 h-2"
              />
              <button
                type="button"
                onClick={() => setFontScale(fontScale + 5)}
                disabled={fontScale >= 150}
                aria-label="Aumenta dimensione testo"
                className="p-2.5 rounded-xl bg-slate-900/70 border border-white/15 text-white hover:bg-slate-800 disabled:opacity-40 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset dimensione testo">
              {[85, 100, 115, 130, 150].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFontScale(v)}
                  aria-pressed={fontScale === v}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition min-h-[36px] ${
                    fontScale === v
                      ? 'bg-sky-500 text-white border-sky-400'
                      : 'bg-slate-900/60 text-slate-200 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  {v === 85 ? 'Piccolo' : v === 100 ? 'Normale' : v === 115 ? 'Grande' : v === 130 ? 'Molto grande' : 'Extra'} {v}%
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-300 border-t border-white/10 pt-2" aria-hidden="true">
              Anteprima: <strong className="text-white">Roma 24° — Sereno con schiarite pomeridiane.</strong>
            </p>
          </div>
        </section>

        {/* Sezione Contrasto */}
        <section aria-labelledby="a11y-contrast-heading" className="space-y-3">
          <h3 id="a11y-contrast-heading" className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Contrast size={15} className="text-amber-400" />
            Contrasto colori
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Livello di contrasto">
            {contrastOptions.map((o) => {
              const selected = contrast === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange({ contrast: o.id })}
                  className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] min-h-[64px] ${
                    selected
                      ? 'bg-amber-500/20 border-amber-400/60 shadow-md'
                      : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <span className="block font-bold text-xs sm:text-sm text-white">{o.label}</span>
                  <span className="block text-[11px] text-slate-300 mt-0.5 leading-snug">{o.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sezione Movimento */}
        <section aria-labelledby="a11y-motion-heading" className="space-y-2">
          <h3 id="a11y-motion-heading" className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <ZapOff size={15} className="text-purple-400" />
            Movimento e animazioni
          </h3>
          <Toggle
            checked={!!settings?.reduceMotion}
            onChange={(v) => onChange({ reduceMotion: v })}
            label="Riduci animazioni"
            description="Ferma canvas atmosferico, shimmer e transizioni. Rispetta anche l'impostazione di sistema."
            icon={ZapOff}
          />
        </section>

        {/* Sezione Qualità grafica */}
        <section aria-labelledby="a11y-quality-heading" className="space-y-3">
          <h3 id="a11y-quality-heading" className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <Cpu size={15} className="text-teal-400" />
            Qualità grafica
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Qualità grafica effetti">
            {qualityOptions.map((o) => {
              const selected = quality === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange({ quality: o.id })}
                  className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] min-h-[64px] ${
                    selected
                      ? 'bg-teal-500/20 border-teal-400/60 shadow-md'
                      : 'bg-slate-900/60 border-white/15 hover:bg-slate-800'
                  }`}
                >
                  <span className="block font-bold text-xs sm:text-sm text-white">{o.label}</span>
                  <span className="block text-[11px] text-slate-300 mt-0.5 leading-snug">{o.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sezione Leggibilità */}
        <section aria-labelledby="a11y-read-heading" className="space-y-2">
          <h3 id="a11y-read-heading" className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
            <BookOpen size={15} className="text-emerald-400" />
            Leggibilità e focus
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Toggle
              checked={!!settings?.boldText}
              onChange={(v) => onChange({ boldText: v })}
              label="Testo in grassetto"
              description="Aumenta il peso dei caratteri."
              icon={Bold}
            />
            <Toggle
              checked={!!settings?.wideSpacing}
              onChange={(v) => onChange({ wideSpacing: v })}
              label="Spaziatura ampia"
              description="Interlinea e spaziatura lettere maggiori."
              icon={AlignJustify}
            />
            <Toggle
              checked={!!settings?.readableFont}
              onChange={(v) => onChange({ readableFont: v })}
              label="Font leggibile"
              description="Carattere semplice tipo Verdana, anti-dislessia."
              icon={BookOpen}
            />
            <Toggle
              checked={!!settings?.reduceTransparency}
              onChange={(v) => onChange({ reduceTransparency: v })}
              label="Riduci trasparenze"
              description="Sfondi solidi al posto del vetro."
              icon={Droplets}
            />
            <Toggle
              checked={!!settings?.underlineLinks}
              onChange={(v) => onChange({ underlineLinks: v })}
              label="Sottolinea link"
              description="Evidenzia elementi cliccabili."
              icon={Underline}
            />
            <Toggle
              checked={!!settings?.highlightFocus}
              onChange={(v) => onChange({ highlightFocus: v })}
              label="Evidenzia focus tastiera"
              description="Contorno giallo spesso con Tab."
              icon={Focus}
            />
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
            Ripristina tutto
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-8 py-2.5 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 text-white font-extrabold text-sm shadow-xl transition active:scale-95 min-h-[44px]"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
}
