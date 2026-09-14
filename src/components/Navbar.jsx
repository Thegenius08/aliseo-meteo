import React from 'react';
import { HelpCircle, Thermometer, AlertCircle, Accessibility, Palette, Menu, CloudLightning, Search, Navigation, Settings } from 'lucide-react';
import { getAppThemeDef } from '../services/appTheme';
import { isAutoGpsEnabled } from '../services/weatherApi';

export default function Navbar({
  unit = 'C',
  onToggleUnit,
  onOpenInfo,
  onOpenAccessibility,
  a11yActive = false,
  theme = 'sky',
  customIconUrl = null,
  onOpenThemeSettings,
  alertsEnabled = false,
  alertsCount = 0,
  alertsPermission = 'default',
  onToggleAlerts,
  sourceCount = 0,
  onOpenSearch,
  onOpenSettings,
  onLocateGps,
  gpsLocating = false,
  currentLocation = null
}) {
  const themeDef = getAppThemeDef(theme);
  const gpsActive = isAutoGpsEnabled() || currentLocation?.isGps;
  const alertsBlocked = alertsPermission === 'denied';
  const alertsTitle = alertsBlocked
    ? 'Notifiche bloccate dal browser: sbloccale nelle impostazioni del sito'
    : alertsEnabled
      ? `Avvisi allerta meteo attivi${alertsCount > 0 ? ` (${alertsCount} in corso)` : ''} — tocca per disattivare`
      : 'Attiva gli avvisi di allerta meteo per la tua posizione';

  // Menu compatto da telefono: le azioni secondarie stanno nel pannello,
  // restano fuori solo unità + preferiti per non schiacciare tutto.
  // Il pannello è fixed con z-48 dedicato: esce dallo stacking dell'header e
  // niente (barra ricerca, schede) può più coprirlo o tagliarlo.
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [menuPos, setMenuPos] = React.useState({ top: 80, right: 12 });
  const menuRef = React.useRef(null);
  const menuBtnRef = React.useRef(null);
  React.useEffect(() => {
    if (!menuOpen) return undefined;
    const place = () => {
      const r = menuBtnRef.current?.getBoundingClientRect();
      if (r) {
        setMenuPos({
          top: Math.round(r.bottom + 8),
          right: Math.max(8, Math.round(window.innerWidth - r.right)),
        });
      }
    };
    place();
    window.addEventListener('resize', place);
    // L'header scorre via con la pagina: a quel punto il pannello si chiude
    const onScroll = () => setMenuOpen(false);
    window.addEventListener('scroll', onScroll, { passive: true });
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);
  const closeMenu = () => setMenuOpen(false);

  const menuRowClass =
    'w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left transition active:scale-[0.98] hover:bg-white/10 min-h-[48px] touch-manipulation';

  return (
    <header className="w-full relative z-[45] pt-[max(env(safe-area-inset-top,0px),1rem)] pb-2 sm:pb-3 px-3 sm:px-6 md:px-8">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Brand Logo in iOS style — icona personalizzabile */}
        <div
          className="flex items-center space-x-2 sm:space-x-3 group select-none touch-manipulation min-w-0"
        >
          <div
            role="img"
            aria-label="Logo Aliseo"
            className={`relative flex-shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center ${
              customIconUrl
                ? 'bg-transparent border-0 shadow-none p-0'
                : `p-2 sm:p-2.5 rounded-xl sm:rounded-2xl shadow-xl border border-white/20 bg-gradient-to-tr ${themeDef.gradient} ${themeDef.shadow}`
            }`}
          >
            {customIconUrl ? (
              <img src={customIconUrl} alt="" className="w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] object-cover" />
            ) : (
              <CloudLightning size={20} className="text-white sm:w-[22px] sm:h-[22px]" />
            )}
          </div>

          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            title="Torna in alto"
            aria-label="Torna in alto"
            className="min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <span className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                Aliseo
              </span>
              <span className="hidden min-[400px]:inline-flex items-center px-1.5 sm:px-2 py-0.2 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-sky-400/20 text-sky-200 border border-sky-400/30 flex-shrink-0">
                {sourceCount || 21} Fonti • Beta
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-300 font-medium hidden sm:block truncate">
              Motore Statistico Multi-Modello (3BMeteo, ECMWF, GFS, ICON...)
            </p>
          </button>
        </div>

        {/* Right Action Pills - Ergonomic touch targets for iPhone & mobile (min 44px).
            Su telefono restano fuori solo unità + preferiti + menu: le altre
            azioni vivono nel pannello a scomparsa per non schiacciarsi. */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 flex-shrink-0">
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

          {/* Azioni secondarie inline solo da tablet/desktop in su */}
          <div className="hidden md:flex items-center space-x-2">

          {/* Model Info Guide Button */}
          <button
            onClick={onOpenInfo}
            className="h-10 min-w-[44px] px-3 sm:px-3.5 rounded-full bg-gradient-to-r from-sky-400/25 to-indigo-500/25 hover:from-sky-400/35 hover:to-indigo-500/35 border border-sky-400/40 text-xs font-bold text-sky-200 flex items-center justify-center space-x-1.5 shadow-md transition active:scale-90 touch-manipulation select-none"
            title="Come calcoliamo la statistica su 21 fonti"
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

          {/* Tema colori: ricolora gli effetti atmosferici a schermo */}
          <button
            onClick={onOpenThemeSettings}
            title={`Colori ed effetti: ${themeDef.label} — tocca per cambiare`}
            aria-label={`Colori ed effetti, tema attuale ${themeDef.label}, tocca per cambiare`}
            className={`h-10 min-w-[44px] px-2.5 rounded-full border flex items-center justify-center gap-1.5 shadow-md transition active:scale-90 touch-manipulation select-none border-white/30 bg-gradient-to-tr ${themeDef.gradient}`}
          >
            <Palette size={16} className="text-white flex-shrink-0" />
            <span className="hidden xl:inline text-[11px] font-black text-white/90">Tema</span>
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

          {/* Menu azioni: cerca, posizione e resto, su ogni schermo */}
          <div className="relative" ref={menuRef}>
            <button
              ref={menuBtnRef}
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Chiudi menu azioni' : 'Apri menu azioni'}
              title="Altre azioni"
              className={`h-11 min-w-[44px] px-3 rounded-full text-slate-100 flex items-center justify-center shadow-md transition active:scale-90 touch-manipulation border select-none ${
                menuOpen
                  ? 'bg-sky-500/40 border-sky-300/60'
                  : 'liquid-glass-card hover:bg-white/15 border-white/20'
              }`}
            >
              <Menu size={18} className="flex-shrink-0" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Azioni app"
                className="fixed max-w-[78vw] max-h-[70dvh] overflow-y-auto custom-scrollbar rounded-2xl bg-slate-900/95 backdrop-blur-2xl border border-white/25 shadow-2xl shadow-black/60 p-2 space-y-1 z-[48]"
                style={{ top: menuPos.top, right: menuPos.right, width: '17rem' }}
              >
                <button
                  role="menuitem"
                  onClick={() => { onOpenSearch(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
                    <Search size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Cerca località</span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      Città, preferiti, zone recenti
                    </span>
                  </span>
                </button>

                <button
                  role="menuitem"
                  onClick={() => { onLocateGps(); closeMenu(); }}
                  className={menuRowClass}
                  disabled={gpsLocating}
                >
                  <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex-shrink-0">
                    <Navigation size={16} className={gpsActive ? 'fill-emerald-300' : ''} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">
                      {gpsLocating ? 'Localizzo…' : 'La mia posizione'}
                    </span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      {gpsActive ? 'GPS attivo e aggiornato' : 'Usa il GPS del telefono'}
                    </span>
                  </span>
                </button>

                <button
                  role="menuitem"
                  onClick={() => { onOpenSettings(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-slate-500/20 text-slate-200 border border-white/25 flex-shrink-0">
                    <Settings size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Impostazioni</span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      Allerte, accessibilità, tema, privacy
                    </span>
                  </span>
                </button>

                <button
                  role="menuitem"
                  onClick={() => { onOpenInfo(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
                    <HelpCircle size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Come funziona</span>
                    <span className="block text-[11px] text-slate-300">Statistica su {sourceCount || 21} fonti</span>
                  </span>
                </button>

                <button
                  role="menuitem"
                  onClick={() => { onOpenAccessibility(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-teal-500/20 text-teal-300 border border-teal-400/40 flex-shrink-0">
                    <Accessibility size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Accessibilità</span>
                    <span className="block text-[11px] text-slate-300">Testo, contrasto, animazioni</span>
                  </span>
                  {a11yActive && (
                    <span className="w-2.5 h-2.5 rounded-full bg-teal-400 flex-shrink-0" aria-label="Attiva" />
                  )}
                </button>

                <button
                  role="menuitem"
                  onClick={() => { onOpenThemeSettings(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className={`p-1.5 rounded-xl border border-white/30 flex-shrink-0 bg-gradient-to-tr ${themeDef.gradient}`}>
                    <Palette size={18} className="text-white" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Colori tema</span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      {themeDef.label} • ricolora cielo ed effetti
                    </span>
                  </span>
                </button>

                <button
                  role="menuitem"
                  aria-pressed={alertsEnabled}
                  onClick={() => { onToggleAlerts(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-400/40 flex-shrink-0">
                    <AlertCircle size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Allerte meteo</span>
                    <span className="block text-[11px] text-slate-300">
                      {alertsBlocked ? 'Bloccate dal browser' : alertsEnabled ? 'Attive sulla tua posizione' : 'Spente — tocca per attivarle'}
                    </span>
                  </span>
                  {alertsEnabled && alertsCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-rose-500 text-white font-black flex-shrink-0">
                      {alertsCount}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
