$ErrorActionPreference = 'Stop'
$zig = (Get-Command zig -ErrorAction Stop).Source
$root = Split-Path -Parent $PSScriptRoot

Push-Location $PSScriptRoot
try {
  & $zig build -Doptimize=ReleaseFast
  Push-Location $root
  try {
    & (Join-Path $PSScriptRoot 'zig-out\bin\kokow-image-worker.exe') 8787
  } finally {
    Pop-Location
  }
} finally {
  Pop-Location
}
