#!/usr/bin/env bash
# Sincronizza la copia canonica (repo) verso la build dir WSL usata da xtool.
# Uso:  bash scripts/ios-xtool-sync.sh [REPO_PATH] [BUILD_DIR]
#   REPO_PATH default: /mnt/c/Users/Utente/Desktop/meteoprog/meteo-consensus-app
#   BUILD_DIR default: $HOME/Aliseo-xtool-build
set -euo pipefail

REPO="${1:-/mnt/c/Users/Utente/Desktop/meteoprog/meteo-consensus-app}"
BUILD="${2:-$HOME/Aliseo-xtool-build}"

if [ ! -d "$REPO/xtool" ]; then
  echo "Repo non trovato in $REPO (atteso $REPO/xtool)" >&2
  exit 1
fi
if [ ! -d "$REPO/dist" ]; then
  echo "dist/ assente: esegui prima 'npm run ios:prepare' (o npm run build)" >&2
  exit 1
fi

mkdir -p "$BUILD/Sources/Aliseo"

# 1) Configurazione progetto
cp "$REPO/xtool/Package.swift" "$BUILD/Package.swift"
cp "$REPO/xtool/xtool.yml" "$BUILD/xtool.yml"
cp "$REPO/xtool/Info.plist" "$BUILD/Info.plist"

# 2) Sorgenti Swift
rm -f "$BUILD/Sources/Aliseo/"*.swift
cp "$REPO/xtool/Sources/Aliseo/"*.swift "$BUILD/Sources/Aliseo/"

# 3) Risorse (icona)
mkdir -p "$BUILD/Resources"
if [ -d "$REPO/xtool/Resources" ]; then
  cp -r "$REPO/xtool/Resources/." "$BUILD/Resources/"
fi

# 4) Build web -> Resources/web (il resto delle risorse resta intatto)
rm -rf "$BUILD/Sources/Aliseo/Resources/web"
mkdir -p "$BUILD/Sources/Aliseo/Resources/web"
cp -r "$REPO/dist/." "$BUILD/Sources/Aliseo/Resources/web/"

echo "OK sync -> $BUILD"
