import React from 'react';
import { CloudLightning, Heart, HelpCircle, Thermometer, AlertCircle } from 'lucide-react';
import { isAlertsEnabled, setAlertsEnabled } from '../services/weatherApi';

export default function Navbar({
  unit = 'C',
  onToggleUnit,
  favoritesCount = 0,
  onOpenFavorites,
  onOpenInfo
}) {
  const [alertsEnabled, setAlertsEnabledState] = React.useState(isAlertsEnabled());

  return (
    <header className="w-full relative z-40 pt-[max(env(safe-area-inset-top,0px),1rem)] pb-2 sm:pb-3 px-3 sm:px-6 md:px-8">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Logo in iOS style */}
        <div
          className="flex items-center space-x-2 sm:space-x-3 group cursor-pointer select-none touch-manipulation min-w-0"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          role="button"
          tabIndex={0}
          title="Torna in alto"
        >
          <div className="relative p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-sky-400 to-blue-600 shadow-xl shadow-sky-500/25 border border-white/20 group-hover:scale-105 transition-transform duration-300 flex-shrink-0">
            <CloudLightning size={20} className="text-white sm:w-[22px] sm:h-[22px]" />
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 sm:h-3 sm:w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-full w-full bg-amber-500"></span>
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <span className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                Meteo<span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-teal-200 to-amber-200">Consensus</span>
              </span>
              <span className="inline-flex items-center px-1.5 sm:px-2 py-0.2 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-sky-400/20 text-sky-200 border border-sky-400/30 flex-shrink-0">
                10 Fonti
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-300 font-medium hidden sm:block truncate">
              Motore Statistico Multi-Modello (3BMeteo, ECMWF, GFS, ICON...)
            </p>
          </div>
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
            title="Come calcoliamo la statistica su 10 fonti"
            aria-label="Guida algoritmo"
          >
            <HelpCircle size={15} className="flex-shrink-0" />
            <span className="hidden lg:inline font-bold">Come Funziona</span>
          </button>

          {/* Alerts Toggle Button */}
          <button
            onClick={() => {
                const enabled = !alertsEnabled;
                setAlertsEnabled(enabled);
                setAlertsEnabledState(enabled);
                if (enabled && Notification.permission !== 'granted') {
                  Notification.requestPermission();
                }
              }}
            className="h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full bg-gradient-to-r from-rose-400/25 to-amber-500/25 hover:from-rose-400/35 hover:to-amber-500/35 border border-rose-400/40 text-xs font-bold text-rose-200 flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 touch-manipulation select-none"
            title="Abilita/disabilita allerte meteo"
          >
            <AlertCircle size={15} className="flex-shrink-0" />
            <span className="hidden lg:inline font-bold">Allerte</span>
          </button>
        </div>
      </div>
    </header>
  );
}
