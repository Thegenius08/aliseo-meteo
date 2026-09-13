import React from 'react';
import { Heart, HelpCircle, Thermometer, AlertCircle, Accessibility, Pencil, Menu } from 'lucide-react';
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
  customIconUrl = null,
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
          <button
            onClick={onOpenIconSettings}
            title={customIconUrl ? 'Icona dalla cartella app-icon — tocca per i preset' : 'Personalizza icona app'}
            aria-label={customIconUrl ? 'Icona personalizzata da cartella, tocca per i preset' : `Personalizza icona app (attuale: ${iconDef.label}, ${iconTheme.label})`}
            className={`relative p-2 sm:p-2.5 rounded-xl sm:rounded-2xl shadow-xl border border-white/20 group-hover:scale-105 transition-transform duration-300 flex-shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center ${
              customIconUrl ? 'bg-slate-900/70' : `bg-gradient-to-tr ${iconTheme.gradient} ${iconTheme.shadow}`
            }`}
          >
            {customIconUrl ? (
              <img src={customIconUrl} alt="Icona app personalizzata" className="w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-[6px] object-cover" />
            ) : (
              <BrandIcon size={20} className="text-white sm:w-[22px] sm:h-[22px]" />
            )}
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
              <span className="hidden min-[400px]:inline-flex items-center px-1.5 sm:px-2 py-0.2 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider bg-sky-400/20 text-sky-200 border border-sky-400/30 flex-shrink-0">
                21 Fonti • Beta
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

          {/* App Icon (rappresentazione in alto a destra) */}
          <button
            onClick={onOpenIconSettings}
            title={customIconUrl ? 'Icona dalla cartella app-icon — tocca per i preset' : `Icona app: ${iconDef.label} • ${iconTheme.label} — tocca per personalizzare`}
            aria-label={customIconUrl ? 'Icona personalizzata da cartella, tocca per i preset' : `Icona app attuale ${iconDef.label}, tocca per personalizzare`}
            className={`h-10 min-w-[44px] px-2.5 rounded-full border flex items-center justify-center gap-1.5 shadow-md transition active:scale-90 touch-manipulation select-none border-white/30 ${
              customIconUrl ? 'bg-slate-900/70' : `bg-gradient-to-tr ${iconTheme.gradient}`
            }`}
          >
            {customIconUrl ? (
              <img src={customIconUrl} alt="Icona app personalizzata" className="w-5 h-5 rounded-md object-cover flex-shrink-0" />
            ) : (
              <BrandIcon size={16} className="text-white flex-shrink-0" />
            )}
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

          {/* Menu compatto solo su telefono */}
          <div className="md:hidden" ref={menuRef}>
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
                  onClick={() => { onOpenInfo(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
                    <HelpCircle size={16} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Come funziona</span>
                    <span className="block text-[11px] text-slate-300">Statistica su 21 fonti</span>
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
                  onClick={() => { onOpenIconSettings(); closeMenu(); }}
                  className={menuRowClass}
                >
                  <span className={`p-1.5 rounded-xl border border-white/30 flex-shrink-0 ${customIconUrl ? 'bg-slate-900/70' : `bg-gradient-to-tr ${iconTheme.gradient}`}`}>
                    {customIconUrl ? (
                      <img src={customIconUrl} alt="" className="w-[18px] h-[18px] rounded-md object-cover" />
                    ) : (
                      <BrandIcon size={18} className="text-white" />
                    )}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-white">Icona app</span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      {customIconUrl ? 'Dalla cartella app-icon' : `${iconDef.label} • ${iconTheme.label}`}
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
