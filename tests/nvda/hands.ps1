# 시험용 손. 한 줄에 하나씩 받은 일(JSON)을 윈도우에 진짜 키 입력으로 넣고, 결과를 한 줄(JSON)로 돌려준다.
# {"do":"key","key":"ctrl+shift+space"} {"do":"text","text":"안녕"} {"do":"front"} {"do":"windows"} {"do":"shot","file":"a.png"} {"do":"env"} {"do":"lock","ms":200000} {"do":"raise","app":"notepad"}
# {"do":"written","app":"notepad"} 그 창의 글 쓰는 칸에 지금 적혀 있는 글과 커서 자리 {text, from, to}
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false); [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Hands {
  [StructLayout(LayoutKind.Sequential)] struct MOUSE { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEY { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct U { [FieldOffset(0)] public MOUSE m; [FieldOffset(0)] public KEY k; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public U u; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] p, int size);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint a, uint b, ref uint c, uint f);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint a, uint b, IntPtr c, uint f);
  static readonly HashSet<ushort> Ext = new HashSet<ushort> { 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5C, 0x5D, 0xA3, 0xA5 };
  static void One(ushort vk, ushort scan, uint flags) {
    var i = new INPUT { type = 1 }; i.u.k = new KEY { vk = vk, scan = scan, flags = flags };
    if (SendInput(1, new[] { i }, Marshal.SizeOf(typeof(INPUT))) != 1) throw new Exception("SendInput " + Marshal.GetLastWin32Error());
  }
  static void Vk(ushort vk, bool up) { One(vk, (ushort)MapVirtualKey(vk, 0), (uint)((Ext.Contains(vk) ? 1 : 0) | (up ? 2 : 0))); }
  public static void Press(ushort[] keys) {
    foreach (var k in keys) { Vk(k, false); Thread.Sleep(25); }
    Thread.Sleep(30);
    for (int i = keys.Length - 1; i >= 0; i--) { Vk(keys[i], true); Thread.Sleep(15); }
  }
  public static void Type(string s, int gap) { foreach (var c in s) { One(0, c, 4); One(0, c, 6); Thread.Sleep(gap); } }
  public static object[] Info(IntPtr h) {
    var t = new StringBuilder(400); GetWindowText(h, t, 400); var c = new StringBuilder(200); GetClassName(h, c, 200); uint pid; GetWindowThreadProcessId(h, out pid);
    return new object[] { h.ToInt64(), t.ToString(), c.ToString(), (int)pid, (GetWindowLong(h, -20) & 8) != 0 };
  }
  public static List<object[]> All() { var l = new List<object[]>(); EnumWindows((h, _) => { if (IsWindowVisible(h)) l.Add(Info(h)); return true; }, IntPtr.Zero); return l; }
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n);
  /// 시험을 차릴 때만 쓴다. 알트 키를 누른 채로 부르면 윈도우가 막지 않는다. 알트만 눌렀다 떼면 메뉴가 열리므로 아무 일도 없는 F24를 끼운다
  public static bool Raise(IntPtr h) {
    if (GetForegroundWindow() == h) return true; if (IsIconic(h)) ShowWindow(h, 9);
    Vk(0xA4, false); Vk(0x87, false); Vk(0x87, true); Thread.Sleep(30); var ok = SetForegroundWindow(h); Thread.Sleep(30); Vk(0xA4, true); return ok;
  }
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, Each f, IntPtr l);
  [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW", CharSet = CharSet.Unicode)] static extern IntPtr Read(IntPtr h, uint m, IntPtr w, StringBuilder s, uint f, uint ms, out IntPtr r);
  [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW")] static extern IntPtr Ask(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr r);
  /// 글 쓰는 칸(옛 메모장은 Edit, 새 메모장은 RichEdit)의 글과 커서 자리. 접근성 통로는 새 파워셸에서 옛 칸을 보지 못해, 창에 바로 묻는다
  public static object[] Written(IntPtr top) {
    var box = IntPtr.Zero; EnumChildWindows(top, (h, _) => { var c = new StringBuilder(100); GetClassName(h, c, 100); var n = c.ToString(); if ((n == "Edit" || n.StartsWith("RichEdit")) && IsWindowVisible(h)) { box = h; return false; } return true; }, IntPtr.Zero);
    if (box == IntPtr.Zero) throw new Exception("글 쓰는 칸이 없음");
    IntPtr r; Ask(box, 14, IntPtr.Zero, IntPtr.Zero, 2, 2000, out r); var s = new StringBuilder(r.ToInt32() + 2); Read(box, 13, new IntPtr(s.Capacity), s, 2, 2000, out r);
    Ask(box, 0xB0, IntPtr.Zero, IntPtr.Zero, 2, 2000, out r); long at = r.ToInt64(); return new object[] { s.ToString(), (int)(at & 0xFFFF), (int)(at >> 16 & 0xFFFF) };
  }
  public static uint Get(uint what) { uint v = 0; SystemParametersInfo(what, 0, ref v, 0); return v; }
  public static bool Lock(uint ms) { return SystemParametersInfo(0x2001, 0, new IntPtr(ms), 2); }
}
'@
$vk = @{ ctrl = 0xA2; shift = 0xA0; alt = 0xA4; win = 0x5B; space = 0x20; enter = 0x0D; esc = 0x1B; tab = 0x09; back = 0x08; up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pgup = 0x21; pgdn = 0x22; insert = 0x2D; delete = 0x2E; hangul = 0x15 }
1..12 | ForEach-Object { $vk["f$_"] = 0x6F + $_ }
function code($k) { if ($vk.ContainsKey($k)) { return [uint16]$vk[$k] }; if ($k -match '^[a-z0-9]$') { return [uint16][char]$k.ToUpper() }; throw "모르는 키: $k" }
function about($i) { $p = Get-Process -Id $i[3] -ErrorAction SilentlyContinue; [ordered]@{ hwnd = $i[0]; title = $i[1]; class = $i[2]; pid = $i[3]; app = $p.ProcessName; top = $i[4] } }
[Console]::Out.WriteLine('{"ready":true}')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  try {
    $c = $line | ConvertFrom-Json
    $r = switch ($c.do) {
      'key' { [Hands]::Press([uint16[]]@($c.key.ToLower().Split('+') | ForEach-Object { code $_ })); $true }
      'text' { [Hands]::Type($c.text, $(if ($c.gap) { $c.gap } else { 60 })); $true }
      'front' { about ([Hands]::Info([Hands]::GetForegroundWindow())) }
      'windows' { , @([Hands]::All() | ForEach-Object { about $_ } | Where-Object { $_.title }) }
      'raise' { $w = [Hands]::All() | Where-Object { $_[1] -and (about $_).app -match $c.app -and $_[1] -match $(if ($c.title) { $c.title } else { '.' }) } | Select-Object -First 1; if (-not $w) { throw "창이 없음: $($c.app)" }; [Hands]::Raise([IntPtr]$w[0]) }
      'written' {
        $w = [Hands]::All() | Where-Object { $_[1] -and (about $_).app -match $c.app } | Select-Object -First 1; if (-not $w) { throw "창이 없음: $($c.app)" }
        $t = [Hands]::Written([IntPtr]$w[0]); [ordered]@{ text = $t[0]; from = $t[1]; to = $t[2] }
      }
      'shot' { $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $m = [System.Drawing.Bitmap]::new($b.Width, $b.Height); $g = [System.Drawing.Graphics]::FromImage($m); $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $m.Size); $m.Save($c.file); $g.Dispose(); $m.Dispose(); $true }
      'lock' { [Hands]::Lock([uint32]$c.ms) }
      'env' {
        [ordered]@{
          os = (Get-CimInstance Win32_OperatingSystem).Caption + ' ' + [Environment]::OSVersion.Version; arch = $env:PROCESSOR_ARCHITECTURE; lang = (Get-Culture).Name; ui = (Get-UICulture).Name; user = [bool][Environment]::UserInteractive; session = (Get-Process -Id $PID).SessionId
          screen = "$([System.Windows.Forms.SystemInformation]::VirtualScreen.Size)"; lockMs = [Hands]::Get(0x2000); reader = [Hands]::Get(0x46)
          sound = @(Get-CimInstance Win32_SoundDevice | ForEach-Object Name); toast = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\PushNotifications' -ErrorAction SilentlyContinue).ToastEnabled
          uac = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System').EnableLUA
        }
      }
      default { throw "모르는 일: $($c.do)" }
    }
    [Console]::Out.WriteLine((@{ id = $c.id; ok = $r } | ConvertTo-Json -Compress -Depth 5))
  } catch { [Console]::Out.WriteLine((@{ id = $c.id; error = "$_" } | ConvertTo-Json -Compress)) }
}
