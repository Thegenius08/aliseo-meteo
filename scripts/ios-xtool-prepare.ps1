# Prepara il container iOS xtool (Windows / PowerShell).
# Wrapper del core cross-platform: scripts/ios-xtool-prepare.mjs
#
# Uso:  pwsh -File scripts/ios-xtool-prepare.ps1
# Nota: la COMPILAZIONE iOS richiede xtool su Linux/WSL/macOS (vedi docs/IOS-XTOOL.md).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
node (Join-Path $PSScriptRoot 'ios-xtool-prepare.mjs')
if ($LASTEXITCODE -ne 0) { throw "ios-xtool-prepare.mjs è terminato con codice $LASTEXITCODE" }
