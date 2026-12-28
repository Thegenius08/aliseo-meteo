<div align="center">

<img src="public/icons/icon-192.png" alt="Icona di Aliseo" width="96" height="96" />

# Aliseo

**Previsioni meteo multi-modello con consenso statistico ponderato, nowcast al quarto d'ora, radar e satellite live.**

[![CI](https://github.com/Thegenius08/aliseo-meteo/actions/workflows/ci.yml/badge.svg)](https://github.com/Thegenius08/aliseo-meteo/actions/workflows/ci.yml)
[![Licenza: MIT](https://img.shields.io/badge/Licenza-MIT-green.svg)](LICENSE)
[![Versione](https://img.shields.io/badge/Versione-3.4.4--beta-blue.svg)](package.json)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vitejs.dev/)

### ▶ [Prova la demo live](https://aliseo-meteo.vercel.app)

</div>

Aliseo non si affida a un singolo modello meteo: interroga decine di fonti —
modelli globali, europei, regionali e italiani, più nowcast, radar,
osservazioni e satellite — e le combina in un **consenso ponderato** che
dichiara apertamente quanto i modelli concordano e quanto sono dispersi.
Se un livello del motore non è disponibile, l'app degrada in modo graduale
fino al motore statistico di base, senza mostrare errori all'utente.

È una **PWA** installabile (telefono e desktop), con un launcher Windows
(`ATMO.exe`), un mini server per le allerte push e un container iOS
sperimentale. Nessun account, nessun tracciamento, nessuna pubblicità.

---

## ✨ Funzionalità

- **Consenso multi-fonte trasparente** — registry di **50 voci configurate**:
  38 modelli NWP reali (ECMWF IFS/AIFS, DWD ICON, NOAA GFS/HRRR/NBM,
  Météo-France, UKMO, ItaliaMeteo ARPAE ICON 2I, MeteoSwiss, KNMI, DMI,
  MET Norway, JMA e altri, via [Open-Meteo](https://open-meteo.com/)), 2
  **Stime Italia derivate** (miscele calcolate in app da modelli già presenti
  nel consenso, non enti esterni interrogati) e 10 fonti non-modello (nowcast
  15 minuti, osservazioni, radar, qualità dell'aria CAMS, rianalisi ERA5…).
  Non tutte sono interrogate o usate a ogni richiesta: l'interfaccia mostra il
  conteggio reale delle fonti attive per quella previsione e quanti modelli
  concordano, con quale dispersione. Niente conteggi gonfiati: ogni fonte è
  tracciata da "configurata" a "effettivamente usata".
- **Pesatura intelligente** — i pesi dipendono da posizione (le fonti del tuo
  territorio pesano di più), variabile (temperatura, pioggia, vento, CAPE,
  neve…), orizzonte temporale, risoluzione e prior di affidabilità per fonte (la skill storica misurata è predisposta ma non ancora collegata al runtime).
  Outlier rilevati con statistica robusta (mediana/MAD), correzione del bias
  con le osservazioni reali e calibrazione della probabilità di pioggia.
- **Forecast Confidence 0–100** — un punteggio di fiducia basato su accordo
  tra modelli, freschezza dei dati, radar e calibrazione. È chiamato
  *confidence*, non "probabilità che la previsione sia corretta".
- **Nowcast precipitazioni al quarto d'ora** — serie a 15 minuti per sapere
  quando inizia e finisce pioggia, grandine o neve: conto alla rovescia,
  intensità, millimetri totali, centimetri di neve e quota neve.
- **Previsione oraria e a 10 giorni** — toccando un giorno si apre la sequenza
  completa delle 24 ore; dettagli su vento, umidità, pressione, UV, qualità
  dell'aria, visibilità, zero termico e CAPE convettivo.
- **Mappa atmosferica live** — radar precipitazioni
  [RainViewer](https://www.rainviewer.com/), nuvole osservate dal satellite
  Meteosat MTG ([EUMETSAT](https://www.eumetsat.int/)), vettori vento animati
  e punti termici, su base cartografica
  [OpenFreeMap](https://openfreemap.org/) /
  [OpenStreetMap](https://www.openstreetmap.org/copyright) con MapLibre.
  La mappa si monta solo quando entra nel viewport.
- **Allerte meteo** — banner in-app e, con il push-server attivo, notifiche
  Web Push anche a web app chiusa (temporali, vento forte, caldo estremo,
  gelo, neve), in scala di severità tipo Protezione Civile.
- **Motore decisionale Jev (opzionale)** — il modello System One di
  [TypeSafe AI](https://typesafe.ai) valuta confidence, accordo tra modelli,
  rischio severo, anomalie e priorità di notifica. Non genera mai dati meteo
  e, se non risponde, l'app usa in automatico la decisione statistica.
- **Design "Liquid Glass"** — interfaccia in stile iOS con trasparenze e
  riflessi, canvas meteorologico procedurale (sole, luna, pioggia su vetro,
  temporali), supporto a Dynamic Island, notch e safe area, avvio istantaneo
  dalla cache con aggiornamento in background.
- **Posizioni recenti e GPS** — ultime 8 zone consultate in `localStorage`,
  ricerca località e geolocalizzazione in un clic.

## 🚀 Avvio rapido

Requisiti: **Node.js ≥ 22.12** (vedi `engines` in [`package.json`](package.json)).

```bash
git clone https://github.com/Thegenius08/aliseo-meteo.git
cd aliseo-meteo
npm ci          # installa le dipendenze dal lockfile
npm run dev     # server di sviluppo Vite
```

Apri <http://localhost:5173/>. Senza nessuna configurazione l'app funziona
già: i dati meteo arrivano da Open-Meteo (nessuna chiave richiesta) e la
decisione di confidence è quella statistica. Jev, Developer Mode e push
sono livelli opzionali descritti sotto.

### Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server di sviluppo (Vite) |
| `npm run build` | Build di produzione in `dist/` |
| `npm run preview` | Anteprima locale della build |
| `npm test` | Test automatici (Vitest) |
| `npm run test:watch` | Test in modalità watch |
| `npm run lint` | Lint (oxlint) |
| `npm run icon` | Rigenera le icone dell'app |
| `npm run icon:exe` | Genera `ATMO.ico` per il launcher Windows |
| `npm run ios:prepare` | Prepara build web e asset per il container iOS xtool |
| `npm run dev-password:hash` | Genera l'hash della password Developer Mode (input nascosto) |
| `npm run replit` | Avvio su Replit (host `0.0.0.0`, porta 8080) |

La CI su GitHub Actions esegue, a ogni push su `main` e a ogni pull request:
`npm ci`, lint, **616 test Vitest in 80 file**, i test del push-server
(`node --test push-server/originGuard.test.mjs push-server/subscriptionStore.test.mjs`),
il controllo di
sintassi del push-server e la build.

## 🧠 Come funziona il motore

```
Posizione → raccolta dati → normalizzazione → controllo qualità
→ ensemble multi-fonte → pesatura geografica/territoriale/temporale
→ correzione con osservazioni → calibrazione statistica
→ micro-calibrazione Jev (opzionale) → previsione + Forecast Confidence
```

- Il **motore avanzato** (`src/services/weather/`) combina le fonti del
  registry centralizzato
  [`weatherSources.js`](src/services/weather/sources/weatherSources.js):
  le regionali coprono solo la loro area e altrove vengono ignorate.
- Il **motore statistico legacy** resta intatto come fallback ufficiale:
  se il motore avanzato è incompleto o le fonti sono insufficienti,
  l'orchestratore lo usa senza mostrare errori.
- La **qualità è misurata, non dichiarata**: il modulo di verifica
  (skill per fonte/variabile/orizzonte con MAE e RMSE distinti, backtest,
  previsione-contro-osservazione) esiste ed è testato, ma **non è ancora
  collegato alla pipeline live**: finché non registra campioni reali, i pesi
  usano i prior di affidabilità e nessuna metrica viene inventata.
- Fetch in parallelo con timeout, cache e deduplicazione; degradazione
  graduale da 50 a 0 fonti.

### Motore decisionale Jev

Jev ([TypeSafe AI](https://typesafe.ai), modello di default `jev-latest`)
riceve solo valori aggregati e compatti — mai le serie grezze delle fonti —
e restituisce decisioni strutturate: confidence, accordo tra modelli,
rischio severo, anomalie, priorità di notifica e una micro-calibrazione
numerica opzionale. Cache server-side, circuit breaker e timeout breve:
qualsiasi errore (chiave assente, timeout, risposta invalida) attiva il
**fallback statistico automatico**. La Home non aspetta mai l'AI: mostra
subito la decisione statistica e la aggiorna quando Jev risponde.

La chiave Jev vive **solo lato server** (variabile `JEV_API_KEY` su Vercel o
in `push-server/.env`), mai nel frontend: le variabili `VITE_*` finiscono
nel bundle del browser e non devono contenere segreti.

## ⚙️ Configurazione

### Variabili client (opzionali)

I feature flag del motore avanzato sono già attivi di default. Per
personalizzarli copia [`.env.example`](.env.example) in `.env` e modifica i
valori `VITE_*` (ensemble multi-fonte, pesatura dinamica, correzione con
osservazioni, calibrazione, correzione radar, Jev e suo fallback,
micro-calibrazione, timeout e giorni di forecast esteso). In questo file
**non va nessun segreto**.

### Variabili server (solo per Jev, Developer Mode e push)

Da impostare nelle Environment Variables di Vercel oppure in
`push-server/.env` (modello: [`push-server/.env.example`](push-server/.env.example)).
Mai valori reali nel repository.

| Variabile | Scopo |
| --- | --- |
| `JEV_API_KEY` | Chiave TypeSafe AI (solo server). Senza, Jev è spento e vale il fallback statistico |
| `JEV_ENABLED` | `false` disattiva Jev senza toccare il codice |
| `JEV_MODEL` / `JEV_BASE_URL` | Modello (default `jev-latest`) ed endpoint TypeSafe |
| `JEV_TIMEOUT_MS`, `JEV_CACHE_TTL_MS`, `JEV_FAILURE_THRESHOLD`, `JEV_COOLDOWN_MS` | Timeout, TTL cache e circuit breaker |
| `JEV_RATE_LIMIT_ANALYZE` / `_CALIBRATE` / `_GLOBAL` | Rate limit per IP/globale delle API Jev (default 20 / 10 / 300 al minuto) |
| `DEVELOPER_PASSWORD_HASH` | Hash scrypt della password Developer Mode. **Vuoto = Developer Mode chiusa** (fail-closed, `503`) |
| `KV_REST_API_URL` + `KV_REST_API_TOKEN` oppure `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` | Redis REST (Upstash/Vercel KV) per rate limit Jev condiviso tra istanze serverless e metriche Developer |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_CONTACT` | Chiavi Web Push del push-server (generate con `npm run gen-vapid`); la pubblica la serve `GET /api/vapid-public-key`, non va nel frontend |
| `DEVELOPER_SESSION_SECRET` | Segreto dedicato (consigliato su Vercel) per firmare i token Developer HMAC stateless, validi tra istanze serverless diverse; senza, la chiave deriva dall'hash password |
| `PUSH_REGISTRATION_TOKEN` (+ `VITE_PUSH_REGISTRATION_TOKEN` nel client) | Token opzionale richiesto da `/api/subscribe` e `/api/unsubscribe` (header `X-Push-Registration-Token`); vuoto = default locale senza token |
| `TRUST_PROXY` | `1` solo dietro un proprio reverse proxy che sovrascrive `X-Real-IP`/`X-Forwarded-For`; default: IP dal socket, header ignorati |
| `PUSH_MAX_SUBSCRIPTIONS` / `PUSH_SUBSCRIPTION_MAX_AGE_DAYS` / `PUSH_MAX_SEND_FAILURES` | Tetto iscrizioni push (default 1000) e potatura per età (180 giorni) / fallimenti consecutivi (10; 404/410 subito) |
| `PORT` / `HOST` / `POLL_MINUTES` | Push-server locale (default `127.0.0.1:4174`, ricontrollo ogni 30 minuti) |

Senza le variabili Redis il rate limit Jev resta in-memory per istanza
(best-effort): per un tetto unico tra istanze serverless imposta una delle
due coppie qui sopra, e in ogni caso un tetto/alert di spesa lato provider.

## 🏗️ Architettura

```
src/            Frontend React 19 + Vite 8 + Tailwind CSS 3
  components/   UI (Home, mappa, grafici, sheet, Liquid Glass)
  services/     Motore meteo (weather/), Jev (jev/), developer, push, storage
  hooks/        Hook React (forecast, confidence, …)
api/            Funzioni serverless Vercel: /api/status, /api/jev/*, /api/developer/*
push-server/    Mini server Node: Web Push + API Jev + Developer Mode in locale
public/         Manifest PWA, service worker, icone, splash
ios/            Progetto Capacitor iOS (appId com.fvma.meteoconsensus)
xtool/          Container iOS nativo SwiftPM + WKWebView (test personale)
docs/           Guida iOS/xtool
Launcher.cs     Sorgente del launcher Windows ATMO.exe
scripts/        Icone, hash password developer, preparazione iOS
```

La logica Jev e Developer è condivisa tra frontend, funzioni Vercel e
push-server: nessuna doppia implementazione. In produzione su
[Vercel](https://aliseo-meteo.vercel.app) il frontend statico e le
funzioni in `api/` servono anche Jev e Developer Mode; il push-server serve
per le notifiche a web app chiusa e per l'uso locale completo.

## 🛠️ Developer Mode

Impostazioni → **Sviluppatori** → Developer Dashboard: diagnostica del
motore (fonti usate, pesi e motivazioni, confidence, spread), stato Jev e
circuit breaker, telemetria anonima, richieste/costi stimati, test di Jev e
del fallback.

La protezione è **fail-closed**: senza `DEVELOPER_PASSWORD_HASH` gli endpoint
`/api/developer/*` rispondono `503 not_configured` — mai accesso libero.
Con l'hash impostato richiedono login, la password è verificata solo lato
backend e la sessione dura 30 minuti (con blocco anti brute-force per-IP e
globale). Il token di sessione è firmato HMAC ed è stateless: vale anche se
login e richieste cadono su istanze serverless diverse (chiave derivata
dall'hash e, se impostato, da `DEVELOPER_SESSION_SECRET`, consigliato su
Vercel). Il logout revoca il token sull'istanza che lo riceve; sulle altre
resta valido fino alla scadenza breve. Per
generare l'hash senza esporre la password:

```bash
npm run dev-password:hash
```

Imposta poi il valore stampato come `DEVELOPER_PASSWORD_HASH` (su Vercel:
Settings → Environment Variables, poi redeploy; in locale: riga in
`push-server/.env`). La password in chiaro non va mai nel repo, in chat o
nelle variabili `VITE_*`.

## 🔔 Allerte push (push-server)

Senza backend il browser non può svegliare una web app chiusa: le allerte
gravi viaggiano anche via **Web Push** grazie al mini server in
[`push-server/`](push-server/), che ricontrolla Open-Meteo ogni 30 minuti
per le zone iscritte.

```bash
cd push-server
npm ci
npm run gen-vapid   # genera la TUA coppia di chiavi VAPID
# copia .env.example in .env e inserisci le chiavi: la pubblica la serve il
# server (GET /api/vapid-public-key), il frontend la chiede lì e rileva da
# solo un'eventuale rotazione della coppia (vecchia iscrizione cancellata)
npm start           # http://127.0.0.1:4174
```

Requisiti: sito su **HTTPS** (o localhost) e, su iPhone, app installata dalla
schermata Home con iOS 16.4+. Senza server attivo restano banner in-app e
notifiche ad app aperta. Sul deploy Vercel, senza un URL push-server HTTPS
configurato nell'app, il push è dichiarato non disponibile (le funzioni
Vercel servono Jev/Developer, non il push persistente). Il server ascolta su
`127.0.0.1` di default: imposta `HOST=0.0.0.0` solo se deve raggiungere
telefoni fuori casa, e in quel caso valuta `PUSH_REGISTRATION_TOKEN`.
Gli endpoint di iscrizione accettano solo i push service reali dei browser
(FCM, Apple, Mozilla autopush, Windows WNS): niente endpoint arbitrari.

## 🪟 Launcher Windows (ATMO.exe)

`ATMO.exe` è il punto di avvio unico su Windows: un doppio clic avvia il
push-server (porta 4174), attende che risponda davvero (`GET /api/status`),
serve il frontend buildato su <http://localhost:4173> e apre il browser.
Se il push-server crasha lo riavvia (fino a 3 volte); se non parte, l'app
funziona comunque con il motore statistico. Alla chiusura termina solo i
processi che ha avviato lui, lasciando le porte libere.

Requisiti: Node.js installato (o `node.exe` accanto all'eseguibile, o la
variabile `ATMO_NODE`), dipendenze installate (`npm ci` nella root e in
`push-server/`) e una build presente (`npm run build`).

Il sorgente è [`Launcher.cs`](Launcher.cs) (C# .NET Framework, nessuna
dipendenza). Compilazione su Windows, icona inclusa:

```bat
"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" ^
  /nologo /target:exe /platform:anycpu /out:ATMO.exe ^
  /r:System.dll /win32icon:ATMO.ico Launcher.cs
```

L'icona si rigenera con `npm run icon:exe`. Il binario compilato si scarica
dalle
[GitHub Releases](https://github.com/Thegenius08/aliseo-meteo/releases)
del repository: a ogni tag `v*` il workflow
[`.github/workflows/release.yml`](.github/workflows/release.yml) compila
`Launcher.cs` su runner Windows e pubblica `ATMO.exe` con il checksum
`ATMO.exe.sha256` accanto. Verifica l'integrità in PowerShell con
`(Get-FileHash ATMO.exe -Algorithm SHA256).Hash` (deve coincidere col file
`.sha256`), poi metti `ATMO.exe` nella radice del progetto, accanto a
`dist/` e `push-server/`. In alternativa puoi sempre compilarlo da sorgente
con il comando qui sopra. Il binario non va committato nel repository
(`*.exe` è in `.gitignore`): la Release è l'unico canale di distribuzione.

## 📱 iPhone e iOS

- **PWA (consigliata)** — apri la [demo live](https://aliseo-meteo.vercel.app)
  in Safari (HTTPS obbligatorio per GPS e notifiche), tocca **Condividi** →
  **Aggiungi alla schermata Home**: l'app si avvia a schermo intero come
  un'app nativa. Le notifiche di sistema richiedono iOS 16.4+ e l'app
  installata da Home (limite Apple).
- **Capacitor** — in [`ios/`](ios/) c'è il progetto iOS Capacitor
  (`capacitor.config.json`, appId `com.fvma.meteoconsensus`).
- **xtool (sperimentale, test personale)** — container nativo SwiftPM +
  `WKWebView` in [`xtool/`](xtool/) che include la build web nel bundle:
  `npm run ios:prepare`, poi `cd xtool && xtool dev` su un host
  Linux/WSL/macOS supportato. Guida completa e limiti noti in
  [`docs/IOS-XTOOL.md`](docs/IOS-XTOOL.md).

## 🔒 Sicurezza e privacy

- Chiavi e segreti **solo lato server**: mai nel bundle, mai in variabili
  `VITE_*`, mai nel repository (i `.env` veri sono in `.gitignore`).
- API Jev pubbliche protette da rate limit per IP e globale, cap sulla
  dimensione del body, validazione semantica del payload, CORS ristretto
  alle origini proprie e cache con chiave su hash SHA-256 del payload.
- Developer Mode fail-closed (vedi sopra); header di sicurezza e CSP in
  [`vercel.json`](vercel.json); push-server locale su `127.0.0.1` di default.
- Nessun account, analytics, cookie di profilazione o pubblicità. La
  posizione GPS è letta solo con il consenso dell'utente e resta nel browser
  (`localStorage`: preferenze, preferiti, zone recenti, ultima previsione).
  Le coordinate precise della zona scelta vanno a Open-Meteo (previsioni,
  qualità dell'aria e ricerca città, inclusa la query digitata) e a
  BigDataCloud per il nome della località dal GPS (che secondo le sue
  condizioni può aggregare IP e coordinate per migliorare la propria
  geolocalizzazione IP); mappa/radar/satellite scaricano tile da
  OpenFreeMap, RainViewer ed EUMETSAT. Al backend dell'app per l'analisi Jev
  arrivano dati meteo aggregati e coordinate arrotondate a circa 1 km (2
  decimali, ri-arrotondate anche lato server prima dell'invio a TypeSafe AI).
  Hosting su Vercel (log tecnici/IP secondo le sue condizioni); lato server
  solo metriche aggregate e contatori anti-abuso su Redis (Upstash/Vercel
  KV) con IP hashato SHA-256 e scadenza breve. Iscrizioni push (coordinate +
  nome zona) sul push-server, potate dopo 180 giorni di inattività.
  Titolare: Matteo Fumagalli (Thegenius08), contatto tramite questo
  repository; dettagli e diritti nel pannello "Privacy e dati" nel footer
  dell'app.
- Per segnalare una vulnerabilità vedi [`SECURITY.md`](SECURITY.md).

## 🙏 Crediti e fonti dati

- Dati meteo: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0) e i
  servizi meteorologici nazionali dei modelli utilizzati (ECMWF, DWD, NOAA,
  Météo-France, ItaliaMeteo/ARPAE, UK Met Office e gli altri nel registry).
  L'uso gratuito di Open-Meteo è per scopi non commerciali: per un uso
  commerciale serve il piano apposito.
- Radar precipitazioni: [RainViewer](https://www.rainviewer.com/).
- Satellite (nuvole osservate Meteosat MTG): Contains modified
  [EUMETSAT](https://www.eumetsat.int/) Meteosat product 2026 (anno di
  pubblicazione/distribuzione dei dati mostrati).
- Mappe: [OpenFreeMap](https://openfreemap.org/) /
  [OpenMapTiles](https://openmaptiles.org/) ©
  [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors,
  rendering [MapLibre GL](https://maplibre.org/) (BSD-3-Clause, vedi
  [`NOTICE.md`](NOTICE.md)).
- Geocoding inverso: [BigDataCloud](https://www.bigdatacloud.com/).
- Motore decisionale opzionale: [TypeSafe AI](https://typesafe.ai) (Jev).

## 🤝 Contribuire

Bug, idee e pull request sono benvenuti: leggi
[`CONTRIBUTING.md`](CONTRIBUTING.md) per setup, test obbligatori e regole
sulla GUI.

## 📄 Licenza

Distribuito con licenza **MIT**: vedi [`LICENSE`](LICENSE). Le fonti dati e
il software di terze parti restano soggetti alle rispettive licenze e
attribuzioni: elenco completo in [`NOTICE.md`](NOTICE.md).

---

<div align="center">

Realizzato da **Fvma** · Aliseo v3.4.4-beta

</div>
