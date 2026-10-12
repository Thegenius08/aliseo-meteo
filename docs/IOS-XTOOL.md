# MeteoConsensus / Aliseo su iOS con xtool

Documento operativo per compilare ed eseguire l'app su iPhone **personale** usando
[xtool](https://github.com/xtool-org/xtool). Fase 1: solo test personale. Nessuna
distribuzione, nessun TestFlight, nessun certificato a pagamento.

> Stato reale di questo documento: verificato lato **web** (build, test, lint,
> copia asset) sul repository. La **compilazione iOS con xtool NON è stata
> eseguita** in questo ambiente (Windows senza toolchain Swift/xtool/Xcode):
> i comandi iOS sono quelli ufficiali di xtool e vanno lanciati su un host
> supportato (Linux / WSL / macOS). Vedi "Limiti e cose non verificate".

---

## 1. Architettura scelta e motivazione

**Scelta: contenitore iOS nativo Swift (SwiftPM) + `WKWebView` che carica la build
web locale inclusa nel bundle.**

Perché:

- **xtool compila pacchetti SwiftPM**, non progetti Xcode. Il progetto Capacitor
  esistente in `ios/` è un `.xcodeproj` (Xcode + CocoaPods/SwiftPM) → **non è
  compilabile con xtool**. Non viene toccato.
- L'app resta **React/Vite** (nessuna riscrittura): la `dist/` viene inclusa nel
  bundle dell'app e servita offline da uno schema dedicato `aliseo://`.
- Non si punta al sito pubblico: l'interfaccia principale si apre **senza rete**;
  solo le API meteo (Open‑Meteo, RainViewer, Esri, geocoding) restano online,
  esattamente come nel web.

Componenti:

```
xtool/
  Package.swift                 # pacchetto SwiftPM (executableTarget, iOS 16+)
  xtool.yml                     # config app per xtool (bundleID, icona, Info.plist)
  Info.plist                    # chiavi extra (nome, orientamento, permesso GPS)
  Resources/AppIcon.png         # 1024x1024 (generata)
  Sources/Aliseo/
    AliseoApp.swift             # @main SwiftUI App
    ContentView.swift           # host a tutto schermo
    WebView.swift               # WKWebView + delegate (link esterni, alert, reload)
    WebSchemeHandler.swift      # serve Resources/web via schema aliseo://
    Resources/web/              # copia di dist/ (generata, non versionata)
```

Perché uno **schema dedicato** invece di `file://`: un'origine `file://` è opaca,
quindi `fetch()`, `localStorage` e `navigator.geolocation` si comportano in modo
incoerente in WKWebView. `WKURLSchemeHandler` (API pubblica, iOS 11+) fornisce
un'origine stabile e sicura.

### Compatibilità con le funzionalità esistenti

| Funzionalità | Stato nel container |
|---|---|
| UI React/Vite, temi, liquid glass | ✅ inclusa (build locale) |
| API meteo multi-modello, consenso | ✅ `fetch` https (ATS consente https di default) |
| Mappe (MapLibre) + worker | ✅ file worker inclusi (`Resources/web/maplibre/`) |
| Ricerca località / preferiti | ✅ |
| Geolocalizzazione (`navigator.geolocation`) | ⚠️ richiede `NSLocationWhenInUseUsageDescription` (presente) e WebKit; se il prompt non compare, resta la scelta manuale. Bridge nativo = possibile estensione futura |
| PWA service worker (`sw.js`) | ⚠️ non supportato sugli schemi custom in WKWebView: la registrazione fallisce in modo silenzioso. L'app funziona comunque; l'offline dell'**shell** è garantito dal bundle locale |
| Notifiche push di sistema | ⚠️ non incluse in fase 1 (richiedono capability + server) |
| Icone/splash PWA | ✅ asset inclusi; icona app via `iconPath` |

---

## 2. Prerequisiti e versioni

Secondo la documentazione ufficiale (`xtool.sh/documentation`), su **Linux/WSL**:

- **Swift 6.4** toolchain (`swift --version` → `Swift version 6.4`).
- **usbmuxd** (+ `libimobiledevice-utils` per `ideviceinfo`).
- **Xcode 27 `.xip`** scaricato da developer.apple.com (serve per generare l'SDK
  Darwin; richiede login Apple ID). xtool estrae e installa l'SDK:
  `swift sdk list` deve mostrare `darwin`.
- Su **Windows**: usare **WSL** + USB passthrough (USBIPD), oppure il relay via
  iTunes (vedi issue xtool #19). `xtool` è un AppImage Linux.
- **xtool** ultima release (`xtool-<arch>.AppImage` → rinominato `xtool` nel PATH).
- Un **Apple Account personale** (gratuito) e un iPhone con **Developer Mode**.

Versioni verificate nel repo: Node/npm attuali; Vite 8 / Rolldown; Capacitor 8 (solo
per il progetto `ios/` legacy, non usato da xtool).

---

## 3. Installazione xtool (dalla doc ufficiale)

```bash
# 1. log in (modalità PASSWORD per account Apple gratuito)
xtool setup
#   Choose: 1: Password  (works with any Apple ID, uses private APIs)
#   Inserire email + password + 2FA.  NB: le credenziali vanno SOLO ad Apple.

# 2. SDK: fornire il path di Xcode.xip quando richiesto
swift sdk list      # atteso: darwin
```

Sul sito ufficiale è spiegato anche il login con **API Key** (solo per chi ha un
Apple Developer Program a pagamento). Nel nostro caso si usa **Password**.

---

## 4. Configurazione progetto (già presente)

`xtool/xtool.yml`:

```yaml
version: 1
bundleID: com.fvma.meteoconsensus   # riutilizza l'appId di capacitor.config.json
iconPath: Resources/AppIcon.png     # 1024x1024 generata dallo script
infoPath: Info.plist                # chiavi extra (GPS, orientamento, nome)
```

`xtool/Info.plist` contiene solo il necessario: `CFBundleDisplayName`,
`UISupportedInterfaceOrientations` e `NSLocationWhenInUseUsageDescription`
(motivazione chiara mostrata da iOS al primo uso del GPS). Nessun permesso
superfluo, nessuna API privata.

> Su dispositivo fisico xtool prefissa il bundle id con un identificatore di
> account (es. `XTL-1234.com.fvma.meteoconsensus`): è normale per l'account
> gratuito e non richiede azioni.

---

## 5. Comandi esatti per compilare

**Prima**: preparare la build web (eseguibile ovunque, anche Windows):

```bash
npm run build                 # oppure:
npm run ios:prepare           # build + copia in Resources/web + icona + verifica
```

**Poi**, su host con xtool (Linux/WSL/macOS):

```bash
cd xtool
xtool dev                     # build + install + launch sul device collegato
```

Comandi utili:

```bash
xtool devices                 # elenco dispositivi
cd xtool && xtool dev         # ricompila e reinstalla
xtool --help                  # verifica le opzioni realmente disponibili
```

> Non inventare flag: controllare sempre `xtool <subcommand> --help` sulla
> versione installata.

Al primo `xtool dev`:
1. collegare l'iPhone via USB;
2. tap **Trust** sul telefono quando compare;
3. se richiesto, attivare **Developer Mode** (Impostazioni → Privacy e sicurezza);
4. al primo avvio dell'app: **Impostazioni → Generali → VPN e gestione
   dispositivo → [email] → Autorizza**.

Artefatti generati (ispezionabili):

```bash
ls xtool/xtool/Aliseo.app        # bundle costruito (da xtool dev)
plutil -p xtool/xtool/Aliseo.app/Info.plist
```

---

## 6. Test

```bash
# Web (verificabile ovunque, incluso Windows)
npm run test        # 493 test
npm run lint        # 0 errori
npm run build       # build web
node scripts/ios-xtool-prepare.mjs   # copia asset + icona + verifica

# iOS (solo su host xtool)
cd xtool && xtool dev
```

Verifiche asset già automatizzate in `scripts/ios-xtool-prepare.mjs`:
`index.html`, `manifest.json`, `sw.js` presenti e `assets/` non vuota.

Check manuali consigliati sul device: apertura app, ricerca località, previsione
oraria/giornaliera, mappa (pan/zoom), permesso GPS (accetta/rifiuta), scroll e
tastiera, tema scuro, cambio modalità Liquid Glass/Classico.

---

## 7. Limiti dell'account Apple gratuito

- Nessun profilo di distribuzione, nessun TestFlight, nessun App Store.
- I profili gratuiti scadono dopo **7 giorni**: l'app va reinstallata con
  `xtool dev`.
- xtool prefissa il bundle id (vedi §4).
- Alcune entitlement non funzionano con account gratuiti (Network Extension, ecc.):
  non servono in fase 1.
- Le credenziali Apple (modalità password) usano API private di Apple: xtool è
  open source, le credenziali vanno solo ad Apple.

---

## 8. Funzionalità non ancora supportate / adattamenti minimi

- **Service worker su schema custom**: non supportato. Impatto: nessuna cache
  runtime offline per gli asset di rete; l'app parte comunque offline (bundle
  locale). Adattamento futuro: disattivare la registrazione `sw.js` quando
  `location.protocol !== 'https:'`.
- **Geolocalizzazione in WKWebView**: dipende dall'autorizzazione dell'app. Se il
  prompt non comparisse, adattamento minimo: bridge JS↔Swift
  (`WKScriptMessageHandler`) che espone la posizione nativa a
  `navigator.geolocation`.
- **Push di sistema**: non incluso in fase 1.

---

## 9. Riprodurre la build da zero

```bash
# 0. requisiti host: Swift 6.4, usbmuxd, Xcode 27.xip, xtool (vedi §2)
git clone <repo> && cd meteo-consensus-app

# 1. dipendenze web + controlli + build + asset iOS
npm ci
npm test && npm run lint
npm run ios:prepare        # genera xtool/Sources/Aliseo/Resources/web + AppIcon.png

# 2. autenticazione xtool (una tantum)
xtool setup                # modalità Password + path Xcode.xip

# 3. build & install sul device (USB collegato, trust, developer mode)
cd xtool
xtool dev
```

---

## 10. Prossimi passi per installare su iPhone

1. Su un host Linux/WSL/macOS installare Swift 6.4, usbmuxd, xtool e Xcode 27 xip.
2. `xtool setup` (Password, account Apple gratuito).
3. `npm run ios:prepare` (già funzionante; verifica asset + icona).
4. Collegare l'iPhone, `cd xtool && xtool dev`, autorizzare/attivare Developer Mode.
5. Testare sull'hardware (checklist §6).
6. (Opzionale, fase 2) Bridge geolocalizzazione nativo e disattivazione `sw.js`
   su schema custom.

---

## 11. Limiti e cose NON verificate in questo ambiente

- **Windows senza toolchain**: `swift`, `xtool`, `xcodebuild`, `pod` non sono
  installati → la **compilazione iOS** va eseguita nella copia WSL (vedi §12, dove
  è stata realmente eseguita con xtool 1.21.0 + Swift 6.4).
- Verificato realmente: `npm run build`, `npm test` (518 pass), `npm run lint`
  (0 errori), `node scripts/ios-xtool-prepare.mjs` (asset + icona 1024×1024).
- Il progetto Capacitor in `ios/` è **preservato e non usato** da questa procedura.

---

## 12. Funzionalità native iOS (Fase 1–2)

### 12.1 Notifiche locali (`UserNotifications`)

- Swift: `xtool/Sources/Aliseo/WeatherNotifications.swift` +
  `NotificationCoordinator.swift`.
- La **logica meteo** (quali eventi avvisare) è nel web: `src/services/weatherNotificationPlanner.js`
  (funzione pura, testata). Swift si limita a programmare gli eventi con
  `UNCalendarNotificationTrigger`, rimuovendo prima i pending con prefisso
  `aliseo.` (niente duplicati/obsoleti).
- Categorie: `rain`, `heavyRain`, `storm`, `wind`, `frost`. Soglie configurabili
  (probabilità, accumulo, raffiche, gelo) e finestra di pianificazione.
- Il tap sulla notifica apre l'app e il pannello **Avvisi e funzioni iOS**
  (evento nativo `notificationOpen`).
- **Limite reale**: sono notifiche locali, aggiornate quando l'app è in uso.
  NON è un monitoraggio continuo a schermo spento.

### 12.2 Ponte JavaScript ↔ Swift (`WKScriptMessageHandler`)

- Handler unico: `aliseo`. Allowlist esplicita in `NativeBridge.swift`.
- Lo shim `NativeShim.swift` inietta `window.AliseoNative` (API a Promise).
- Lato web: `src/services/nativeBridge.js` rileva il ponte e degrada senza errori
  (PWA identica).

Protocollo (richiesta `{ id, method, params }`, risposta
`window.__aliseoNativeResolve({ id, result?, error? })`):

| Metodo | Parametri | Risposta |
|---|---|---|
| `native.getInfo` | — | `{ platform, systemVersion, model, notificationsAvailable, liveActivitySupported }` |
| `notifications.getStatus` | — | `{ available, authorization }` |
| `notifications.requestPermission` | — | `{ authorization }` |
| `notifications.schedule` | `{ events: [{id,category,title,body,triggerAt,url}] }` | `{ scheduled }` |
| `notifications.cancelAll` | — | `{ cancelled }` |
| `notifications.openSettings` | — | `{ opened }` |
| `liveActivity.getStatus` | — | `{ supported, systemEnabled, extensionBundled, active, reason }` |
| `liveActivity.start/update/end` | `{ ... }` | `{ started/updated/ended, reason }` |

Evento nativo → web: `window.onAliseoNative({ event, payload })`
(es. `notificationOpen`).

### 12.3 UI

- Pannello **Avvisi e funzioni iOS** (`src/components/sheets/NotificationsSheet.jsx`),
  aperto da Impostazioni. Mostra disponibilità, stato permessi, categorie,
  soglie, ore di silenzio, anteprima dei prossimi avvisi e lo stato Live Activity.
- Preferenze persistite in `localStorage` (`meteo_native_notif_prefs_v1`).

### 12.4 Verifiche automatiche

- `npm test` → 518 test (planner, preferenze, ponte in assenza di nativo inclusi).
- `node scripts/ios-xtool-sync.sh` (in WSL) → copia i sorgenti nella build dir.
- `node scripts/ios-xtool-verify.sh` (in WSL) → estrae l'IPA e verifica binario,
  risorse web, Info.plist e simboli del ponte.

---

## 13. Live Activity / WidgetKit — esito reale

**Testato con un probe dedicato** (`scripts/ios-xtool-widget-probe.sh`, eseguito
su una copia scratch per non toccare la build principale):

- ✅ xtool **pacchettizza le estensioni**: con `xtool.yml`
  `product:` + `extensions:` e un secondo prodotto `.library`, l'IPA generato
  contiene `Payload/Aliseo.app/PlugIns/AliseoWidget.appex` (build exit 0).
- ⚠️ **Blocco reale = condivisione dati + firma.**
  - Un widget/Live Activity *con dati reali* deve leggere lo stato dell'app da un
    contenitore condiviso → richiede l'entitlement **App Group**
    (`com.apple.security.application-groups`), che con un **account Apple
    gratuito** typically non è concedibile.
  - La firma delle estensioni `.appex` con account gratuito non è garantita;
    non è stata testata perché richiede l'accesso all'Apple ID (non eseguito).
  - Inoltre `containerBackground(_:for:)` richiede **iOS 17**, mentre il pacchetto
    è `iOS 16`: l'estensione andrebbe isolata o il target alzato.
- Conseguenza: nella release attuale **la Live Activity NON è attivata** e
  `LiveActivityController` riporta correttamente `supported=false`
  (`widget_extension_not_bundled`). L'app principale resta compilabile e firmabile.
- Per abilitarla serviranno: (a) App Group entitlement (account a pagamento o
  verifica con l'account dell'utente), (b) `NSSupportsLiveActivities` nell'Info.plist,
  (c) target/estensioni `.appex` firmabili.

---

## 14. Comandi reali eseguiti (WSL Ubuntu-24.04, xtool 1.21.0)

```bash
# sincronizza i sorgenti dal repo alla build dir
bash /mnt/c/Users/Utente/Desktop/meteoprog/meteo-consensus-app/scripts/ios-xtool-sync.sh

# genera l'IPA
cd ~/Aliseo-xtool-build
xtool dev build --ipa          # -> "Wrote to ~/Aliseo-xtool-build/xtool/Aliseo.ipa"

# verifica il contenuto dell'IPA
bash /mnt/c/.../scripts/ios-xtool-verify.sh
```

Artefatto: `~/Aliseo-xtool-build/xtool/Aliseo.ipa` (≈8.8 MB).
Contiene: `Payload/Aliseo.app` (Mach-O arm64), `Aliseo_Aliseo.bundle/web/*`
(index.html, manifest.json, sw.js, 27 asset, worker MapLibre), Info.plist con
`CFBundleIdentifier=com.fvma.meteoconsensus`, `MinimumOSVersion=16.0`,
`NSLocationWhenInUseUsageDescription`. Simboli del ponte nativo tutti presenti.

---

## 15. Come verificare le notifiche su iPhone

1. Installa l'app (su host con xtool e iPhone collegato): `cd ~/Aliseo-xtool-build && xtool dev`.
   *Nota: questa fase NON esegue l'installazione automatica sul tuo iPhone.*
2. Apri l'app → **Impostazioni → Avvisi e funzioni iOS**.
3. Tocca **Avvia notifiche** → iOS chiede il permesso (solo ora, mai all'avvio).
4. Attiva l'interruttore **Avvisi meteo**, scegli le categorie e regola le soglie.
5. Torna alla Home: al caricamento delle previsioni gli avvisi vengono
   programmati; l'anteprima nel pannello mostra cosa verrà notificato.
6. Per testare subito: imposta soglie basse (es. probabilità pioggia 20%) con
   pioggia prevista nelle prossime ore.
7. Tocca una notifica → l'app si apre sul pannello Avvisi.
8. Con permesso negato: il pannello mostra "Negate" e il tasto
   **Apri impostazioni iOS**.

