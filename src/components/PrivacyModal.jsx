import React from 'react';
import { X, ShieldCheck, MapPin, Bell, Database, Sparkles } from 'lucide-react';
import useLockBodyScroll from '../hooks/useLockBodyScroll';

export default function PrivacyModal({ isOpen, onClose }) {
  useLockBodyScroll(isOpen);
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop bg-slate-950/85 backdrop-blur-2xl">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-title"
        className="liquid-glass modal-panel border border-white/20 rounded-[2rem] max-w-2xl w-full custom-scrollbar shadow-2xl p-5 md:p-7 space-y-4 bg-slate-900/90"
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 id="privacy-title" className="text-lg md:text-xl font-black text-white">
                Privacy e dati
              </h2>
              <p className="text-xs text-slate-300">Cosa raccoglie l&apos;app e dove va a finire</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Chiudi informativa privacy"
            className="p-2 rounded-full bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="space-y-3 text-xs sm:text-sm text-slate-200 leading-relaxed">
          <li className="flex gap-2.5">
            <MapPin size={16} className="text-sky-400 flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Posizione e ricerche.</strong> La posizione
              GPS è letta solo con il tuo permesso (consenso revocabile dalle
              impostazioni del browser) e resta nel browser (memoria locale del
              dispositivo). Per funzionare, l&apos;app invia le{' '}
              <strong className="text-white">coordinate precise</strong> della zona
              scelta a Open-Meteo (previsioni, qualità dell&apos;aria e ricerca
              città: la query che digiti va al suo servizio di geocoding) e, per il
              nome della località dal GPS, a BigDataCloud, che secondo le sue
              condizioni può aggregare IP e coordinate per migliorare il proprio
              servizio di geolocalizzazione IP. Mappa, radar e satellite scaricano
              riquadri (tile) da OpenFreeMap, RainViewer ed EUMETSAT per la zona
              che stai guardando: quei server vedono il tuo indirizzo IP, come
              qualsiasi sito che visiti.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Database size={16} className="text-teal-400 flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Nessun account, nessun tracciamento.</strong> Niente
              cookie di profilazione, niente analytics, niente pubblicità.
              Preferenze, preferiti, zone recenti e ultima previsione vivono solo
              nel tuo <em>localStorage</em> e puoi cancellarli in qualsiasi momento
              svuotando i dati del sito. Il sito pubblicato è ospitato su Vercel:
              come ogni hosting, Vercel registra log tecnici (incluso l&apos;IP)
              secondo le proprie condizioni e tempi di conservazione. Lato server
              restano solo metriche aggregate di funzionamento (conteggi, latenze,
              esiti) e contatori anti-abuso su Redis (Upstash/Vercel KV): l&apos;IP
              vi è salvato solo come hash SHA-256 con scadenza breve (finestra del
              rate limit, 1 minuto), mai in chiaro e mai legato alla posizione.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Sparkles size={16} className="text-violet-400 flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Analisi Jev (TypeSafe AI).</strong> Per
              valutare affidabilità e rischio delle previsioni, l&apos;app invia al
              proprio backend (<em>/api/jev</em>: le funzioni del sito pubblicato o il
              tuo push-server locale) dati meteo già aggregati (medie e spread tra
              modelli, mai le serie complete). Le coordinate incluse nella
              micro-calibrazione sono arrotondate a circa 1 km (2 decimali) sia nel
              browser sia di nuovo lato server prima dell&apos;invio a TypeSafe AI:
              coordinate precise non arrivano mai a TypeSafe. Nessun account, nome
              o identificativo personale viene inviato. Se Jev non è disponibile
              vale il motore statistico locale.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Bell size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Notifiche push.</strong> Solo se attivi le Allerte
              (consenso revocabile in qualsiasi momento): iscrizione push,
              coordinate e nome della zona sono salvati sul push-server (di default
              quello locale sul tuo dispositivo/rete; sul sito pubblicato senza
              push-server configurato il push non è attivo) per recapitarti gli
              avvisi anche ad app chiusa, tramite il servizio push del tuo browser
              (Google FCM, Apple, Mozilla o Microsoft). Le iscrizioni inattive
              vengono potate dopo 180 giorni. Disattivando le Allerte
              l&apos;iscrizione viene cancellata dal server e dal browser.
            </span>
          </li>
          <li className="flex gap-2.5">
            <ShieldCheck size={16} className="text-emerald-400 flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Titolare e diritti.</strong> Titolare del
              trattamento per questa istanza è Matteo Fumagalli (Thegenius08),
              contattabile tramite il repository GitHub del progetto
              (github.com/Thegenius08/aliseo-meteo). Base giuridica: il tuo
              consenso per GPS e notifiche, e l&apos;esecuzione del servizio che
              richiedi per le chiamate ai fornitori meteo. Puoi revocare i
              consensi, cancellare i dati locali dal browser e chiedere accesso,
              rettifica o cancellazione dei dati lato server (metriche aggregate
              e iscrizioni push) tramite il repository. I fornitori citati
              trattano i dati secondo le proprie informative.
            </span>
          </li>
        </ul>

        <p className="text-[11px] text-slate-400 leading-relaxed border-t border-white/10 pt-3">
          Dati meteo © Open-Meteo.com (CC BY 4.0, dati elaborati) dai modelli
          dei servizi meteorologici nazionali; radar © RainViewer; satellite:
          Contains modified EUMETSAT Meteosat product {new Date().getFullYear()};
          base cartografica © OpenFreeMap/OpenMapTiles e © OpenStreetMap
          contributors; geocoding © BigDataCloud. Per
          cancellare tutto: impostazioni del browser → dati del sito →
          elimina, e revoca i permessi di posizione/notifiche.
        </p>

        <div className="text-center">
          <button
            onClick={onClose}
            className="px-8 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-xl transition active:scale-95 min-h-[44px]"
          >
            Ho capito
          </button>
        </div>
      </div>
    </div>
  );
}
