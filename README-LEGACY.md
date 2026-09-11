# MeteoConsensus — LEGACY High Sierra (uso privato, no App Store)

Branch `legacy-high-sierra`. Interfaccia e funzioni **identiche** alla `main`.
Cambia solo il contenitore nativo: Capacitor 8 → Cordova 8 + cordova-ios 5.

Target: macOS 10.13.6 + Xcode 10.1 + iOS SDK 12.1 + Node 14 + React 18.2 + Vite 3 + Cordova CLI 8 + cordova-ios 5.

## 1. Setup iMac 2011

```bash
nvm use  # legge .nvmrc -> 14.21.3
npm run legacy:install
```

## 2. Build + Cordova

```bash
npm run legacy:build    # 2. build web Vite (base ./, target es2015)
npm run legacy:sync     # 3. copia dist/ -> www/
npm run legacy:platform # solo prima volta: cordova platform add ios@5.1.1
npm run legacy:prepare   # 4. prepara platforms/ios
```

Oppure tutto insieme: `npm run legacy:full`.

## 3. Compilazione iOS

```bash
npm run legacy:build-ios
# oppure apri platforms/ios/MeteoConsensus.xcodeproj con Xcode 10.1,
# firma con il tuo Apple ID personale (Team) e installa su iPhone/iPad via USB.
```

## Note

- `main` moderna (Capacitor 8, React 19, Vite 8) non toccata.
- Service Worker e Web Push disabilitati dentro Cordova (iOS 12 WKWebView non li supporta): restano banner in-app e notifiche ad app aperta.
- Geolocalizzazione via `cordova-plugin-geolocation`.
- `ios/` di Capacitor ignorato in questa branch.
- Esegui `legacy:platform` e `legacy:prepare` SOLO sull'iMac (Node 14/npm 6):
  Cordova 8 passa `--production` a npm e gli npm moderni (7+) lo leggono come
  `--omit=dev`, cancellando i devDependencies. Se la cartella contiene già un
  `node_modules` della `main`, cancellalo prima o parti da un clone fresco.
