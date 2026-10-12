// swift-tools-version: 6.0
import PackageDescription

// Container iOS nativo per MeteoConsensus/Aliseo, compatibile con xtool.
//
// xtool compila PACCHETTI SwiftPM (non progetti Xcode) e collega il target
// all'eseguibile dell'app. La build web (Resources/web) è inclusa nel bundle e
// servita da uno schema dedicato `aliseo://` (vedi WebSchemeHandler).
//
// NB: xtool usa prodotti `.library` (vedi docs ufficiali "Appex" per le
// estensioni). La build web NON e' versionata: viene generata da
// `npm run build` e copiata da scripts/ios-xtool-prepare.mjs.
let package = Package(
    name: "Aliseo",
    platforms: [
        .iOS(.v16)
    ],
    products: [
        .library(
            name: "Aliseo",
            targets: ["Aliseo"]
        )
    ],
    targets: [
        .target(
            name: "Aliseo",
            path: "Sources/Aliseo",
            resources: [
                .copy("Resources/web")
            ]
        )
    ]
)
