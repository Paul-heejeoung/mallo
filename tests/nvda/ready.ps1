# 시험할 자리를 차린다: 정식 NVDA를 받아 nvda 폴더에 풀고, 새 윈도우가 띄우는 첫 설정 창을 닫는다(아무것도 고르거나 동의하지 않는다).
param([string]$Version = '2026.3.3')
$ErrorActionPreference = 'Stop'
gh release download "release-$Version" -R nvaccess/nvda -p "nvda_$Version.exe" -D dl
$f = "dl\nvda_$Version.exe"; (Get-FileHash $f).Hash; $s = Get-AuthenticodeSignature $f; "$($s.Status) $($s.SignerCertificate.Subject)"
if ($s.Status -ne 'Valid') { throw 'NVDA 설치 파일의 서명이 맞지 않음' }
$p = Start-Process $f -ArgumentList '--create-portable-silent', "--portable-path=$pwd\nvda" -PassThru
if (-not $p.WaitForExit(240000)) { $p.Kill(); throw 'NVDA를 풀지 못함' }
for ($i = 0; $i -lt 60 -and -not (Test-Path nvda\nvda.exe); $i++) { Start-Sleep 1 }
# 엣지가 처음 켜질 때 앞을 가리는 환영 화면과 로그인 권유, 한국말 쪽을 번역하겠냐고 묻는 창을 띄우지 않게 한다
$e = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'; New-Item $e -Force | Out-Null; Set-ItemProperty $e HideFirstRunExperience 1; foreach ($n in 'BrowserSignin', 'StartupBoostEnabled', 'BackgroundModeEnabled', 'DefaultBrowserSettingEnabled', 'PromotionalTabsEnabled', 'ShowRecommendationsEnabled', 'TranslateEnabled') { Set-ItemProperty $e $n 0 }
if ((Get-CimInstance Win32_OperatingSystem).ProductType -eq 1) {
  # 시험하는 윈도우 11에는 앞을 가리는 창이 셋 있다: 첫 설정, 원드라이브, 90초마다 리눅스를 깔겠냐고 묻는 검은 창. 뜨지 않게 하거나 닫는다
  $k = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\wsl.exe'; New-Item $k -Force | Out-Null; Set-ItemProperty $k Debugger 'systray.exe'
  1..2 | ForEach-Object {
    Get-Process WWAHost, SystemPropertiesPerformance, wsl, OneDrive, OneDriveSetup -ErrorAction SilentlyContinue | ForEach-Object { "닫음: $($_.ProcessName) $($_.MainWindowTitle)"; Stop-Process $_ -Force -ErrorAction SilentlyContinue }
    Start-Sleep 25
  }
}
