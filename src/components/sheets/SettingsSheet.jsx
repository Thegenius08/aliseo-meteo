import React from 'react';
import { AlertCircle, Settings as SettingsIcon, Droplets, Sparkles, MonitorSmartphone, Terminal, BellRing } from 'lucide-react';
import Sheet from '../Sheet';
import { useLiquidGlass } from '../glass/index.js';

/**
 * Sheet impostazioni: allerte, accessibilità, guida, privacy.
 * Le voci aprono i rispettivi modali; qui non vive stato, solo presentazione.
 */
export default function SettingsSheet({
  open,
  onClose,
  version,
  sourceCount,
  alertsEnabled,
  notifPermission,
  onToggleAlerts,
  onOpenA11y,
  onOpenInfo,
  onOpenPrivacy,
  onOpenNotifications,
  onOpenDeveloper,
}) {
  const alertsSubtitle = alertsEnabled
    ? notifPermission === 'granted'
      ? 'Attive, anche a schermo spento'
      : 'Attive qui nell\u2019app'
    : 'Spente — avvisami di pioggia forte e fenomeni';

  const { mode, intensity, effective, supported, lensAllowed, setMode, setIntensity } = useLiquidGlass();

  const modeOptions = [
    { value: 'auto', label: 'Automatico', desc: 'Scelta dal dispositivo', icon: MonitorSmartphone },
    { value: 'glass', label: 'Liquid Glass', desc: 'Rifrazione reale', icon: Droplets },
    { value: 'classic', label: 'Classico', desc: 'Stile solido', icon: Sparkles },
  ];

  const intensityOptions = [
    { value: 'soft', label: 'Leggera' },
    { value: 'normal', label: 'Normale' },
    { value: 'intense', label: 'Intensa' },
  ];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Impostazioni"
      subtitle={`Aliseo ${version} • beta`}
      icon={(
        <span className="p-2 rounded-xl bg-slate-500/20 text-slate-200 border border-white/20 flex-shrink-0">
          <SettingsIcon size={18} />
        </span>
      )}
    >
      <div className="space-y-2">
        {/* Aspetto → Liquid Glass */}
        <section aria-label="Aspetto Liquid Glass" className="lg-surface rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
              <Droplets size={16} />
            </span>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-black text-white">Aspetto → Liquid Glass</h3>
              <p className="text-[11px] text-slate-400">
                {effective === 'glass'
                  ? (lensAllowed ? 'Attivo: lente con rifrazione reale' : 'Attivo: vetro leggero')
                  : 'Classico: superfici solide'}
                {!supported ? ' • browser senza blur: uso superfici solide' : ''}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={effective === 'glass' && mode !== 'auto'}
              aria-label="Liquid Glass"
              onClick={() => setMode(effective === 'glass' ? 'classic' : 'glass')}
              className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors min-h-[24px] ${effective === 'glass' ? 'bg-sky-500' : 'bg-slate-700'}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${effective === 'glass' ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>

          <div role="radiogroup" aria-label="Modalità Liquid Glass" className="grid grid-cols-3 gap-1.5">
            {modeOptions.map((opt) => {
              const active = mode === opt.value;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(opt.value)}
                  className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border text-center transition min-h-[64px] ${active ? 'bg-sky-500/25 border-sky-400/60 text-sky-100' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'}`}
                >
                  <Icon size={16} className={active ? 'text-sky-300' : 'text-slate-400'} />
                  <span className="text-[11px] font-black leading-tight">{opt.label}</span>
                  <span className="text-[10px] opacity-80 leading-tight">{opt.desc}</span>
                </button>
              );
            })}
          </div>

          <div>
            <p id="lg-intensity-label" className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
              Intensità
            </p>
            <div role="radiogroup" aria-labelledby="lg-intensity-label" className="grid grid-cols-3 gap-1.5">
              {intensityOptions.map((opt) => {
                const active = intensity === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setIntensity(opt.value)}
                    className={`px-2 py-2 rounded-xl border text-[12px] font-bold transition min-h-[40px] ${active ? 'bg-sky-500/25 border-sky-400/60 text-white' : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <button
          type="button"
          role="switch"
          aria-checked={alertsEnabled}
          onClick={onToggleAlerts}
          className="ds-row-btn"
        >
          <span className="p-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-400/40 flex-shrink-0">
            <AlertCircle size={16} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-bold text-white">Allerte meteo</span>
            <span className="block text-[11px] text-slate-400">{alertsSubtitle}</span>
          </span>
          <span
            aria-hidden="true"
            className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors ${alertsEnabled ? 'bg-sky-500' : 'bg-slate-700'}`}
          >
            <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${alertsEnabled ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </button>

        <button type="button" onClick={onOpenA11y} className="ds-row-btn">
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Accessibilità e qualità grafica</span>
            <span className="block text-[11px] text-slate-400">Testo, contrasto, animazioni, prestazioni</span>
          </span>
          <span aria-hidden="true" className="text-slate-500">›</span>
        </button>

        {/* Avvisi e funzioni iOS (notifiche locali native) */}
        <button type="button" onClick={onOpenNotifications} className="ds-row-btn">
          <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
            <BellRing size={16} />
          </span>
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Avvisi e funzioni iOS</span>
            <span className="block text-[11px] text-slate-400">Notifiche locali, categorie, soglie</span>
          </span>
          <span aria-hidden="true" className="text-slate-500">›</span>
        </button>

        <button type="button" onClick={onOpenInfo} className="ds-row-btn">
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Come funziona il consenso</span>
            <span className="block text-[11px] text-slate-400">{sourceCount ? `Le ${sourceCount} fonti e la statistica` : 'Le fonti e la statistica'}</span>
          </span>
          <span aria-hidden="true" className="text-slate-500">›</span>
        </button>

        <button type="button" onClick={onOpenPrivacy} className="ds-row-btn">
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Privacy e dati</span>
            <span className="block text-[11px] text-slate-400">Cosa raccoglie l&apos;app e dove va a finire</span>
          </span>
          <span aria-hidden="true" className="text-slate-500">›</span>
        </button>

        {onOpenDeveloper && (
          <button type="button" onClick={onOpenDeveloper} className="ds-row-btn opacity-70">
            <span className="p-2 rounded-xl bg-slate-500/20 text-slate-300 border border-white/15 flex-shrink-0">
              <Terminal size={16} />
            </span>
            <span className="flex-1 min-w-0 text-left">
              <span className="block text-sm font-bold text-white">Sviluppatori</span>
              <span className="block text-[11px] text-slate-400">Diagnostica locale</span>
            </span>
            <span aria-hidden="true" className="text-slate-500">›</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}
