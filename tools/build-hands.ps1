# 컴퓨터 손(윈도우용 mallo-hands.exe)을 만든다. 비주얼 스튜디오와 윈도우 SDK가 있는 윈도우(깃허브의 윈도우)에서 돈다
#   powershell tools/build-hands.ps1          → build/hands/mallo-hands.exe
#   powershell tools/build-hands.ps1 -Test    → 시험용 창(hands-app.exe)도 함께
param([switch]$Test)
$ErrorActionPreference = 'Stop'; Set-Location (Split-Path $PSScriptRoot); $x86 = ${env:ProgramFiles(x86)}; $out = 'build\hands'
New-Item -ItemType Directory -Force $out | Out-Null
function Newest($path) { $f = Get-ChildItem $path -ErrorAction SilentlyContinue | Sort-Object { [version]($_.FullName -replace '^.*?(\d+(\.\d+){1,3}).*$', '$1') } | Select-Object -Last 1; if (-not $f) { throw "없음: $path" }; $f.FullName }
function Run($exe) { & $exe @args; if ($LASTEXITCODE) { throw "$(Split-Path $exe -Leaf) 실패 ($LASTEXITCODE)" } }
$csc = Join-Path (& "$x86\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath) 'MSBuild\Current\Bin\Roslyn\csc.exe'
$ref = "$x86\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8"
$winmd = Newest "$x86\Windows Kits\10\UnionMetadata\10.*\Windows.winmd"
$tlb = Newest "$x86\Microsoft SDKs\Windows\v10.0A\bin\NETFX * Tools\x64\TlbImp.exe"
$flags = '/nologo', '/noconfig', '/nostdlib+', '/optimize+', '/platform:x64', '/target:winexe', '/codepage:65001', '/langversion:latest', '/warn:4', '/nowarn:0649,0169'
$base = 'mscorlib', 'System', 'System.Core', 'System.Drawing', 'System.Web.Extensions' | ForEach-Object { "/r:$ref\$_.dll" }
# 접근성 창구의 모양을 윈도우에서 뽑아 exe 속에 녹여 넣는다(/link). 그래서 파일 하나로 돈다
Run $tlb "$env:WINDIR\System32\UIAutomationCore.dll" /namespace:UIA "/out:$out\UIA.dll" /nologo /silent
Run $csc @flags @base "/link:$out\UIA.dll" "/r:$winmd" "/r:$ref\Facades\System.Runtime.dll" "/r:$ref\Facades\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$ref\Facades\System.Threading.Tasks.dll" "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\System.Runtime.WindowsRuntime.dll" "/out:$out\mallo-hands.exe" desktop\hands\win\Hands.cs
if ($Test) { Run $csc @flags @base "/r:$ref\System.Windows.Forms.dll" "/r:$ref\PresentationFramework.dll" "/r:$ref\PresentationCore.dll" "/r:$ref\WindowsBase.dll" "/r:$ref\System.Xaml.dll" "/link:$out\UIA.dll" "/out:$out\hands-app.exe" tests\hands-win-app.cs }
# 켜져 있는 엔브이디에이에게 말을 시키는 정식 창구(NV Access, LGPL 2.1). 고치지 않은 그대로 exe 옆에 둔다
$url = 'https://download.nvaccess.org/releases/2026.3.3/nvda_2026.3.3_controllerClient.zip'; $sha = 'B15FC9EB7B17A27A52F4B5999D6E116ED7A7299AFF5370EE275B2CC99191FD4F'
$zip = "$out\nvda.zip"; $ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest $url -OutFile $zip -UseBasicParsing
if ((Get-FileHash $zip).Hash -ne $sha) { throw "엔브이디에이 창구의 확인 번호가 다름: $((Get-FileHash $zip).Hash)" }
Expand-Archive $zip "$out\nvda" -Force; Copy-Item "$out\nvda\x64\nvdaControllerClient.dll" $out -Force; Copy-Item "$out\nvda\license.txt" "$out\nvdaControllerClient-license.txt" -Force; Remove-Item $zip, "$out\nvda" -Recurse -Force
Get-ChildItem "$out\*.exe", "$out\*.dll" | ForEach-Object { "$($_.Name) $([math]::Round($_.Length / 1kb))KB" }
