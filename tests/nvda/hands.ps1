# 시험용 손. 한 줄에 하나씩 받은 일(JSON)을 윈도우에 진짜 키 입력으로 넣고, 결과를 한 줄(JSON)로 돌려준다.
# {"do":"key","key":"ctrl+shift+space"} {"do":"text","text":"안녕"} {"do":"front"} {"do":"windows"} {"do":"shot","file":"a.png"} {"do":"env"} {"do":"lock","ms":200000} {"do":"raise","app":"notepad"}
# {"do":"written","app":"notepad"} 그 창의 글 쓰는 칸에 지금 적혀 있는 글과 커서 자리 {text, from, to}
# {"do":"small","app":"notepad"} 창을 내려 두기. {"do":"watch","file":"fronts.jsonl"} 앞 창이 바뀌었다는 알림과 정말 바뀐 때를 적기. {"do":"echo"} 지금 앞 창을 낭독기에게 한 번 더 알리기
# {"do":"eye","file":"events.jsonl"} 브라우저 창의 글이 바뀌었다는 알림을 적기 {t, what(번호), id, win, h(창 번호), seen(그 창이 보이는지), in(지금 앞 창 안에 있는지), root(딸린 창)}. NVDA는 보이고 앞 창 안에 있을 때만 알림 칸을 읽는다. what: 11E 글이 들어옴, 11F 빠짐, 120 바뀜, 8002 나타남, 8003 사라짐, 800C 이름이 바뀜, 8019 알림 칸이 바뀜
# {"do":"kids","app":"electron"} 그 창 안의 크롬 속창들과, 그것이 보이는지. {"do":"wake"} 숨은 속창을 다시 보이게 하기. {"do":"nudge"} 창 크기를 한 점 바꿨다 되돌리기. {"do":"big"} 화면에 꽉 채우기, {"do":"back"} 원래 크기로
# {"do":"release"} 윈도우 키와 알트 키를 떼었다고 다시 알리기. 보통 권한으로 켠 낭독기는 관리자 권한 창(실행 창, 알트와 탭의 창 목록)이 뜬 뒤의 글쇠를 못 보아, 그 키가 내내 눌린 줄 안다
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
  public static void Small(IntPtr h) { ShowWindow(h, 6); }
  public static void Big(IntPtr h, bool on) { ShowWindow(h, on ? 3 : 9); }
  [StructLayout(LayoutKind.Sequential)] struct BOX { public int l, t, r, b; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out BOX b);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int n);
  /// 크롬이 화면 낭독기에게 내미는 속창과, 그것이 켜져 있는지(보이기 표시). wake면 숨은 것을 다시 보이게 한다
  public static List<object[]> Kids(IntPtr top, bool wake) {
    var l = new List<object[]>(); EnumChildWindows(top, (h, _) => { var c = new StringBuilder(100); GetClassName(h, c, 100); if (!c.ToString().StartsWith("Chrome_")) return true; bool on = (GetWindowLong(h, -16) & 0x10000000) != 0; if (wake && !on) ShowWindowAsync(h, 8); l.Add(new object[] { h.ToInt64(), c.ToString(), on, IsWindowVisible(h) }); return true; }, IntPtr.Zero); return l;
  }
  public static void Nudge(IntPtr h) { BOX b; GetWindowRect(h, out b); SetWindowPos(h, IntPtr.Zero, 0, 0, b.r - b.l, b.b - b.t + 1, 0x16); Thread.Sleep(300); SetWindowPos(h, IntPtr.Zero, 0, 0, b.r - b.l, b.b - b.t, 0x16); }
  public static void Up(ushort k) { Vk(k, true); }
  /// 시험을 차릴 때만 쓴다. 제자리 마우스 신호로 자격을 얻고 부른다. 그래도 막히면 알트 키를 누른 채로 부른다. 알트만 눌렀다 떼면 메뉴가 열리므로 아무 일도 없는 F24를 끼운다
  public static bool Raise(IntPtr h) {
    if (GetForegroundWindow() == h) return true;
    for (int way = 0; way < 2 && GetForegroundWindow() != h; way++) {
      if (way == 0) SendInput(1, new[] { new INPUT { type = 0 } }, Marshal.SizeOf(typeof(INPUT))); else { Vk(0xA4, false); Vk(0x87, false); Vk(0x87, true); Thread.Sleep(30); }
      if (IsIconic(h)) ShowWindow(h, 9); SetForegroundWindow(h); Thread.Sleep(30); if (way == 1) Vk(0xA4, true);
      for (int i = 0; i < 15 && GetForegroundWindow() != h; i++) Thread.Sleep(20);
    }
    return GetForegroundWindow() == h;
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
# 까닭을 찾는 눈: 앞 창이 바뀌었다는 윈도우의 알림(화면 낭독기가 받는 것)과, 앞 창이 정말 바뀐 때를 함께 적는다. 되지 않아도 시험은 그대로 한다
try { Add-Type -TypeDefinition @'
using System; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Watch {
  delegate void Happened(IntPtr hook, uint what, IntPtr h, int thing, int child, uint tid, uint time);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr h; public uint m; public IntPtr w, l; public uint t; public int x, y; public uint p; }
  [StructLayout(LayoutKind.Sequential)] struct GUI { public int size, flags; public IntPtr active, focus, capture, menu, move, caret; public int a, b, c, d; }
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint from, uint to, IntPtr mod, Happened f, uint pid, uint tid, uint flags);
  [DllImport("user32.dll")] static extern int GetMessageW(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint tid, ref GUI g);
  [DllImport("user32.dll")] static extern void NotifyWinEvent(uint what, IntPtr h, int thing, int child);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsChild(IntPtr top, IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint how);
  static Happened keep; static StreamWriter file; static readonly object one = new object();
  static string Name(IntPtr h) {
    var t = new StringBuilder(200); GetWindowTextW(h, t, 200); var c = new StringBuilder(100); GetClassNameW(h, c, 100); var o = new StringBuilder();
    foreach (var x in t.ToString() + " [" + c.ToString() + "]") o.Append(x < ' ' || x == '"' || x == '\\' ? ' ' : x); return o.ToString();
  }
  static void Put(string k, IntPtr h, bool front) {
    try { long t = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); var s = "{\"t\":" + t + ",\"k\":\"" + k + "\",\"win\":\"" + Name(h) + "\",\"front\":" + (front ? "true" : "false") + "}"; lock (one) file.WriteLine(s); } catch (Exception) { }
  }
  public static void Start(string path) {
    file = new StreamWriter(path, true, new UTF8Encoding(false)) { AutoFlush = true }; keep = (hook, what, h, thing, child, tid, time) => Put("알림", h, GetForegroundWindow() == h);
    new Thread(() => { SetWinEventHook(3, 3, IntPtr.Zero, keep, 0, 0, 0); MSG m; while (GetMessageW(out m, IntPtr.Zero, 0, 0) > 0) { } }) { IsBackground = true }.Start();
    new Thread(() => { var was = GetForegroundWindow(); for (;;) { var f = GetForegroundWindow(); if (f != was && f != IntPtr.Zero) { was = f; Put("바뀜", f, true); } Thread.Sleep(4); } }) { IsBackground = true }.Start();
  }
  static Happened keep2; static StreamWriter file2;
  /// 화면 낭독기가 받는 것과 같은 알림. 번호(id)가 같으면 같은 자리다
  public static void Look(string path) {
    file2 = new StreamWriter(path, true, new UTF8Encoding(false)) { AutoFlush = true };
    keep2 = (hook, what, h, thing, child, tid, time) => {
      var c = new StringBuilder(100); GetClassNameW(h, c, 100); if (thing != -4 || !c.ToString().StartsWith("Chrome_")) return;
      try { long t = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); var f = GetForegroundWindow(); var r = new StringBuilder(100); GetClassNameW(GetAncestor(h, 2), r, 100); lock (file2) file2.WriteLine("{\"t\":" + t + ",\"what\":\"" + what.ToString("X") + "\",\"id\":" + child + ",\"win\":\"" + c + "\",\"h\":" + (long)h + ",\"seen\":" + (IsWindowVisible(h) ? "true" : "false") + ",\"in\":" + (h == f || IsChild(f, h) ? "true" : "false") + ",\"root\":\"" + r + "\"}"); } catch (Exception) { }
    };
    new Thread(() => { foreach (var r in new uint[][] { new uint[] { 0x11E, 0x120 }, new uint[] { 0x8002, 0x8003 }, new uint[] { 0x800C, 0x800C }, new uint[] { 0x8019, 0x8019 } }) SetWinEventHook(r[0], r[1], IntPtr.Zero, keep2, 0, 0, 0); MSG m; while (GetMessageW(out m, IntPtr.Zero, 0, 0) > 0) { } }) { IsBackground = true }.Start();
  }
  public static void Echo() {
    var h = GetForegroundWindow(); NotifyWinEvent(3, h, 0, 0); var g = new GUI { size = Marshal.SizeOf(typeof(GUI)) };
    if (GetGUIThreadInfo(GetWindowThreadProcessId(h, IntPtr.Zero), ref g) && g.focus != IntPtr.Zero) NotifyWinEvent(0x8005, g.focus, -4, 0);
  }
}
'@ } catch { [Console]::Error.WriteLine("앞 창을 지켜보는 눈을 만들지 못함: $_") }
$vk = @{ ctrl = 0xA2; shift = 0xA0; alt = 0xA4; win = 0x5B; space = 0x20; enter = 0x0D; esc = 0x1B; tab = 0x09; back = 0x08; up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pgup = 0x21; pgdn = 0x22; insert = 0x2D; delete = 0x2E; hangul = 0x15 }
1..12 | ForEach-Object { $vk["f$_"] = 0x6F + $_ }
function code($k) { if ($vk.ContainsKey($k)) { return [uint16]$vk[$k] }; if ($k -match '^[a-z0-9]$') { return [uint16][char]$k.ToUpper() }; throw "모르는 키: $k" }
function about($i) { $p = Get-Process -Id $i[3] -ErrorAction SilentlyContinue; [ordered]@{ hwnd = $i[0]; title = $i[1]; class = $i[2]; pid = $i[3]; app = $p.ProcessName; top = $i[4] } }
function window($c) { $w = [Hands]::All() | Where-Object { $_[1] -and (about $_).app -match $c.app -and $_[1] -match $(if ($c.title) { $c.title } else { '.' }) } | Select-Object -First 1; if (-not $w) { throw "창이 없음: $($c.app)" }; [IntPtr]$w[0] }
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
      'raise' { [Hands]::Raise((window $c)) }
      'small' { [Hands]::Small((window $c)); $true }
      'big' { [Hands]::Big((window $c), $true); $true }
      'back' { [Hands]::Big((window $c), $false); $true }
      'nudge' { [Hands]::Nudge((window $c)); $true }
      { $_ -in 'kids', 'wake' } { , @([Hands]::Kids((window $c), ($c.do -eq 'wake')) | ForEach-Object { [ordered]@{ hwnd = $_[0]; class = $_[1]; on = $_[2]; seen = $_[3] } }) }
      'release' { [Hands]::Up(0x5B); [Hands]::Up(0x12); $true }
      'watch' { ([type]'Watch')::Start($c.file); $true }
      'echo' { ([type]'Watch')::Echo(); $true }
      'eye' { ([type]'Watch')::Look($c.file); $true }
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
