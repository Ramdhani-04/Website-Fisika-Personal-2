$ErrorActionPreference = 'Stop'
$indexPath = Join-Path $PSScriptRoot 'index.html'
if (-not (Test-Path -LiteralPath $indexPath -PathType Leaf)) { throw 'index.html tidak ditemukan di folder website.' }
Start-Process -FilePath $indexPath
