#!/usr/bin/env bash
# Verifica il contenuto dell'IPA generato da xtool (da eseguire in WSL).
# Uso: bash scripts/ios-xtool-verify.sh [IPA_PATH]
set -euo pipefail

IPA="${1:-$HOME/Aliseo-xtool-build/xtool/Aliseo.ipa}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [ ! -f "$IPA" ]; then
  echo "IPA non trovato: $IPA" >&2
  exit 1
fi
echo "IPA: $IPA ($(du -h "$IPA" | cut -f1))"

unzip -q "$IPA" -d "$WORK"
APP="$WORK/Payload/Aliseo.app"
if [ ! -d "$APP" ]; then
  echo "Payload/Aliseo.app assente dentro l'IPA" >&2
  exit 1
fi

echo
echo "== Contenuto .app =="
ls -la "$APP"

echo
echo "== Bundle risorse SwiftPM =="
BUNDLE="$(find "$APP" -maxdepth 1 -iname '*.bundle' | head -1)"
echo "bundle: ${BUNDLE:-<nessuno>}"

WEB="$(find "$APP" -type d -iname web | head -1)"
if [ -n "$WEB" ]; then
  echo "web: $WEB"
  echo "-- file principali --"
  for f in index.html manifest.json sw.js; do
    [ -f "$WEB/$f" ] && echo "  OK $f" || echo "  MANCANTE $f"
  done
  echo "-- assets: $(ls "$WEB/assets" 2>/dev/null | wc -l) file --"
  echo "-- maplibre worker: $(ls "$WEB/maplibre" 2>/dev/null | tr '\n' ' ')"
else
  echo "ATTENZIONE: cartella web non trovata nel bundle" >&2
fi

echo
echo "== Info.plist (chiavi rilevanti) =="
grep -A1 -iE "CFBundleIdentifier|CFBundleDisplayName|NSLocationWhenInUseUsageDescription|MinimumOSVersion|UISupportedInterfaceOrientations" "$APP/Info.plist" || true

echo
echo "== Binario =="
ls -la "$APP/Aliseo"
if command -v file >/dev/null 2>&1; then file "$APP/Aliseo"; fi

echo
echo "== Simboli ponte nativo nel binario =="
# I literal Swift sono UTF-8 senza terminatore NUL: `strings` può non vederli,
# quindi cerchiamo i byte direttamente con grep -a.
for s in "webkit.messageHandlers" "onAliseoNative" "notifications.schedule" "liveActivity.getStatus" "aliseo.weather"; do
  if grep -a -q "$s" "$APP/Aliseo"; then
    echo "  OK $s"
  else
    echo "  (non trovato) $s"
  fi
done

echo
echo "== Firma / provisioning =="
if command -v codesign >/dev/null 2>&1; then
  codesign -dv "$APP" 2>&1 | head -5 || true
else
  echo "codesign non disponibile in questa toolchain (atteso su Linux/WSL)"
fi
echo "OK verifica completata"
