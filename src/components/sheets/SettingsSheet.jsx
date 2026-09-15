import React from 'react';
import { AlertCircle, Settings as SettingsIcon } from 'lucide-react';
import Sheet from '../Sheet';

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
}) {
  const alertsSubtitle = alertsEnabled
    ? notifPermission === 'granted'
      ? 'Attive, anche a schermo spento'
      : 'Attive qui nell\u2019app'
    : 'Spente — avvisami di pioggia forte e fenomeni';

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

        <button type="button" onClick={onOpenInfo} className="ds-row-btn">
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Come funziona il consenso</span>
            <span className="block text-[11px] text-slate-400">Le {sourceCount || 21} fonti e la statistica</span>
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
      </div>
    </Sheet>
  );
}
