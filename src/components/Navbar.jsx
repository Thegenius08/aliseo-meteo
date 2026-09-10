import React from 'react';
import { Heart, HelpCircle, Thermometer, AlertCircle, Accessibility, Pencil } from 'lucide-react';
import { getAppIconDef, getAppIconTheme } from '../services/appIcon';

export default function Navbar({
  unit = 'C',
  onToggleUnit,
  favoritesCount = 0,
  onOpenFavorites,
  onOpenInfo,
  onOpenAccessibility,
  a11yActive = false,
  appIcon = { icon: 'storm', theme: 'sky' },
  onOpenIconSettings,
  alertsEnabled = false,
  alertsCount = 0,
  alertsPermission = 'default',
  onToggleAlerts
}) {
  const iconDef = getAppIconDef(appIcon?.icon);
  const iconTheme = getAppIconTheme(appIcon?.theme);
  const BrandIcon = iconDef.Icon;
  const alertsBlocked = alertsPermission === 'denied';
  const alertsTitle = alertsBlocked
    ? 'Notifiche bloccate dal browser: sbloccale nelle impostazioni del sito'
    : alertsEnabled
      ? `Avvisi allerta meteo attivi${alertsCount > 0 ? ` (${alertsCount} in corso)` : ''} — tocca per disattivare`
      : 'Attiva gli avvisi di allerta meteo per la tua posizione';

  return (
    <header className="w-full relative z-40 pt-[max(env(safe-area-inset-top,0px),1rem)] pb-2 sm:pb-3 px-3 sm:px-6 md:px-8">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Logo in iOS style — icona personalizzabile */}
        <div
          className="flex items-center space-x-2 sm:space-x-3 group select-none touch-manipulation min-w-0"
        >
          <button
            onClick={onOpenIconSettings}
            title="Personalizza icona app"
            aria-label={`Personalizza icona app (attuale: ${iconDef.label}, ${iconTheme.label})`}
            className={`relative p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-gradient-to-tr ${iconTheme.gradient} shadow-xl ${iconTheme.shadow} border border-white/20 group-hover:scale-105 transition-transform duration-300 flex-shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center`}
          >
            <BrandIcon size={20} className="text-white sm:w-[22px] sm:h-[22px]" />
            <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-slate-950/90 border border-white/30 text-slate-200" aria-hidden="true">
              <Pencil size={9} />
            </span>
          </button>

          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            title="Torna in alto"
            aria-label="Torna in alto"
            className="min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <span className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                Meteo<span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-teal-200 to-amber-200">Consensus</span>
              </span>
              <span className="inline-flex items-center px-1.5 sm:px-2 py-0.2 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-sky-400/20 text-sky-200 border border-sky-400/30 flex-shrink-0">
                20 Fonti • Beta
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-300 font-medium hidden sm:block truncate">
              Motore Statistico Multi-Modello (3BMeteo, ECMWF, GFS, ICON...)
            </p>
          </button>
        </div>

        {/* Right Action Pills - Ergonomic touch targets for iPhone & mobile (min 44px) */}
        <div className="flex items-center space-x-1.5 sm:space-x-2.5 flex-shrink-0">
          {/* Unit Toggle °C / °F */}
          <button
            onClick={onToggleUnit}
            className="h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full liquid-glass-card text-xs font-bold text-slate-100 flex items-center justify-center space-x-1 shadow-md transition active:scale-90 hover:bg-white/15 touch-manipulation border border-white/20 select-none"
            title="Cambia unità di misura temperatura"
            aria-label="Cambia unità di misura"
          >
            <Thermometer size={15} className="text-amber-400 flex-shrink-0" />
            <span className="font-black">°{unit}</span>
          </button>

          {/* Favorites Button */}
          <button
            onClick={onOpenFavorites}
            className="h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full liquid-glass-card text-xs font-bold text-slate-100 flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 hover:bg-white/15 touch-manipulation border border-white/20 select-none"
            title="Apri città preferite"
            aria-label="Città preferite"
          >
            <Heart size={15} className="text-rose-400 fill-rose-400/20 flex-shrink-0" />
            <span className="hidden md:inline font-bold">Preferiti</span>
            {favoritesCount > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-rose-500 text-white font-black">
                {favoritesCount}
              </span>
            )}
          </button>

          {/* Model Info Guide Button */}
          <button
            onClick={onOpenInfo}
            className="h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full bg-gradient-to-r from-sky-400/25 to-indigo-500/25 hover:from-sky-400/35 hover:to-indigo-500/35 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 touch-manipulation select-none"
            title="Come calcoliamo la statistica su 20 fonti"
            aria-label="Guida algoritmo"
          >
            <HelpCircle size={15} className="flex-shrink-0" />
            <span className="hidden lg:inline font-bold">Come Funziona</span>
          </button>

          {/* Accessibility Button */}
          <button
            onClick={onOpenAccessibility}
            className={`relative h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full border text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 touch-manipulation select-none ${
              a11yActive
                ? 'bg-gradient-to-r from-teal-400/35 to-emerald-500/35 border-teal-300/60 text-teal-100'
                : 'bg-gradient-to-r from-teal-400/25 to-emerald-500/25 hover:from-teal-400/35 hover:to-emerald-500/35 border-teal-400/40 text-teal-200'
            }`}
            title="Accessibilità: testo, contrasto, animazioni"
            aria-label="Apri impostazioni accessibilità"
            aria-pressed={a11yActive}
          >
            <Accessibility size={15} className="flex-shrink-0" />
            <span className="hidden lg:inline font-bold">Accessibilità</span>
            {a11yActive && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-300 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-teal-400 border border-white/60"></span>
              </span>
            )}
          </button>

          {/* App Icon (rappresentazione in alto a destra) */}
          <button
            onClick={onOpenIconSettings}
            title={`Icona app: ${iconDef.label} • ${iconTheme.label} — tocca per personalizzare`}
            aria-label={`Icona app attuale ${iconDef.label}, tocca per personalizzare`}
            className={`h-10 min-w-[44px] px-2.5 rounded-full border flex items-center justify-center gap-1.5 shadow-md transition active:scale-90 touch-manipulation select-none bg-gradient-to-tr ${iconTheme.gradient} border-white/30`}
          >
            <BrandIcon size={16} className="text-white flex-shrink-0" />
            <span className="hidden xl:inline text-[11px] font-black text-white/90">Icona</span>
          </button>

          {/* Alerts Toggle Button — avvisi sulla posizione attuale */}
          <button
            onClick={onToggleAlerts}
            aria-pressed={alertsEnabled}
            aria-label={alertsTitle}
            title={alertsTitle}
            className={`relative h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full border text-xs font-bold flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 touch-manipulation select-none ${
              alertsEnabled
                ? 'bg-gradient-to-r from-rose-500/40 to-amber-500/40 border-rose-300/60 text-white'
                : 'bg-gradient-to-r from-rose-400/25 to-amber-500/25 hover:from-rose-400/35 hover:to-amber-500/35 border-rose-400/40 text-rose-200'
            }`}
          >
            <AlertCircle size={15} className="flex-shrink-0" />
            <span className="hidden lg:inline font-bold">Allerte</span>
            {alertsEnabled && alertsCount > 0 && (
              <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-rose-500 text-white font-black">
                {alertsCount}
              </span>
            )}
            {alertsBlocked && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3" aria-hidden="true">
                <span className="relative inline-flex rounded-full h-3 w-3 bg-slate-400 border border-white/60"></span>
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
