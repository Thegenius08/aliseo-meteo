#!/usr/bin/env bash
# Prepara il container iOS xtool (Linux / macOS).
# Wrapper del core cross-platform: scripts/ios-xtool-prepare.mjs
#
# Uso:  bash scripts/ios-xtool-prepare.sh
# Nota: la COMPILAZIONE iOS richiede xtool su Linux/WSL/macOS (vedi docs/IOS-XTOOL.md).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
node "$HERE/ios-xtool-prepare.mjs"
