# 시험할 윈도우가 어떤 곳인지 적는다 (잠깐 쓰는 것)
$ErrorActionPreference = 'Continue'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; $ProgressPreference = 'SilentlyContinue'
New-Item -ItemType Directory -Force probe-out | Out-Null
function T($n) { "`n===== $n =====" }
T 'os'; Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, OSArchitecture | Format-List
Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System' | Select-Object EnableLUA, EnableUIPI, ConsentPromptBehaviorAdmin | Format-List
whoami /groups | Select-String 'Label|Mandatory|S-1-16'
"session $((Get-Process -Id $PID).SessionId) culture $((Get-Culture).Name) ui $((Get-UICulture).Name)"; query session 2>&1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing; [Windows.Forms.Screen]::AllScreens | Format-List
Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object ProcessName, Id, MainWindowTitle | Format-Table -AutoSize
Get-Process explorer, dwm, ApplicationFrameHost, ctfmon -ErrorAction SilentlyContinue | Select-Object ProcessName, Id, SessionId | Format-Table
T 'tools'
"net release $((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full').Release)"
Get-ChildItem 'C:\Program Files (x86)\Microsoft SDKs\Windows' -Recurse -Filter TlbImp.exe -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Program Files*\Microsoft Visual Studio' -Recurse -Filter csc.exe -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Windows\Microsoft.NET' -Recurse -Filter csc.exe -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Program Files (x86)\Reference Assemblies\Microsoft\Framework\.NETFramework' -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\UnionMetadata' -Recurse -Filter *.winmd -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\Include' -Recurse -Filter UIAutomationClient.h -ErrorAction SilentlyContinue | ForEach-Object FullName
Get-ChildItem 'C:\Windows\Fonts\malgun*', 'C:\Windows\Fonts\gulim*' -ErrorAction SilentlyContinue | ForEach-Object Name
T 'apps'
foreach ($p in 'C:\Windows\System32\notepad.exe', 'C:\Windows\notepad.exe', 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 'C:\Program Files\Google\Chrome\Application\chrome.exe', 'C:\Program Files\Windows NT\Accessories\wordpad.exe') { if (Test-Path $p) { "$p $((Get-Item $p).VersionInfo.FileVersion)" } else { "$p none" } }
Get-AppxPackage | Where-Object { $_.Name -match 'Notepad|Calculator|Paint|Terminal|immersivecontrolpanel|WebExperience' } | Select-Object Name, Version | Format-Table -AutoSize
node --version
T 'ocr'
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object LanguageTag
Get-WindowsCapability -Online -Name 'Language.*ko-KR*' | Select-Object Name, State | Format-Table -AutoSize
$t = [Diagnostics.Stopwatch]::StartNew()
try { Add-WindowsCapability -Online -Name 'Language.OCR~~~ko-KR~0.0.1.0' -ErrorAction Stop | Format-List } catch { "OCR 넣기 실패: $_" }
"add ocr $($t.Elapsed.TotalSeconds)s"
powershell -NoProfile -Command '$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]; [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object LanguageTag'
T 'open'
Start-Process notepad; Start-Sleep 3; Start-Process explorer.exe C:\Windows; Start-Sleep 4; Start-Process 'ms-settings:display'; Start-Sleep 6
Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object ProcessName, Id, MainWindowTitle, Path | Format-Table -AutoSize
$b = [Windows.Forms.SystemInformation]::VirtualScreen; $i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $i.Save("$PWD\probe-out\screen.png")
Set-Content probe-out\runas.cmd 'whoami /groups > "%~dp0runas.txt"'
runas /trustlevel:0x20000 "cmd /c $PWD\probe-out\runas.cmd"; Start-Sleep 3; Get-Content probe-out\runas.txt | Select-String 'S-1-16'
exit 0
