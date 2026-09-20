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

## 🚀 Avvio unico con ATMO.exe (launcher)

**ATMO.exe è l'unico punto di avvio dell'app.** Un doppio clic e basta: non
serve aprire PowerShell, Node o npm.

Cosa fa il launcher, in ordine:

1. individua `dist/` (frontend) e `push-server/server.mjs` a partire dalla
   **cartella dell'EXE** (nessun path assoluto personale);
2. avvia il **push-server** come processo figlio su `127.0.0.1:4174`;
3. **attende davvero il server** con polling su `GET /api/status` + timeout
   (niente `setTimeout` fissi): se non risponde entro il timeout, riprova
   **una volta**, poi avvia comunque l'app in **fallback statistico**;
4. verifica `GET /api/jev/status` per sapere se **Jev** è disponibile;
5. avvia il **frontend statico** su `http://localhost:4173` e apre il browser;
6. sorveglia il push-server: se **crasha**, lo riavvia (fino a 3 volte) e
   ricollega Jev; se non riesce, l'app continua con le statistiche.

Alla chiusura di ATMO.exe (INVIO, tasto X o kill):

- il server avviato **dal launcher** viene terminato (`taskkill /T`, solo il suo
  albero di processi: i Node estranei non vengono toccati);
- il frontend viene fermato;
- una **Job Object** Windows con `KILL_ON_JOB_CLOSE` garantisce che nessun figlio
  resti orfano anche in caso di chiusura forzata;
- le porte **4173 e 4174 restano libere**.

Se un push-server era già attivo su 4174, ATMO lo **riusa** e non lo chiude
(non termina processi che non ha avviato).

### Requisiti

- **Node.js** installato (o `node.exe` accanto ad ATMO.exe, o `ATMO_NODE`)
- aver eseguito `npm install` (root) e `npm install` in `push-server/`
- aver fatto `npm run build` almeno una volta (crea `dist/`)

### Creare / aggiornare ATMO.exe

L'EXE è un launcher C# (`Launcher.cs`, solo .NET Framework, nessuna dipendenza).
Compilazione su Windows:

```bat
"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" ^
  /nologo /target:exe /platform:anycpu /out:ATMO.exe /r:System.dll Launcher.cs
```

In alternativa con Visual Studio: nuovo progetto Console App (.NET Framework),
aggiungere `Launcher.cs`, compilare e rinominare l'output in `ATMO.exe`. Mettere
`ATMO.exe` nella **radice del progetto** (accanto a `dist/` e `push-server/`).

---

## 🧠 Motore decisionale Jev (TypeSafe AI)

Jev è il **modello System One di TypeSafe AI**: non genera testo, ma valuta
domande tipizzate su uno *stato* e restituisce decisioni strutturate. In Aliseo
Jev è il **motore primario** per:

- **forecast confidence** (0–1)
- **model agreement** (`very_low` → `very_high`)
- **severe weather risk** (`none` → `extreme`)
- **anomaly detection**
- **notification decision** (priorità `none` → `critical`)

Jev **non genera mai dati meteo** (temperature, pioggia, vento, AQI, UV, radar,
grafici): interpreta soltanto i dati già calcolati dal motore statistico.

### Architettura

```
WEATHER SOURCES → NORMALIZZAZIONE → STATISTICAL ENGINE
→ COMPACT JEV INPUT → JEV → VALIDAZIONE → JEV RESULT → UI
        (in caso di errore: → STATISTICAL ENGINE → UI)
```

Il **motore statistico resta sempre disponibile** come fallback ufficiale.

### File

```
src/types/jev.js                         # enum, costanti, feature flag
src/services/jev/
  jevPayload.js                          # payload compatto (token minimi)
  jevSchema.js                           # validazione + normalizzazione risposta
  jevCache.js                            # cache key + cache TTL (factory)
  jevCircuitBreaker.js                   # circuit breaker (factory)
  jevFallback.js                         # decisione statistica (riusa il motore)
  jevDecisionEngine.js                   # orchestrazione + trasporto server
src/hooks/useForecastConfidence.js       # statistiche subito, Jev in background
push-server/server.mjs                   # POST /api/jev/analyze (JEV_API_KEY)
```

L'intera logica è condivisa tra frontend e backend: **nessuna doppia
implementazione** delle stesse funzioni.

### Configurazione (solo lato server)

La chiave **non deve mai** essere nel frontend. **Non** usare `VITE_JEV_API_KEY`:
le variabili `VITE_*` finiscono nel bundle del browser. Si usa `JEV_API_KEY`,
letta dal `push-server` dal file `push-server/.env` (vedi `.env.example`):

```bash
JEV_API_KEY=la_tua_chiave_typesafe    # https://typesafe.ai — docs: https://docs.typesafe.ai
JEV_ENABLED=true                      # false = usa direttamente le statistiche
JEV_MODEL=jev-latest                  # alias ufficiale o ID versionato (jev-1.13.0)
JEV_BASE_URL=https://api.typesafe.ai/v1/systemone
JEV_TIMEOUT_MS=4000
JEV_CACHE_TTL_MS=720000               # 12 minuti
JEV_FAILURE_THRESHOLD=3
JEV_COOLDOWN_MS=60000
```

La chiave non viene mai scritta nei log né nei messaggi di errore. Le chiavi
VAPID restano opzionali: senza di esse il push è disattivato ma l'API Jev
funziona comunque.

### Riduzione dei token

- **una sola chiamata Jev** per analisi: tutte le decisioni tornano insieme (le
  domande sono valutate in parallelo dallo stesso `state`);
- niente forecast orario completo (168 ore) né valori grezzi dei 21 modelli:
  solo valori aggregati (`temp.avg/min/max/spread`, probabilità e accumuli,
  vento, temporali/neve, warning, agreement statistico, outlier);
- cache server-side (coordinate arrotondate + timestamp forecast + tipo di
  analisi + versione payload) condivisa tra tutti gli utenti;
- quando `JEV_ENABLED=false`, la chiave manca, il breaker è aperto o i dati sono
  incompleti, **non parte nessuna richiesta**;
- l'endpoint ufficiale TypeSafe addebita solo i token di input (output gratuiti).

### Fallback automatico

Si attiva su: Jev disabilitato, chiave mancante, timeout, errore HTTP, rate
limit, errore di rete, JSON invalido, schema invalido, risposta vuota, circuit
breaker aperto, dati meteo incompleti. Ogni risposta è validata prima dell'uso
(`jevSchema.js`). Il fallback riusa `deriveStatisticalDecision`, che a sua volta
riusa `consensus.js`, `statisticalEngine.js` e `weatherAlerts.js`: nessun crash e
nessuna logica duplicata.

Una **bassa confidence di Jev non attiva il fallback**: rappresenta incertezza
meteorologica, non un errore tecnico.

### Cache e circuit breaker

- **Cache**: in-memory, TTL configurabile (default 12 min), chiave deterministica
  ricalcolata dal server (non si fida dei valori del client).
- **Circuit breaker**: dopo N errori consecutivi Jev viene disabilitato per il
  cooldown; poi un singolo probe in *half-open* decide se riattivarlo. L'app non
  viene mai bloccata.

### Modalità asincrona

La Home non aspetta mai l'AI: l'hook `useForecastConfidence` mostra subito la
decisione statistica e, quando Jev risponde, aggiorna il risultato. Se Jev non
risponde, resta quello statistico.

### Come testare Jev

```bash
# 1) Avvia il backend con la chiave configurata in push-server/.env
cd push-server && npm start

# 2) Verifica lo stato (enabled/configured/breaker)
#    → http://localhost:4174/api/status

# 3) Test automatici (success, timeout, HTTP error, JSON/schema invalidi,
#    key mancante, cache hit/miss, circuit breaker, fallback, disabled,
#    dati incompleti)
npm test -- src/services/jev
```

Per verificare il fallback: imposta `JEV_ENABLED=false` (o lascia
`JEV_API_KEY` vuota), riavvia il server e controlla che l'app mostri comunque
confidence/accordo/rischio (il campo `source` di ogni risultato vale
`statistics`). Per simulare un guasto: `JEV_TIMEOUT_MS=1` oppure un
`JEV_BASE_URL` irraggiungibile.

### Modifiche che richiedono configurazione

- **Vercel**: il progetto **non** usa Vercel. L'API Jev è una route del
  `push-server` esistente (`POST /api/jev/analyze`); per attivarla in produzione
  serve un server Node raggiungibile in HTTPS e `JEV_API_KEY` impostata lì. Se in
  futuro si passasse a Vercel, basterà riscrivere solo il trasporto come
  serverless function, riusando gli stessi moduli `src/services/jev/*`.
- **Replit**: la build statica non include la chiave; Jev resta spento finché il
  backend non è attivo e raggiungibile (l'app degrada automaticamente alle
  statistiche).

---

## 🛠️ Developer Mode (dashboard interna, solo locale)

Impostazioni → **Sviluppatori** → password → Developer Dashboard.
La dashboard è **invisibile e inaccessibile** senza autenticazione; tutti gli
endpoint `/api/developer/*` rispondono **401** senza sessione valida.

### Configurare la password (hash, mai in chiaro)

Nessuna password è preimpostata. Genera il tuo hash:

```bash
cd push-server
npm run dev-password          # chiede la password e stampa DEVELOPER_PASSWORD_HASH=...
# oppure: node set-developer-password.mjs "la-mia-password"
```

Copia la riga in `push-server/.env` e riavvia ATMO:

```bash
DEVELOPER_PASSWORD_HASH=$2b$12$...      # bcrypt (bcryptjs) oppure scrypt$...
```

- Il confronto avviene **solo lato backend** con **bcrypt** (bcryptjs) o, in
  alternativa, con **scrypt** built-in. La password non viene mai salvata.
- La verifica non usa mai una condizione in chiaro nel frontend.
- **Anti brute-force**: massimo 5 tentativi consecutivi → blocco temporaneo
  (default 5 min), poi reset. Messaggio sempre generico: "Autenticazione fallita."
- **Sessione** di 30 minuti (configurabile): token casuale tenuto **in memoria**
  nel browser (mai in `localStorage`), invalidabile con logout.
- Il backend è in ascolto su **127.0.0.1** per default: la dashboard non è
  raggiungibile dalla rete locale.

### Cosa mostra la dashboard

- **AI ENGINE**: JEV / STATISTICS FALLBACK, latenza ultima, fallback rate
- **Stato di ATMO**: frontend, push-server, Jev (online/offline/disabled),
  statistics engine, cache, notifiche
- **Jev**: enabled, API key configurata, API reachable, modello, source attuale,
  cache (hit/miss, TTL), ultimo successo/errore, latenza
- **Circuit breaker**: stato (closed/open/half-open), errori consecutivi, retry
- **Richieste e costi**: richieste, riuscite, fallite, timeout, fallback,
  token input ultima/totali, prezzo, costo stimato (o "N/D" se non disponibile)
- **Test**: "Testa Jev" (chiamata reale con payload minimo) e "Testa fallback"
  (errore Jev simulato → risultato con `source = statistics`; configurazione
  invariata e ripristino automatico)
- **Dati meteo e debug**: località, coordinate, fonti, modelli, timestamp,
  orizzonte e **payload aggregato** inviato a Jev (mai il forecast completo)
- **Eventi recenti**: ultimi 100 eventi (request/success/timeout/fallback/cache)

### Come testare il Developer Mode

```bash
# Sessione e protezione endpoint
curl -s http://127.0.0.1:4174/api/developer/stats                       # 401
curl -s -X POST http://127.0.0.1:4174/api/developer/login \
  -H "Content-Type: application/json" -d "{\"password\":\"QUELLA_GIUSTA\"}"   # -> token
curl -s http://127.0.0.1:4174/api/developer/stats \
  -H "Authorization: Bearer IL_TOKEN"                                   # 200
curl -s -X POST http://127.0.0.1:4174/api/developer/logout \
  -H "Authorization: Bearer IL_TOKEN"                                   # 200
```

Poi ripeti `stats` con lo stesso token: deve tornare **401**.
Imposta `JEV_ENABLED=false` per testare il percorso "Jev disabilitato".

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
