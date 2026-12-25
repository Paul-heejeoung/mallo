# 까닭을 찾는 동안만 쓰는 것
$ErrorActionPreference = 'Stop'; $x86 = ${env:ProgramFiles(x86)}; $out = 'build\hands'
$csc = Join-Path (& "$x86\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -property installationPath) 'MSBuild\Current\Bin\Roslyn\csc.exe'; $ref = "$x86\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8"
$winmd = (Get-ChildItem "$x86\Windows Kits\10\UnionMetadata\10.*\Windows.winmd" | Sort-Object FullName | Select-Object -Last 1).FullName
$r = 'mscorlib', 'System', 'System.Core', 'System.Drawing', 'System.Windows.Forms', 'PresentationFramework', 'PresentationCore', 'WindowsBase', 'System.Xaml', 'Accessibility' | ForEach-Object { "/r:$ref\$_.dll" }
& $csc /nologo /noconfig /nostdlib+ /platform:x64 /target:winexe /codepage:65001 /langversion:latest /nowarn:0649,0169,0168,0219 @r "/link:$out\UIA.dll" "/r:$winmd" "/r:$ref\Facades\System.Runtime.dll" "/r:$ref\Facades\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$ref\Facades\System.Threading.Tasks.dll" "/r:$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\System.Runtime.WindowsRuntime.dll" "/out:$out\probe.exe" tests\probe.cs
if ($LASTEXITCODE) { throw 'csc' }
