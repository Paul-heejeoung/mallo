# 시험할 자리를 차린다: 정식 NVDA를 받아 nvda 폴더에 풀고, 새 윈도우가 띄우는 첫 설정 창을 닫는다(아무것도 고르거나 동의하지 않는다).
param([string]$Version = '2026.3.3')
$ErrorActionPreference = 'Stop'
gh release download "release-$Version" -R nvaccess/nvda -p "nvda_$Version.exe" -D dl
$f = "dl\nvda_$Version.exe"; (Get-FileHash $f).Hash; $s = Get-AuthenticodeSignature $f; "$($s.Status) $($s.SignerCertificate.Subject)"
if ($s.Status -ne 'Valid') { throw 'NVDA 설치 파일의 서명이 맞지 않음' }
$p = Start-Process $f -ArgumentList '--create-portable-silent', "--portable-path=$pwd\nvda" -PassThru
if (-not $p.WaitForExit(240000)) { $p.Kill(); throw 'NVDA를 풀지 못함' }
for ($i = 0; $i -lt 60 -and -not (Test-Path nvda\nvda.exe); $i++) { Start-Sleep 1 }
Get-Process WWAHost, SystemPropertiesPerformance -ErrorAction SilentlyContinue | ForEach-Object { "닫음: $($_.ProcessName) $($_.MainWindowTitle)"; Stop-Process $_ -Force }
