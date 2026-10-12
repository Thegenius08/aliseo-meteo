#!/usr/bin/env bash
# PROBE (sola verifica, non modifica la build principale):
# testa se xtool riesce a pacchettizzare un'estensione WidgetKit (.appex)
# all'interno dell'IPA. Lavora su una COPIA scratch del build dir.
# Uso: bash scripts/ios-xtool-widget-probe.sh
set -euo pipefail

SRC="$HOME/Aliseo-xtool-build"
TEST="$HOME/Aliseo-widget-probe"

rm -rf "$TEST"
cp -r "$SRC" "$TEST"
rm -rf "$TEST/.build" "$TEST/xtool"

# 1) Widget target
mkdir -p "$TEST/Sources/AliseoWidget"
cat > "$TEST/Sources/AliseoWidget/Widget.swift" <<'SWIFT'
import WidgetKit
import SwiftUI

@main
struct AliseoWidgetBundle: WidgetBundle {
    var body: some Widget { AliseoWidget() }
}

struct AliseoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AliseoWidget", provider: Provider()) { entry in
            VStack(spacing: 4) {
                Text("Aliseo").font(.headline)
                Text(entry.date, style: .time).font(.caption)
            }
            .padding()
        }
        .supportedFamilies([.systemSmall, .systemMedium])
        .configurationDisplayName("Aliseo")
        .description("Meteo Aliseo")
    }
    struct Entry: TimelineEntry { var date = Date() }
    struct Provider: TimelineProvider {
        func placeholder(in context: Context) -> Entry { Entry() }
        func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry()) }
        func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
            completion(Timeline(entries: [Entry()], policy: .after(.now + 3600)))
        }
    }
}
SWIFT

# 2) Package.swift con il secondo prodotto/target
cat > "$TEST/Package.swift" <<'SWIFT'
// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Aliseo",
    platforms: [.iOS(.v16)],
    products: [
        .library(name: "Aliseo", targets: ["Aliseo"]),
        .library(name: "AliseoWidget", targets: ["AliseoWidget"]),
    ],
    targets: [
        .target(name: "Aliseo", path: "Sources/Aliseo", resources: [.copy("Resources/web")]),
        .target(name: "AliseoWidget", path: "Sources/AliseoWidget"),
    ]
)
SWIFT

# 3) Info.plist dell'estensione
cat > "$TEST/AliseoWidget-Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSExtension</key>
    <dict>
        <key>NSExtensionPointIdentifier</key>
        <string>com.apple.widgetkit-extension</string>
    </dict>
</dict>
</plist>
PLIST

# 4) xtool.yml: prodotto app + estensione
cat > "$TEST/xtool.yml" <<'YAML'
version: 1
bundleID: com.fvma.meteoconsensus
product: Aliseo
iconPath: Resources/AppIcon.png
infoPath: Info.plist
extensions:
  - product: AliseoWidget
    infoPath: AliseoWidget-Info.plist
YAML

echo "== build widget probe =="
cd "$TEST"
set +e
xtool dev build --ipa 2>&1 | grep -E "error:|Build failed|Wrote to|appex|extension|PlugIns" | tail -40
BUILD_RC=${PIPESTATUS[0]}
set -e

echo "== esito =="
echo "exit=$BUILD_RC"
IPA="$TEST/xtool/Aliseo.ipa"
if [ -f "$IPA" ]; then
  W="$(mktemp -d)"
  unzip -q "$IPA" -d "$W"
  echo "IPA generato: $(du -h "$IPA" | cut -f1)"
  echo "-- ricerca .appex --"
  find "$W" -iname "*.appex" || echo "(nessuna estensione nel pacchetto)"
  ls "$W/Payload/Aliseo.app" 2>/dev/null
  rm -rf "$W"
else
  echo "Nessun IPA prodotto."
fi
