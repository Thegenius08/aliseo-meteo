import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, MapPin, Sparkles, Smartphone, ShieldAlert, Clock } from 'lucide-react';
import Sheet from '../Sheet';
import {
  isNativeApp,
  getNativeStatus,
  requestNotificationPermission,
  openNotificationSettings,
} from '../../services/nativeBridge.js';
import { saveNotifPrefs } from '../../services/notificationPrefs.js';
import { planWeatherNotifications } from '../../services/weatherNotificationPlanner.js';

const CATEGORY_META = [
  { key: 'rain', label: 'Pioggia in arrivo', desc: 'Prime precipitazioni previste' },
  { key: 'heavyRain', label: 'Pioggia intensa', desc: 'Accumuli elevati in un’ora' },
  { key: 'storm', label: 'Temporali', desc: 'Attività elettrica prevista' },
  { key: 'wind', label: 'Raffiche forti', desc: 'Vento oltre la soglia' },
  { key: 'frost', label: 'Gelo', desc: 'Temperature sotto la soglia' },
];

const AUTH_LABEL = {
  authorized: { text: 'Autorizzate', cls: 'text-emerald-300' },
  provisional: { text: 'Provvisorie', cls: 'text-amber-300' },
  denied: { text: 'Negate', cls: 'text-rose-300' },
  notDetermined: { text: 'Da autorizzare', cls: 'text-amber-300' },
  unknown: { text: 'Stato sconosciuto', cls: 'text-slate-300' },
  unsupported: { text: 'Non disponibile qui', cls: 'text-slate-400' },
};

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors min-h-[24px] ${checked ? 'bg-sky-500' : 'bg-slate-700'}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

/**
 * Pannello "Avvisi e funzioni iOS".
 * Le notifiche sono LOCALI: vengono programmate qui quando l'app è in uso.
 * Non è un monitoraggio in tempo reale a schermo spento.
 */
export default function NotificationsSheet({ open, onClose, prefs, onChange, weatherData, location }) {
  const [status, setStatus] = useState(null);
  const native = isNativeApp();

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    getNativeStatus().then((s) => { if (alive) setStatus(s); });
    return () => { alive = false; };
  }, [open]);

  const update = (patch) => onChange(saveNotifPrefs({ ...prefs, ...patch }));
  const updateCategory = (key, value) => update({ categories: { ...prefs.categories, [key]: value } });
  const updateThreshold = (key, value) => update({ thresholds: { ...prefs.thresholds, [key]: Number(value) } });
  const updateQuiet = (patch) => update({ quietHours: { ...prefs.quietHours, ...patch } });

  const timezone = location?.timezone || 'auto';
  const locationKey = location?.id || location?.name || 'loc';

  const preview = useMemo(() => {
    if (!open || !prefs.enabled) return [];
    return planWeatherNotifications({ weatherData, prefs, timezone, locationKey }).slice(0, 6);
  }, [open, prefs, weatherData, timezone, locationKey]);

  const auth = status ? AUTH_LABEL[status.authorization] || AUTH_LABEL.unknown : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Avvisi e funzioni iOS"
      subtitle="Notifiche locali basate sulle tue previsioni"
      icon={(
        <span className="p-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-400/40 flex-shrink-0">
          <BellRing size={18} />
        </span>
      )}
    >
      <div className="space-y-3">
        {/* Disponibilità piattaforma */}
        <section className="lg-surface rounded-2xl p-3.5 space-y-2" aria-label="Disponibilità">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-slate-500/20 text-slate-200 border border-white/20 flex-shrink-0">
              <Smartphone size={16} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white">
                {native ? 'App iOS' : 'Versione web / PWA'}
              </p>
              <p className="text-[11px] text-slate-400">
                {native
                  ? 'Le notifiche vengono programmate dal dispositivo.'
                  : 'Gli avvisi locali funzionano solo nell’app iOS. Le preferenze restano salvate.'}
              </p>
            </div>
            {auth ? <span className={`text-[11px] font-black ${auth.cls}`}>{auth.text}</span> : null}
          </div>

          {native ? (
            <div className="flex flex-wrap gap-2">
              {status?.authorization !== 'authorized' && (
                <button
                  type="button"
                  onClick={async () => {
                    const a = await requestNotificationPermission();
                    setStatus((s) => ({ ...(s || {}), authorization: a }));
                  }}
                  className="ds-btn-primary text-xs"
                >
                  Attiva notifiche
                </button>
              )}
              <button type="button" onClick={openNotificationSettings} className="ds-row-btn w-auto px-3 text-xs">
                Apri impostazioni iOS
              </button>
            </div>
          ) : null}
        </section>

        {/* Interruttore principale */}
        <button
          type="button"
          role="switch"
          aria-checked={prefs.enabled}
          onClick={() => update({ enabled: !prefs.enabled })}
          className="ds-row-btn"
        >
          <span className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40 flex-shrink-0">
            <Bell size={16} />
          </span>
          <span className="flex-1 min-w-0 text-left">
            <span className="block text-sm font-bold text-white">Avvisi meteo</span>
            <span className="block text-[11px] text-slate-400">
              {prefs.enabled ? 'Attivi sulle previsioni caricate' : 'Spenti'}
            </span>
          </span>
          <Switch checked={prefs.enabled} onChange={() => update({ enabled: !prefs.enabled })} label="Avvisi meteo" />
        </button>

        {/* Categorie */}
        <section aria-label="Categorie" className="space-y-1.5">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 px-1">Categorie</p>
          {CATEGORY_META.map((c) => (
            <div key={c.key} className="ds-row-btn cursor-default">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-white">{c.label}</span>
                <span className="block text-[11px] text-slate-400">{c.desc}</span>
              </span>
              <Switch
                checked={prefs.categories[c.key]}
                onChange={() => updateCategory(c.key, !prefs.categories[c.key])}
                label={c.label}
              />
            </div>
          ))}
        </section>

        {/* Soglie */}
        <section aria-label="Soglie" className="lg-surface rounded-2xl p-3.5 space-y-3">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">Soglie</p>
          {[
            { key: 'rainProb', label: 'Probabilità pioggia', min: 20, max: 90, step: 5, unit: '%' },
            { key: 'heavyRainAmount', label: 'Pioggia intensa', min: 1, max: 20, step: 0.5, unit: 'mm/h' },
            { key: 'windGust', label: 'Raffiche forti', min: 30, max: 120, step: 5, unit: 'km/h' },
            { key: 'frostTemp', label: 'Soglia gelo', min: -10, max: 5, step: 1, unit: '°C' },
            { key: 'leadHours', label: 'Orizzonte avvisi', min: 6, max: 48, step: 6, unit: 'h', lead: true },
          ].map((s) => {
            const value = s.lead ? prefs.leadHours : prefs.thresholds[s.key];
            return (
              <label key={s.key} className="block">
                <span className="flex items-center justify-between text-xs font-bold text-slate-200">
                  <span>{s.label}</span>
                  <span className="text-sky-300">{value}{s.unit}</span>
                </span>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={value}
                  onChange={(e) => (s.lead ? update({ leadHours: Number(e.target.value) }) : updateThreshold(s.key, e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>
            );
          })}
        </section>

        {/* Ore di silenzio */}
        <section aria-label="Ore di silenzio" className="lg-surface rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/40 flex-shrink-0">
              <Clock size={16} />
            </span>
            <span className="flex-1 text-sm font-bold text-white">Ore di silenzio</span>
            <Switch checked={prefs.quietHours.enabled} onChange={() => updateQuiet({ enabled: !prefs.quietHours.enabled })} label="Ore di silenzio" />
          </div>
          {prefs.quietHours.enabled ? (
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <label className="flex items-center gap-1">
                dalle
                <input type="number" min="0" max="23" value={prefs.quietHours.start}
                  onChange={(e) => updateQuiet({ start: Number(e.target.value) })}
                  className="w-14 px-2 py-1 rounded-lg bg-slate-900/60 border border-white/20 text-white" />
              </label>
              <label className="flex items-center gap-1">
                alle
                <input type="number" min="0" max="23" value={prefs.quietHours.end}
                  onChange={(e) => updateQuiet({ end: Number(e.target.value) })}
                  className="w-14 px-2 py-1 rounded-lg bg-slate-900/60 border border-white/20 text-white" />
              </label>
            </div>
          ) : null}
        </section>

        {/* Anteprima */}
        <section aria-label="Prossimi avvisi" className="lg-surface rounded-2xl p-3.5 space-y-2">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">
            Prossimi avvisi previsti
          </p>
          {preview.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              Nessun evento rilevante nelle previsioni attuali.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {preview.map((e) => (
                <li key={e.id} className="flex items-start gap-2 text-xs text-slate-200">
                  <MapPin size={13} className="text-sky-400 mt-0.5 flex-shrink-0" />
                  <span>
                    <strong className="text-white">{e.title}</strong> — {e.body}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Live Activity */}
        <section aria-label="Live Activity" className="lg-surface rounded-2xl p-3.5">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-400/40 flex-shrink-0">
              <Sparkles size={16} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white">Live Activity / Dynamic Island</p>
              <p className="text-[11px] text-slate-400">
                {status?.liveActivitySupported
                  ? 'Disponibile sul dispositivo.'
                  : 'Non disponibile: richiede un’estensione Widget firmata (vedi documentazione).'}
              </p>
            </div>
          </div>
        </section>

        <p className="flex items-start gap-1.5 text-[11px] text-slate-400 px-1">
          <ShieldAlert size={13} className="text-amber-400 mt-0.5 flex-shrink-0" />
          Gli avvisi sono notifiche locali: vengono aggiornati quando apri l’app e carichi nuove previsioni. Non è un monitoraggio continuo a schermo spento.
        </p>
      </div>
    </Sheet>
  );
}
