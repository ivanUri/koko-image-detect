$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$workerRoot = Join-Path $root 'image-worker-zig'

Write-Host 'Khởi động Zig image worker tại http://127.0.0.1:8788 ...'
Push-Location $workerRoot
zig build -Doptimize=ReleaseFast
Start-Process -FilePath (Join-Path $root 'image-worker-zig\zig-out\bin\kokow-image-worker.exe') `
  -ArgumentList '8788' `
  -WorkingDirectory $root `
  -WindowStyle Hidden
Pop-Location

Write-Host 'Khởi động native Zig frontend tại http://localhost:3008 ...'
Start-Process -FilePath (Join-Path $root 'image-worker-zig\zig-out\bin\kokow-image-web.exe') `
  -ArgumentList '3008' `
  -WorkingDirectory $root `
  -WindowStyle Hidden

