# 🌦️ Aliseo by Fvma

> **v3.4 — Aliseo**: Home in stile iOS ordinata per importanza (eroe → consenso
> → ore → pioggia → giorni → mappa → dettagli), consenso esplicito ("19 modelli
> su 21 concordano sulla pioggia · dispersione molto bassa"), avvio istantaneo
> dalla cache con aggiornamento in background, mappa montata solo quando entra
> nel viewport, ErrorBoundary, permessi che non tormentano l'utente, splash iOS,
> 51 test automatici (incluso un render-smoke che intercetta gli schermi neri).

> **Previsioni meteorologiche ad altissima precisione basate su un motore statistico di consenso ponderato su 21 centri meteorologici mondiali, europei ed italiani, con pesi per-skill e probabilità ensemble calibrata.**

[![React](https://img.shields.io/badge/React-19-blue.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)]()
[![Author](https://img.shields.io/badge/Author-Fvma-purple.svg)]()

---

## ✨ Funzionalità Principali

- **🧠 Motore Statistico di Consenso su 21 Modelli con pesi per-skill**:
  - 🇮🇹 **3BMeteo** (Sintesi COSMO/ECMWF ad alta risoluzione per microclimi italiani, 9%)
  - 🇮🇹 **Aeronautica Militare** (Modello COSMO-IT ad altissima risoluzione orografica, 8%)
  - 🇮🇹 **ItaliaMeteo ARPAE ICON 2I** (Modello operativo italiano 2km, solo Italia 3 giorni, 7%)
  - 🇪🇺 **ECMWF IFS 0.25°** (European Centre, gold standard, 9%)
  - 🇪🇺 **ECMWF AIFS** (Modello AI/ML ECMWF, 5%)
  - 🇩🇪 **ICON-EU 7km** (DWD Europa, 8%)
  - 🇩🇪 **ICON-D2 2.1km** (DWD scala convettiva, 5%)
  - 🇩🇪 **ICON Global 13km** (DWD Globale, 4%)
  - 🇩🇪 **ICON Seamless** (DWD best-available, 5%)
  - 🇺🇸 **NOAA GFS Seamless** (USA, 4%)
  - 🇺🇸 **NOAA GFS Global** (USA, 5%)
  - 🇫🇷 **Météo-France Seamless** (AROME/ARPEGE, 4%)
  - 🇫🇷 **MF ARPEGE World** (Globale francese, 4%)
  - 🇨🇦 **CMC GEM Seamless** (Canada, 3%)
  - 🇨🇦 **CMC GEM Global** (Canada, 3%)
  - 🇬🇧 **UKMO** (UK Met Office, 3%)
  - 🇳🇱 **KNMI Harmonie-AROME** (Paesi Bassi 2.5km, 3%)
  - 🇩🇰 **DMI Harmonie** (Danimarca, 3%)
  - 🇳🇴 **MET Norway** (Norvegia 2.5km, 3%)
  - 🇯🇵 **JMA** (Giappone, 3%)
  - 🇨🇳 **CMA GRAPES** (Cina, 2%)
- **⏱️ Nowcast precipitazioni al quarto d'ora**: serie a 15 minuti (ICON-D2/AROME/HRRR) + consenso 21 modelli per sapere esattamente quando inizia e finisce pioggia, grandine o neve — conto alla rovescia live, intensità, mm totali, cm di neve, quota neve, CAPE e % di modelli d'accordo.
- **🎯 Precisione maniacale**: pioggia/rovesci/neve separati, CAPE convettivo, quota dello zero termico, visibilità per la nebbia, pesi per-skill (convettivi ×1.7 sulla pioggia, ECMWF ×1.3 sulle temperature), probabilità calibrata sulla frazione di modelli bagnati e allerte in scala Protezione Civile (🟡/🟠/🔴).
- **🪟 Design Apple "Liquid Glass" (visionOS & iOS 26)**:
  - Trasparenze profonde, sfocatura a `60px`, saturazione al `250%` e riflessi speculari prismatici.
  - Testo ad altissimo contrasto leggibile in qualsiasi condizione atmosferica.
- **🎨 Canvas Procedurale Realistico Dinamico**:
  - Sole fotorealistico con corona di Rayleigh dinamica e pulviscolo dorato fluttuante (*Golden Dust Motes*).
  - Luna con texture dei mari lunari, alone morbido e stelle scintillanti.
  - Simulatore "Pioggia su Vetro" con gocce d'acqua e increspature.
  - Temporali con fulmini al plasma ramificati ad alta tensione.
- **📅 Consultazione Settimanale Ora per Ora**:
  - Toccando qualunque giorno nella previsione a 10 giorni, si apre la sequenza oraria completa delle 24 ore (da 00:00 a 23:00) con temperature, probabilità di pioggia in % e vento.
  - Selettore dei giorni integrato anche nello slider orario principale.
- **📱 Ottimizzazione Mobile & Nuovi iPhone**:
  - Supporto completo per la **Dynamic Island**, il **Notch** e le **Safe Area Insets** di iOS (`env(safe-area-inset-top)` e `env(safe-area-inset-bottom)`).
  - Touch targets conformi ad Apple HIG (minimo 44x44px) con feedback tattile immediato (`touch-manipulation`).
  - Viewport dinamico adattivo (`100dvh`).
- **🗺️ Mappa Atmosferica & Radar Live**:
  - Radar precipitazioni in tempo reale da RainViewer.
  - Vettori vento animati con particelle fluide e punti termici del consenso.
- **💾 Memoria Posizioni Recenti**:
  - Cronologia delle ultime 8 zone consultate salvate in `localStorage`.
  - Ricerca geocoding e geolocalizzazione GPS in 1 clic.
- **🚀 Avvio Rapido & Multipiattaforma**:
  - **Windows**: Launcher nativo autonomo a 1 clic (`MeteoConsensus.exe`).
  - **iOS**: Progetto Xcode Capacitor pronto per esportazione `.ipa` o installazione PWA Standalone a schermo intero da Safari.
  - **Replit**: Configurazione `.replit` e `replit.nix` inclusa per avvio immediato sul cloud.

---

## 💻 Installazione Locale

```bash
# 1. Clona il repository
git clone https://github.com/TUO-USERNAME/meteo-consensus-app.git
cd meteo-consensus-app

# 2. Installa le dipendenze
npm install

# 3. Avvia il server di sviluppo
npm run dev
```

Apri il browser all'indirizzo `http://localhost:5173/`.

---

## 🏗️ Build di Produzione

```bash
npm run build
```

I file statici ottimizzati verranno generati nella cartella `dist/`.

---

## ☁️ Esecuzione su Replit

Il repository include già i file `.replit` e `replit.nix`.
1. Crea un nuovo Repl su [Replit](https://replit.com) importando questo repository da GitHub.
2. Clicca sul pulsante verde **"Run"**.
3. Replit installerà i pacchetti e aprirà l'anteprima sulla porta `8080`.

---

## 📱 Avvio su iPhone (PWA Standalone come App Nativa)

1. Apri l'app su **Safari** da iPhone (**HTTPS obbligatorio**: su `http://` GPS e notifiche sono bloccati da Apple).
2. Tocca il tasto **Condividi** (quadrato con freccia verso l'alto).
3. Seleziona **"Aggiungi alla schermata Home"**.
4. L'app verrà installata sulla schermata principale e si avvierà a schermo intero senza barre del browser, esattamente come un'app `.ipa` nativa.

**Posizione su iPhone**: Impostazioni → Privacy e sicurezza → Localizzazione (attiva) → Safari → consenti. Al primo fix all'aperto con rete attiva, con retry automatico se è lento.

**Notifiche su iPhone**: funzionano solo da **iOS 16.4+** e solo nell'app **installata da Home** (limite Apple, vale per tutti i siti). Su iOS 15 e precedenti le notifiche di sistema non esistono: l'app attiva comunque gli avvisi visibili dentro le pagine e ti guida da sola in base al tuo caso.

---

## 🔔 Allerte anche a web app chiusa (Web Push)

Senza backend, il browser non può svegliare una web app chiusa: per questo le
allerte gravi (temporali, vento forte, caldo estremo, gelo, neve) viaggiano
anche via **Web Push**, grazie al mini server in `push-server/`:

```bash
# 1. Installa e configura (solo la prima volta)
cd push-server
npm install
npm run gen-vapid   # genera una coppia di chiavi TUA...

# 2. Metti le chiavi in push-server/.env (vedi .env.example):
#    VAPID_PUBLIC_KEY=... (la stessa va anche in src/services/pushClient.js)
#    VAPID_PRIVATE_KEY=...

# 3. Avvia il server (PC/server sempre acceso con internet)
npm start           # http://localhost:4174
```

Poi nell'app basta un tap sul tasto **Allerte**: il dispositivo si iscrive da
solo e il server ricontrolla Open-Meteo ogni 30 minuti per le zone iscritte,
seguendo anche gli spostamenti GPS. Requisiti: sito su **HTTPS** (o localhost)
e, su iPhone, app installata da Home con iOS 16.4+. Senza server attivo,
restano comunque banner in-app e notifiche ad app aperta.

---

## 🔒 Privacy

Nessun account, nessun tracciamento, niente analytics o pubblicità. La
posizione resta nel browser (localStorage) e viene trasmessa solo ai fornitori
necessari al servizio: Open-Meteo (previsioni), BigDataCloud (nome località
dal GPS). Le iscrizioni push vivono solo sul tuo push-server e si cancellano
disattivando le Allerte. Dettagli completi nel pannello "Privacy e dati"
nel footer dell'app.

## ⚖️ Licenze e attribuzioni

App in licenza MIT (vedi `LICENSE`). Dati meteo © Open-Meteo.com (CC BY 4.0,
solo uso non commerciale — se monetizzi l'app serve il piano commerciale
Open-Meteo); radar © RainViewer (gratuito non commerciale con attribuzione);
mappe chiare © Esri (uso gratuito con attribuzione); font Plus Jakarta Sans (OFL). Tutte le dipendenze npm sono
a licenza permissiva (MIT/BSD/ISC/Apache-2.0/MPL-2.0; react-leaflet adotta
la licenza etica Hippocratic-2.1, compatibile con quest'uso personale).

---

## 👤 Autore

Realizzato con cura e passione da **Fvma**.
