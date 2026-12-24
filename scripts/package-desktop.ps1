param([string]$ElectronVersion = "45.8.2")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $root (".output/desktop-stage-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item -LiteralPath (Join-Path $root "electron/main.cjs"), (Join-Path $root "electron/preload.cjs"), (Join-Path $root "electron/package.json"), (Join-Path $root "electron/package-lock.json"), (Join-Path $root "electron/tray-icon.png") -Destination $stage
New-Item -ItemType Directory -Path (Join-Path $stage "dist") | Out-Null
Copy-Item -LiteralPath (Join-Path $root ".output/public") -Destination (Join-Path $stage "dist/client") -Recurse
Copy-Item -LiteralPath (Join-Path $root ".output/server") -Destination (Join-Path $stage "dist/server") -Recurse
Push-Location $stage
try {
  npm ci --omit=dev
  if ($LASTEXITCODE -ne 0) { throw "Desktop dependency installation failed" }
} finally { Pop-Location }
npx --yes @electron/packager $stage "Inkveil" --platform=win32 --arch=x64 "--electron-version=$ElectronVersion" "--out=$(Join-Path $root 'desktop-release')" --overwrite
if ($LASTEXITCODE -ne 0) { throw "Desktop packaging failed" }
