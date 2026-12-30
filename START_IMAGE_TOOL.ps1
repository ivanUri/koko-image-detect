$ErrorActionPreference = 'Stop'
$root = 'F:\kokoW-image-localization'

Write-Host 'Khởi động Zig image worker tại http://127.0.0.1:8788 ...'
Push-Location (Join-Path $root 'image-worker-zig')
zig build -Doptimize=ReleaseFast
Start-Process -FilePath (Join-Path $root 'image-worker-zig\zig-out\bin\kokow-image-worker.exe') `
  -ArgumentList '8788' `
  -WorkingDirectory (Join-Path $root 'image-worker-zig\zig-out\bin') `
  -WindowStyle Hidden
Pop-Location

Write-Host 'Khởi động native Zig frontend tại http://localhost:3008 ...'
Start-Process -FilePath (Join-Path $root 'image-worker-zig\zig-out\bin\kokow-image-web.exe') `
  -ArgumentList '3008' `
  -WorkingDirectory (Join-Path $root 'image-worker-zig\zig-out\bin') `
  -WindowStyle Hidden

