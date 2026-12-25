// 말로의 손(윈도우). 지금 쓰시는 다른 프로그램의 화면을 읽고, 누르고, 쓴다. 두뇌가 부를 때만 화면을 본다.
// 한 줄에 부탁 하나(JSON)를 받고 한 줄로 답한다. 파일과 인터넷은 쓰지 않고, 읽은 글과 그림은 메모리에만 둔다.
// 만들기 tools/build-hands.ps1, 시험 tests/hands-win.e2e.mjs
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using UIA;
using Windows.ApplicationModel;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly: System.Reflection.AssemblyTitle("말로의 손")]
[assembly: System.Reflection.AssemblyProduct("말로")]

static class Hands {
    const string GONE = "화면이 바뀌었습니다. 화면을 다시 읽으세요.", CANT = "지금은 누를 수 없는 버튼입니다.", MUTE = "프로그램이 대답하지 않습니다.", SOON = "화면이 아직 다 뜨지 않았습니다. 조금 뒤에 다시 해 보세요.", DARK = "컴퓨터 화면이 잠겨 있습니다.", HIGH = "관리자 권한으로 열린 창이라 제가 보거나 누를 수 없습니다.";
    /** 그대로 들려드려도 되는 말. 나머지 오류는 까닭을 바깥에 내지 않는다 */
    sealed class Say : Exception { public Say(string s) : base(s) { } }
    sealed class D : Dictionary<string, object> { }
    /** 부탁 하나. on은 누르려는 창, acted는 이미 눌렀다는 표시다. 누른 뒤에 멈추면 "못 했다"고 하지 않는다. 그러면 한 번 더 눌러 두 번 보내질 수 있다 */
    sealed class Job {
        public volatile bool acted; public View on; public object v; public string why, key; public readonly Stopwatch clock = Stopwatch.StartNew(); public readonly ManualResetEventSlim done = new ManualResetEventSlim();
        public object Busy => on.Busy();
    }
    [ThreadStatic] static Job job; // 이 일꾼이 맡은 부탁
    static Job turn; static readonly object gate = new object(); // 지금 차례인 부탁. 답을 보내면 차례가 끝나, 뒤늦게 남은 일은 누르지도 번호를 바꾸지도 못한다
    static volatile bool closed; // 말로가 끝났다. 하던 읽기만 마치고 더는 아무것도 누르지 않는다

    // ── 주고받기 ──
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static readonly Stream Out = Console.OpenStandardOutput();
    static readonly TextWriter Err = new StreamWriter(Console.OpenStandardError(), new UTF8Encoding(false)) { AutoFlush = true };
    static void Log(object o) { try { Err.WriteLine(o); } catch (IOException) { } }
    static void Die() => TerminateProcess(GetCurrentProcess(), 0); // 멈춘 프로그램에 물린 일꾼이 있어도 바로 끝난다

    static void Main(string[] args) {
        SetProcessDpiAwarenessContext(new IntPtr(-4)); // 화면 배율과 상관없이 진짜 자리로 읽고 누른다
        for (int i = 0; i + 1 < args.Length; i++) if (args[i] == "--skip") skip = new HashSet<uint>(args[i + 1].Split(',').Where(x => uint.TryParse(x, out _)).Select(uint.Parse));
        var todo = new BlockingCollection<string>();
        new Thread(() => {
            try { using (var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) for (string l; (l = r.ReadLine()) != null;) if (l.Trim() != "") todo.Add(l); } catch (IOException) { /* 저쪽이 먼저 끊었다 */ }
            closed = true; todo.CompleteAdding(); Thread.Sleep(3000); Die();
        }) { IsBackground = true }.Start();
        // 화면의 글자를 읽는 기능은 처음 켤 때 몇 초가 걸리기도 한다. 첫 부탁이 그 때문에 늦지 않게, 켜지자마자 작은 그림을 하나 읽혀 둔다
        new Thread(() => { try { using (var b = new Bitmap(360, 90, PixelFormat.Format32bppRgb)) { using (var g = Graphics.FromImage(b)) using (var f = new Font("Malgun Gothic", 22)) { g.Clear(Color.White); g.DrawString("말로 Mallo 123", f, Brushes.Black, 12, 16); } Lines(b, 2); } } catch (Exception e) { Log($"warm {e.GetType().Name}"); } }) { IsBackground = true }.Start();
        foreach (var l in todo.GetConsumingEnumerable()) Answer(l);
        Die();
    }
    /** 부탁마다 일꾼을 새로 두고 7.5초까지만 기다린다. 넘으면 그 일꾼은 버리고 다음 부탁을 받는다 */
    static void Answer(string line) {
        object id = null; var j = new Job();
        try {
            var q = Json.Deserialize<Dictionary<string, object>>(line); q.TryGetValue("id", out id);
            if (S(q, "do") == "quiet") { int ms = N(q, "ms"); var to = id; new Thread(() => Reply(to, new Job { v = new D { ["by"] = Quiet(ms) ? "nvda" : null } })) { IsBackground = true }.Start(); return; } // 오래 걸리는 것이 할 일이라 차례에 세우지 않는다. 기다리는 동안에도 다른 부탁을 받는다
            lock (gate) turn = j;
            new Thread(() => { job = j; try { j.v = Do(q); } catch (Exception e) { if (j.acted && (!(e is Say) || e.Message == MUTE)) { Log($"busy 0x{e.HResult:X8}"); j.v = j.Busy; } else j.why = Why(e, S(q, "do")); } j.done.Set(); }) { IsBackground = true }.Start();
            j.done.Wait(7500); lock (gate) { turn = null; if (!j.done.IsSet) j = j.acted ? new Job { v = j.Busy } : new Job { why = MUTE }; }
        } catch (Exception e) { Log(e.GetType().Name); j = new Job { why = "부탁을 알아듣지 못했습니다." }; }
        Reply(id, j);
    }
    static void Reply(object id, Job j) {
        var o = new D { ["id"] = id, ["ok"] = j.why == null }; if (j.key != null) o["key"] = j.key; if (j.why == null) o["v"] = j.v; else o["why"] = j.why;
        var b = Encoding.UTF8.GetBytes(Json.Serialize(o) + "\n"); try { lock (Out) { Out.Write(b, 0, b.Length); Out.Flush(); } } catch (IOException) { Die(); }
    }
    static string Why(Exception e, string what) {
        if (e is Say) return e.Message;
        Log($"{what}: {e.GetType().Name} 0x{e.HResult:X8} {e.StackTrace}"); if (e.HResult == SLOW) return MUTE;
        switch (what) { case "tap": case "point": case "key": return "누르지 못했습니다."; case "aim": return "그 자리로 옮기지 못했습니다."; case "type": return "쓰지 못했습니다."; case "scroll": return "화면을 넘기지 못했습니다."; case "picture": case "photo": return "화면을 찍지 못했습니다."; default: return "화면을 읽지 못했습니다."; }
    }
    static object G(Dictionary<string, object> q, string k) => q.TryGetValue(k, out var v) ? v : null;
    static string S(Dictionary<string, object> q, string k) => G(q, k) as string ?? "";
    static int N(Dictionary<string, object> q, string k) => G(q, k) == null ? 0 : Convert.ToInt32(G(q, k), CultureInfo.InvariantCulture);
    static double F(Dictionary<string, object> q, string k) => Convert.ToDouble(G(q, k), CultureInfo.InvariantCulture);
    static IntPtr H(Dictionary<string, object> q, string k) => new IntPtr(Convert.ToInt64(G(q, k) ?? 0L, CultureInfo.InvariantCulture));
    static bool Y(Dictionary<string, object> q, string k) => G(q, k) is bool b && b;
    /** 누르거나 쓰기 바로 앞에서 부른다. 이미 답을 보낸 부탁이면 하지 않는다 */
    static void Check(bool act = true) { bool first; lock (gate) { if (closed || job != turn) { Log("late"); throw new Say(MUTE); } first = act && !job.acted; if (act) job.acted = true; } if (first) Claim(); }
    /** 제자리 마우스 신호 하나. 마지막에 입력을 넣은 프로그램만 앞 창을 바꿀 수 있다. 누르다가 프로그램이 멈추면 윈도우가 그 앞에 가짜 창을 세우고 우리 신호를 막으므로, 자격은 누르기 앞서 얻어 둔다 */
    static void Claim() => SendInput(1, new[] { new INPUT { type = 0 } }, Marshal.SizeOf(typeof(INPUT)));

    static object Do(Dictionary<string, object> q) {
        string what = S(q, "do");
        if (what == "ready") { Eyes(); return new D { ["on"] = true, ["see"] = true, ["ocr"] = korean }; }
        if (what == "ask") return null;
        if (what == "apps") return new object[0]; // 깔린 프로그램을 찾는 일은 맥에서만 손이 맡는다. 윈도우에서는 앱이 스스로 찾는다
        if (what == "skip") { skip = new HashSet<uint>(((System.Collections.IEnumerable)G(q, "pids") ?? new object[0]).Cast<object>().Select(x => Convert.ToUInt32(x))); return true; }
        Awake();
        switch (what) {
            case "say": return new D { ["by"] = Speak(S(q, "text")) };
            case "front": return About(Target()).Json(false);
            case "windows": return Open();
            case "go": return Go(H(q, "wid"), Y(q, "quiet"));
            case "look": return Read().Json();
            case "tap": return Tap(N(q, "item"));
            case "aim": return Rest(N(q, "item"));
            case "type": return Type(N(q, "item"), S(q, "text"), Y(q, "enter"));
            case "key": return Key(S(q, "keys"));
            case "scroll": return Scroll(S(q, "dir"), N(q, "on"));
            case "see": return See().Json();
            case "picture": return Picture();
            case "photo": return Photo(Y(q, "whole"));
            case "point": return Point(F(q, "x"), F(q, "y"));
            case "raise": return Front(H(q, "hwnd"));
            default: throw new Say("모르는 부탁입니다.");
        }
    }
    /** 잠긴 화면에서는 읽지도 누르지도 않는다 */
    static void Awake() { // 낭독기도 잠긴 화면에서 말하게 하지 않는다. 옆 사람이 들을 수 있다
        if (WTSQuerySessionInformationW(IntPtr.Zero, -1, 25, out var p, out _)) { int flags = Marshal.ReadInt32(p, 16); WTSFreeMemory(p); if (flags == 0) throw new Say(DARK); }
        var d = OpenInputDesktop(0, false, 1); if (d == IntPtr.Zero) throw new Say("윈도우 보안 화면이 떠 있어 제가 볼 수 없습니다. 직접 눌러 주셔야 합니다."); // 관리자 허락을 묻는 화면 같은 것
        CloseDesktop(d);
    }

    // ── 어느 창을 보나 ──
    static volatile HashSet<uint> skip = new HashSet<uint>();
    static readonly HashSet<string> SHELL = new HashSet<string> { "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "NotifyIconOverflowWindow", "TopLevelWindowForOverflowXamlIsland", "XamlExplorerHostIslandWindow", "ForegroundStaging", "Shell_InputSwitchTopLevelWindow", "MSCTFIME UI", "IME", "Ghost" };
    static List<IntPtr> Tops() { var l = new List<IntPtr>(); EnumWindows((h, _) => { l.Add(h); return true; }, IntPtr.Zero); return l; } // 앞에서부터
    static uint Pid(IntPtr h) { GetWindowThreadProcessId(h, out uint p); return p; }
    static uint Tid(IntPtr h) => GetWindowThreadProcessId(h, out _);
    static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassNameW(h, s, 256); return s.ToString(); }
    /** 윈도우의 옛 단추, 칸, 목록인지. 프로그램마다 새 이름을 붙이므로(WindowsForms10.EDIT…, TMemo) 본디 이름도 함께 본다 */
    static bool Is(IntPtr h, string what) { if (h == IntPtr.Zero) return false; var s = new StringBuilder(256); RealGetWindowClassW(h, s, 256); return $"{Class(h)} {s}".IndexOf(what, StringComparison.OrdinalIgnoreCase) >= 0; }
    static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowTextW(h, s, 512); return Clean(s.ToString()); } // 멈춘 창이어도 기다리지 않는다
    static bool Mine(IntPtr h) => skip.Contains(Pid(h));
    static bool Shown(IntPtr h) => IsWindowVisible(h) && !IsIconic(h) && !Cloaked(h);
    static bool Cloaked(IntPtr h) => DwmGetWindowAttribute(h, 14, out int c, 4) == 0 && c != 0; // 다른 바탕 화면에 있거나 쉬고 있는 창
    static Rectangle Box(IntPtr h) { if (DwmGetWindowAttribute(h, 9, out RECT r, 16) != 0 || r.R <= r.L) GetWindowRect(h, out r); return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); } // 눈에 보이는 테두리까지만
    static float Scale(IntPtr h) { uint d = GetDpiForWindow(h); return d == 0 ? 1 : d / 96f; }
    static bool Under(IntPtr h, IntPtr top) { for (int i = 0; i < 16 && h != IntPtr.Zero; i++) { h = GetWindow(h, 4); if (h == top) return true; } return false; } // 그 창이 띄운 창인지
    static bool Back(IntPtr h) { string c = Class(h); return c == "Progman" || c == "WorkerW"; } // 바탕 화면. 그림만 있는 것과 아이콘이 있는 것이 따로일 때가 있다
    static bool Desk(IntPtr h) => Back(h) && IsWindowVisible(h) && FindWindowExW(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero;
    /** 보통 창: 이름이 있거나 어느 만큼 크고, 도구 창이 아니다 */
    static bool Plain(IntPtr h, bool folded = false) {
        if (Back(h)) return false; if (!IsWindowVisible(h) || IsIconic(h) && !folded || Cloaked(h) || Mine(h) || SHELL.Contains(Class(h))) return false;
        long ex = GetWindowLongPtrW(h, -20).ToInt64(); if ((ex & 0x80) != 0 && (ex & 0x40000) == 0 || (ex & 0x08000000) != 0) return false;
        var r = Box(h); return IsIconic(h) ? Title(h) != "" : r.Width > 40 && r.Height > 24 && (Title(h) != "" || r.Width > 200 && r.Height > 100);
    }
    /** 이름 없이 본 창에 딸려 떠 있는 조각(인터넷 창의 찾는 칸)이면 그 본 창. 따로 된 창이 아니라 본 창의 일부로 읽는다. 본 창이 막혀 있으면 대화 상자이니 그대로 둔다.
        옛 프로그램(델파이)은 진짜 창 뒤에 이름이 같고 크기가 없는 주인 창을 둔다. 조각을 품을 만큼 큰 창만 본 창으로 친다 */
    static IntPtr Whole(IntPtr h) {
        for (int i = 0; i < 8; i++) {
            var o = GetWindow(h, 4); if (o == IntPtr.Zero || !Shown(o) || !IsWindowEnabled(o) || Mine(o) || Back(o) || SHELL.Contains(Class(o)) || Title(h) != "" && Title(h) != Title(o)) break;
            Rectangle a = Box(o), b = Box(h); if ((long)b.Width * b.Height >= (long)a.Width * a.Height || !a.Contains(b.X + b.Width / 2, b.Y + b.Height / 2)) break; h = o;
        }
        return h;
    }
    static IntPtr Target() {
        var all = Tops(); var f = GetForegroundWindow(); if (Class(f) == "Ghost") f = HungWindowFromGhostWindow(f); // 멈춘 창 앞에는 윈도우가 희뿌연 가짜 창을 세운다
        var h = Back(f) ? all.FirstOrDefault(Desk) : IntPtr.Zero; if (h != IntPtr.Zero) return h; if (f != IntPtr.Zero && Shown(f) && !Mine(f) && !Back(f) && !SHELL.Contains(Class(f))) h = Whole(f);
        else h = Whole(all.Skip(f != IntPtr.Zero && Mine(f) ? all.IndexOf(f) + 1 : 0).FirstOrDefault(x => Plain(x) || Desk(x))); // 말로가 앞이면 바로 뒤의 창. 창이 하나도 없으면 바탕 화면
        if (h != IntPtr.Zero && !IsWindowEnabled(h)) { uint t = Tid(h); var p = all.FirstOrDefault(x => x != h && Shown(x) && !Mine(x) && IsWindowEnabled(x) && Tid(x) == t && (Under(x, h) || Plain(x))); if (p != IntPtr.Zero) h = p; } // 대화 상자가 막고 있으면 그 상자
        return h;
    }
    /** 그 창이 띄운 것: 열린 메뉴, 펼친 목록, 떠 있는 작은 창 */
    static List<IntPtr> Popups(IntPtr main) {
        var l = new List<IntPtr>(); uint t = Tid(main); bool above = true;
        foreach (var h in Tops()) {
            if (h == main) { above = false; continue; }
            if (!Shown(h) || Mine(h)) continue;
            if (!Under(h, main) && !(above && Tid(h) == t && !Plain(h))) continue;
            string c = Class(h); if (SHELL.Contains(c) || c.IndexOf("tooltip", StringComparison.OrdinalIgnoreCase) >= 0 || c == "SysShadow" || (GetWindowLongPtrW(h, -20).ToInt64() & 0x20) != 0) continue; // 풍선말, 그림자, 눌러도 지나가는 덮개
            var r = Box(h); if (r.Width > 16 && r.Height > 12) l.Add(h);
        }
        return l;
    }
    /** 인터넷 창에서 화면을 그리는 속의 창. 크롬은 찾는 칸에 커서가 있는 동안 본 창의 나머지를 모두 숨기므로, 그때는 여기에 바로 묻는다 */
    static IntPtr Page(IntPtr h) {
        var page = IntPtr.Zero; long most = 0; EnumChildWindows(h, (x, _) => { if (Class(x) == "Chrome_RenderWidgetHostHWND" && IsWindowVisible(x)) { var b = Box(x); long s = (long)b.Width * b.Height; if (s > most) { most = s; page = x; } } return true; }, IntPtr.Zero); return page;
    }
    /** 그 조각이 속을 내놓았는지 */
    static bool Any(IntPtr h) { try { return h != IntPtr.Zero && uia.ElementFromHandle(h).FindFirst(TreeScope.TreeScope_Children, uia.CreateTrueCondition()) != null; } catch (Exception) { return false; } }
    /** 대답하는 창인지. 잠깐 바쁜 것은 기다려 준다 */
    static bool Alive(IntPtr h, uint ms = 2500) => !IsHungAppWindow(h) && SendMessageTimeoutW(h, 0, IntPtr.Zero, IntPtr.Zero, 2, ms, out _) != IntPtr.Zero;

    /** 권한의 높이. 열어 볼 수도 없으면 우리보다 높은 것이다 */
    static int Level(uint pid) {
        var p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return int.MaxValue; IntPtr t = IntPtr.Zero, b = Marshal.AllocHGlobal(256);
        try { if (!OpenProcessToken(p, 8, out t) || !GetTokenInformation(t, 25, b, 256, out _)) return int.MaxValue; var sid = Marshal.ReadIntPtr(b); return Marshal.ReadInt32(GetSidSubAuthority(sid, (uint)Marshal.ReadByte(GetSidSubAuthorityCount(sid)) - 1)); }
        finally { Marshal.FreeHGlobal(b); if (t != IntPtr.Zero) CloseHandle(t); CloseHandle(p); }
    }
    static readonly int level = Level((uint)Process.GetCurrentProcess().Id);
    static bool Above(IntPtr h) => Level(Pid(h)) > level;

    static readonly ConcurrentDictionary<string, string> names = new ConcurrentDictionary<string, string>();
    /** 프로그램 파일 이름과, 사람이 부르는 이름. 스토어 앱은 파일 설명이 영어일 때가 많아 시작 메뉴에 나오는 이름을 쓴다 */
    static void App(IntPtr h, out string app, out string title) {
        uint pid = Pid(h), own = pid; if (Class(h) == "ApplicationFrameWindow") EnumChildWindows(h, (c, _) => { uint p = Pid(c); if (p == own) return true; pid = p; return false; }, IntPtr.Zero); // 겉은 윈도우 것이고 속이 진짜 앱이다
        string path = "", id = ""; var ps = OpenProcess(0x1000, false, pid);
        if (ps != IntPtr.Zero) { var s = new StringBuilder(1024); int n = 1024; if (QueryFullProcessImageNameW(ps, 0, s, ref n)) path = s.ToString(); s.Length = 0; n = 1024; if (GetApplicationUserModelId(ps, ref n, s) == 0) id = s.ToString(); CloseHandle(ps); }
        app = Path.GetFileName(path).ToLowerInvariant();
        title = names.GetOrAdd($"{path}|{id}", _ => {
            if (id != "") try { var s = Clean(AppInfo.GetFromAppUserModelId(id).DisplayInfo.DisplayName); if (s != "") return s; } catch (Exception e) { Log(e.GetType().Name); }
            try { var s = Clean(FileVersionInfo.GetVersionInfo(path).FileDescription); if (s != "") return s; } catch (Exception e) { Log(e.GetType().Name); }
            return "";
        });
        if (title == "" || pid == own && Class(h) == "ApplicationFrameWindow") title = Title(h) != "" ? Title(h) : app;
    }

    // ── 화면의 모양 ──
    sealed class Node { public IUIAutomationElement e; public int type; public string role, name, fw; public Rectangle r; public IntPtr hwnd; public bool tap, pass, multi, range, scroll, web, pop, spot; }
    sealed class View {
        public IntPtr h; public Rectangle box; public string title = "바탕 화면", app = "", window = ""; public bool more, locked, seen, busy; public int chars;
        public readonly List<Node> nodes = new List<Node>(); public readonly List<D> items = new List<D>(); // 둘은 늘 같은 차례
        public void Number() { for (int i = 0; i < items.Count; i++) items[i]["id"] = i + 1; }
        public D Json(bool all = true) {
            var o = new D { ["title"] = title, ["app"] = app, ["window"] = window };
            if (h == IntPtr.Zero) { o["items"] = items; o["none"] = true; return o; } if (busy) return Busy();
            o["wid"] = h.ToInt64(); if (!all) return o;
            o["items"] = items; o["more"] = more; if (locked) o["locked"] = true; if (seen) o["seen"] = true; return o;
        }
        /** 아직 바빠서 읽지 못했다는 답 */
        public D Busy() => new D { ["title"] = title, ["app"] = app, ["window"] = "", ["items"] = new object[0], ["more"] = false, ["busy"] = true };
        public string Print() { var b = new StringBuilder(h.ToString()); foreach (var o in items) foreach (var k in o) if (k.Key != "focus") b.Append(k.Value).Append('|'); return b.ToString(); }
    }
    static volatile View view; // 마지막으로 읽어 준 화면. 항목 번호는 여기 것만 통한다
    static volatile IntPtr shown; // 마지막으로 보여 준 창. 그림에서 본 자리는 이 창에서만 누른다
    static View Keep(View v) { v.Number(); lock (gate) if (job == turn) { view = v; shown = v.h; } else Log("late"); return v; }
    static View About(IntPtr h) { var v = new View { h = h }; if (h != IntPtr.Zero) { v.window = Title(h); v.box = Box(h); App(h, out v.app, out v.title); if (Back(h)) v.title = v.window = "바탕 화면"; } return v; }

    static readonly HashSet<string> dull = new HashSet<string>(); // 기다려 봤지만 아무것도 내놓지 않던 창
    static string Dull(IntPtr h) => h + Regex.Replace(Title(h), @"\d", ""); // 같은 인터넷 창이라도 제목이 달라지면 딴 화면이니 다시 기다린다. 제목 속의 시계나 새 소식 개수는 치지 않는다
    static View Read() => Keep(Scan());
    static View Scan() {
        var t = Stopwatch.StartNew(); View v;
        bool Again() { if (job.clock.ElapsedMilliseconds > 4500) return false; Log("again"); return true; } // 막 켜진 프로그램은 창을 띄워 놓고도 몇 초 동안 대답하지 못한다. 아주 멈춘 것이 아니면 더 물어본다
        for (;;) {
            // 막 뜨는 창은 앞자리부터 차지하고 조금 있다가 보인다. 그사이에 뒤의 창이나 바탕 화면을 읽지 않는다
            v = About(Target()); var f = GetForegroundWindow(); if (f != v.h && f != IntPtr.Zero && !Shown(f) && !IsIconic(f) && !Mine(f) && !SHELL.Contains(Class(f))) { bool wait; string k = Dull(f); lock (dull) wait = !dull.Contains(k) && (t.ElapsedMilliseconds < 2500 && job.clock.ElapsedMilliseconds < 5000 || !dull.Add(k)); if (wait) { Thread.Sleep(100); continue; } }
            if (v.h == IntPtr.Zero) return v;
            if (Above(v.h)) { v.locked = true; return v; }
            if (!Alive(v.h)) { if (!IsHungAppWindow(v.h) && Again()) continue; throw new Say(MUTE); }
            var r = new Reader(v); try { r.Go(); } catch (COMException e) when (e.HResult == SLOW && Again()) { continue; }
            // 막 뜨는 창과, 처음 물어볼 때에야 속을 내놓는 인터넷 창은 조금 기다린다. 끝내 안 나오면 도구만 읽어 놓고 그것이 전부인 척하지 않고 아직 바쁘다고 한다. 정말 빈 화면일 수도 있어 다음부터는 기다리지 않는다
            bool fox = Class(v.h) == "MozillaWindowClass", web = r.Web && !r.hover && (fox || r.page != IntPtr.Zero || r.bars > 0); // 화면도 도구도 없는 인터넷 창은 화면이 띄운 확인 상자다. 나올 문서가 없으니 기다리지 않는다
            bool late = web ? r.docs == 0 : v.items.Count(o => !o.ContainsKey("bar")) == 0, soon = late && web && r.webs == 0 && (r.page != IntPtr.Zero ? !Any(r.page) : fox); // soon: 문서가 아직 나오지도 않았다
            string key = Dull(v.h); lock (dull) { if (!late) { dull.Remove(key); break; } if (dull.Contains(key)) break; if (soon ? job.clock.ElapsedMilliseconds > 6000 : t.ElapsedMilliseconds > (web ? 2500 : 1200)) { dull.Add(key); if (soon) { v.busy = true; v.items.Clear(); v.nodes.Clear(); } break; } }
            do Thread.Sleep(100); while (soon && r.page != IntPtr.Zero && job.clock.ElapsedMilliseconds <= 6000 && !Any(Page(v.h))); // 문서를 기다리는 동안은 거기에만 묻는다. 도구까지 되풀이해 읽으면 그만큼 늦는다
        }
        return v;
    }

    // ── 읽기 ──
    static readonly IUIAutomation2 uia = Make();
    static IUIAutomation2 Make() { IUIAutomation2 u = new CUIAutomation8(); u.ConnectionTimeout = 2000; u.TransactionTimeout = 4000; return u; } // 멈춘 프로그램을 오래 붙들지 않는다
    const int RECTANGLE = 30001, KIND = 30003, NAME = 30005, FOCUS = 30008, ENABLED = 30010, AID = 30011, CLASS = 30012, HELP = 30013, SECRET = 30019, HWND = 30020, HIDDEN = 30022, FRAMEWORK = 30024, INVOKE = 30031, TEXTY = 30040, VALUE = 30045, FIXED = 30046, NOW = 30047, STILL = 30048, MIN = 30049, MAX = 30050, ATY = 30055, SIDE = 30057, LONG = 30058, OPEN = 30070, PICKED = 30079, TOGGLE = 30086, ARIA = 30101, HEADING = 30173;
    const int BUTTON = 50000, CHECK = 50002, COMBO = 50003, EDIT = 50004, LINK = 50005, IMAGE = 50006, LISTITEM = 50007, LIST = 50008, MENU = 50009, MENUBAR = 50010, MENUITEM = 50011, PROGRESS = 50012, RADIO = 50013, SCROLLBAR = 50014, SLIDER = 50015, SPINNER = 50016, STATUS = 50017, TABITEM = 50019, TEXT = 50020, TOOLBAR = 50021, TIP = 50022, TREEITEM = 50024, CUSTOM = 50025, GROUP = 50026, THUMB = 50027, DATAITEM = 50029, DOCUMENT = 50030, SPLIT = 50031, WINDOW = 50032, PANE = 50033, HEADER = 50034, HEADERITEM = 50035, TITLEBAR = 50037, SEPARATOR = 50038, APPBAR = 50040;
    static IUIAutomationCacheRequest Want(TreeScope scope) {
        var q = uia.CreateCacheRequest(); foreach (int p in new[] { RECTANGLE, KIND, NAME, FOCUS, ENABLED, AID, CLASS, HELP, SECRET, HWND, FRAMEWORK, INVOKE, TEXTY, VALUE, FIXED, NOW, STILL, MIN, MAX, ATY, SIDE, LONG, OPEN, PICKED, TOGGLE, ARIA, HEADING }) try { q.AddProperty(p); } catch (Exception) { /* 옛 윈도우가 모르는 것 */ }
        // 보이지 않는 것은 그 프로그램 안에서 미리 걸러 온다. 긴 인터넷 화면도 보이는 만큼만 건너온다
        q.TreeFilter = uia.CreateAndCondition(uia.ControlViewCondition, uia.CreatePropertyCondition(HIDDEN, false)); q.TreeScope = scope; return q;
    }
    static readonly IUIAutomationCacheRequest one = Want(TreeScope.TreeScope_Element), under = Want(TreeScope.TreeScope_Children);

    static T Pat<T>(IUIAutomationElement e, int id) where T : class { object o = e.GetCurrentPattern(id); return o as T; } // 없는 기능이면 null

    /** 화면의 한 조각. 값은 한꺼번에 받아 온 것에서만 꺼낸다 */
    sealed class El {
        public readonly IUIAutomationElement e; public readonly int type, toggle, open, level; public readonly Rectangle r; public readonly string raw, name, cls, aid, help, fw, aria, value; public readonly IntPtr hwnd;
        public readonly bool focus, on, pass, invoke, texty, tall, wide, web; public readonly bool? picked, still, stuck; public readonly double at, now, min, max;
        public El(IUIAutomationElement x) {
            e = x; type = x.CachedControlType; var q = x.CachedBoundingRectangle; r = Rectangle.FromLTRB(q.left, q.top, q.right, q.bottom);
            raw = x.CachedName ?? ""; name = Name(raw, type); cls = x.CachedClassName ?? ""; aid = x.CachedAutomationId ?? ""; help = Clean(x.CachedHelpText); fw = x.CachedFrameworkId ?? ""; hwnd = x.CachedNativeWindowHandle;
            focus = x.CachedHasKeyboardFocus != 0; on = x.CachedIsEnabled != 0; invoke = P(INVOKE) as bool? == true; texty = P(TEXTY) as bool? == true; aria = P(ARIA) as string ?? "";
            toggle = P(TOGGLE) as int? ?? -1; open = P(OPEN) as int? ?? -1; picked = P(PICKED) as bool?; level = P(HEADING) as int? ?? 0; level = level > 80050 && level < 80060 ? level - 80050 : aria == "heading" ? 1 : 0;
            pass = x.CachedIsPassword != 0 || (type == EDIT || type == CUSTOM) && PASSWORD.IsMatch(name); value = pass ? null : P(VALUE) as string; stuck = P(FIXED) as bool?; // 비밀번호 값은 꺼내지도 않는다
            still = P(STILL) as bool?; now = P(NOW) as double? ?? 0; min = P(MIN) as double? ?? 0; max = P(MAX) as double? ?? 0;
            tall = P(LONG) as bool? == true; wide = P(SIDE) as bool? == true; at = P(ATY) as double? ?? 100; web = type == DOCUMENT && (fw == "Chrome" || fw == "Gecko" || fw == "InternetExplorer" || fw == "MicrosoftEdge");
        }
        object P(int id) { try { return e.GetCachedPropertyValueEx(id, 1); } catch (Exception) { return null; } } // 없는 기능이면 값 대신 딴것이 와서 형이 맞지 않는다
        public bool Row => type == LISTITEM || type == DATAITEM;
    }
    // "비밀번호 보기"를 누르면 보통 칸으로 바뀌는 곳이 많다. 이름이 비밀번호인 칸은 늘 비밀번호 칸으로 친다
    static readonly Regex PASSWORD = new Regex(@"비밀\s*번호|패스워드|암호(?!화)|pass\s*word|passcode|passphrase", RegexOptions.IgnoreCase);

    /** 이름의 빈칸을 하나로 모으고, 눈에 보이지 않는 글자와 그림 글꼴의 글자를 뺀다 */
    static string Clean(string s) {
        if (string.IsNullOrEmpty(s)) return ""; var b = new StringBuilder(Math.Min(s.Length, 4000));
        foreach (char c in s) {
            if (b.Length >= 4000) break; if (char.IsWhiteSpace(c)) { if (b.Length > 0 && b[b.Length - 1] != ' ') b.Append(' '); continue; }
            var k = char.GetUnicodeCategory(c); if (k != UnicodeCategory.Format && k != UnicodeCategory.Control && k != UnicodeCategory.PrivateUse && c != '\ufffc') b.Append(c);
        }
        return b.ToString().TrimEnd();
    }
    /** 크롬과 엣지는 탭 이름 뒤에 몇 초마다 바뀌는 메모리 크기를 붙인다 */
    static string Name(string s, int type) { s = Clean(s); return type == TABITEM ? MEMORY.Replace(s, "") : s; }
    static readonly Regex MEMORY = new Regex(@"\s-\s[^-]+[-:]\s?[\d.,]+\s?[KMG]B$");
    static string Cut(string s, int n = 180) => s.Length <= n ? s : s.Substring(0, char.IsHighSurrogate(s[n - 1]) ? n - 1 : n);

    /** 창 하나를 차례대로 읽는다 */
    sealed class Reader {
        struct Way { public bool bar, only, head, web, pick, pop; public int deep; public IntPtr own; } // only: 이미 이름으로 합쳐 읽은 묶음 안이라 따로 누를 수 있는 것만 더한다
        readonly View v; readonly Stopwatch clock = Stopwatch.StartNew(); readonly float k; readonly HashSet<string> once = new HashSet<string>(); bool top; public int bars, docs, webs; public bool hover; public IntPtr page; public readonly bool Web; readonly bool ahead;
        public Reader(View v) { this.v = v; ahead = Ahead(v.h); k = Scale(v.h); string c = Class(v.h); Web = c.StartsWith("Chrome_WidgetWin") || c == "MozillaWindowClass"; }
        bool Full => v.items.Count >= 260 || v.chars >= 9000 || clock.ElapsedMilliseconds > 3500;

        public void Go() {
            top = true; foreach (var p in Popups(v.h)) Root(p, true); top = false; // 떠 있는 것이 먼저다
            int from = v.items.Count, was = bars; if (IsWindowEnabled(v.h) || v.items.Count == 0) Root(v.h, false);
            if (Web) page = Page(v.h); hover = page != IntPtr.Zero && docs == 0 && v.items.Count > from && bars == was; // 크롬은 확인 상자나 찾는 칸에 초점이 있는 동안 본 창의 나머지를 모두 숨긴다. 이때 나온 것은 도구가 아니라 떠 있는 그것이다
            if (docs == 0) Root(page, true);
            if (Web && !hover && (docs > 0 || page != IntPtr.Zero)) for (int i = 0; i < v.items.Count; i++) if (!v.nodes[i].web && !v.nodes[i].pop) v.items[i]["bar"] = true; // 인터넷 창에서 문서 바깥은 모두 도구다
        }
        void Root(IntPtr h, bool pop) {
            if (h == IntPtr.Zero) return; El r; try { r = new El(uia.ElementFromHandleBuildCache(h, one)); } catch (Exception) when (pop) { return; }
            var c = new Way { pop = pop, pick = pop, own = h }; if (r.type == WINDOW || r.type == PANE || pop && (r.type == MENU || r.type == MENUBAR || r.type == TOOLBAR)) foreach (var n in Kids(r)) One(n, c); else One(r, c); Flush();
        }
        List<El> Kids(El n) {
            var l = new List<El>(); if (Full) { v.more = true; return l; }
            try { var a = n.e.BuildUpdatedCache(under).GetCachedChildren(); if (a != null) for (int i = 0, m = a.Length; i < m; i++) l.Add(new El(a.GetElement(i))); }
            catch (Exception e) { if (v.items.Count == 0 && e.HResult == SLOW) throw; Log($"kids 0x{e.HResult:X8}"); } // 읽는 사이에 사라진 조각은 건너뛴다
            return l;
        }
        /** 칸이나 버튼 바로 앞의 글이 그 이름이면 두 번 읽지 않는다 */
        void Once(string label) { int i = v.items.Count - 1; if (i >= 0 && v.nodes[i].role == "글" && !v.nodes[i].multi && label != "" && ((string)v.items[i]["label"]).TrimEnd(':', '*', ' ') == label.TrimEnd(':', '*', ' ')) { v.items.RemoveAt(i); v.nodes.RemoveAt(i); } }
        /** 초점이 정말 여기 있는지 */
        bool Here(El n, Way c) { try { return n.focus && (c.pop || (Old(n.fw) ? Keyed(n.hwnd != IntPtr.Zero ? n.hwnd : c.own) : !ahead || Sure(n.e))); } catch (COMException) { return true; } }
        D Add(El n, string role, string label, Way c) {
            var o = new D { ["id"] = 0, ["role"] = role, ["label"] = label }; if (role != "글" && Here(n, c)) o["focus"] = true; if (c.bar) { o["bar"] = true; bars++; }
            v.items.Add(o); v.nodes.Add(new Node { e = n.e, type = n.type, role = role, name = n.name, fw = n.fw, r = n.r, hwnd = n.hwnd, web = c.web, pop = c.pop }); v.chars += label.Length; return o;
        }

        void One(El n, Way c) {
            if (Full || c.deep++ > 60 || c.bar && bars > 90) { v.more = true; return; } if (n.hwnd != IntPtr.Zero) c.own = n.hwnd;
            if (top && n.Row && n.fw == "WPF" && Role(n, c) == null) return; // WPF가 펼친 상자의 줄은 고를 수 없는 껍데기다. 고를 수 있는 진짜는 본 창의 상자 아래에 나온다
            if (n.name != "" && (n.Row || n.type == MENUITEM || n.type == TREEITEM || n.type == BUTTON || n.type == CHECK || n.type == RADIO || n.type == TEXT || n.type == EDIT)) { string same = $"{n.type}|{n.name}|{n.r}"; if (top ? !once.Add(same) : once.Contains(same)) return; } // 띄운 메뉴와 목록, 찾는 칸이 본 창 안에서 또 나오는 프로그램이 있다
            bool box = !c.web && n.fw == "Chrome" && n.cls == "RootView"; if (box) c.pop = true; // 크롬이 띄운 상자(확인 상자, 번역할지 묻는 상자)의 껍데기
            switch (n.type) {
                case SCROLLBAR: case TIP: case THUMB: case SEPARATOR: return;
                case TITLEBAR: c.bar = c.only = true; break; // 제목은 window로 따로 준다
                case MENUBAR: if (c.bar && c.only || n.aid == "SystemMenuBar") return; c.bar |= !c.web; break; // 제목 줄의 시스템 메뉴는 뺀다
                case BUTTON: c.bar |= !c.web && n.cls.EndsWith("CaptionButton") || n.fw == "" && (n.aid == "Close" || n.aid.StartsWith("Minimize") || n.aid.StartsWith("Maximize")); break; // 스토어 앱과 새 메모장은 창 단추를 제목 줄 바깥에 둔다
                case TOOLBAR: case STATUS: case APPBAR: case HEADER: c.bar |= !c.web; break;
                case LIST: c.pick = c.web || c.pop || n.cls.IndexOf("listbox", StringComparison.OrdinalIgnoreCase) >= 0 || n.cls == "ComboLBox"; break;
            }
            if (n.web) {
                webs++; Flush(); if (n.tall) { Add(n, "목록", Cut(n.name), new Way { web = true }); v.nodes[v.nodes.Count - 1].scroll = true; v.more |= n.at < 99.5; }
                int had = v.items.Count; foreach (var x in Kids(n)) One(x, new Way { web = true, deep = c.deep }); Flush(); if (v.items.Count > had) docs++; return;
            }
            if (n.type == EDIT || n.type == DOCUMENT && n.texty) { Edit(n, c); return; }
            if (n.type == PROGRESS) { if (!c.only) { Flush(); Add(n, "글", $"{(n.name == "" ? "진행" : n.name)} {(n.max > n.min ? (int)Math.Round((n.now - n.min) * 100 / (n.max - n.min)) + "%" : Clean(n.value))}".Trim(), c); } return; }
            if ((n.tall || n.wide) && n.type != COMBO) { Flush(); Add(n, "목록", Cut(n.name), c); v.nodes[v.nodes.Count - 1].scroll = true; v.more |= n.tall && n.at < 99.5; }
            string role = Role(n, c); if (role != null) { Act(n, role, c); return; }
            if (n.type == TEXT && !box || n.type == IMAGE) { // 상자의 껍데기도 글인 척한다. 이름만 읽고 지나치면 속의 버튼을 놓친다
                if (c.only) return; bool head = c.head || n.level > 0; if (n.name != "" && (n.level == 0 || c.head)) { Text(n, head, c); if (n.type == TEXT && (n.fw == "WPF" || n.fw == "WinForm")) foreach (var x in Kids(n)) if (x.type == LINK) One(x, c); return; } // 윈도우 프로그램은 글 한 덩이 속에 링크를 따로 달아 둔다
                var parts = Kids(n); if (parts.Count == 0 && n.name != "") Text(n, head, c); c.head = head; foreach (var x in parts) One(x, c); return; // 제목 속의 링크는 링크로 나온다
            }
            if (n.type == SPINNER) { Flush(); Once(n.name); } // 숫자 칸은 올리고 내리는 버튼이 칸보다 먼저 나와, 앞의 이름과 칸이 떨어진다
            bool group = n.name != "" && (n.type == GROUP || n.type == TEXT), apart = n.Row || group || n.type == HEADERITEM; if (apart) Flush(); int from = v.items.Count;
            var kids = Kids(n); foreach (var x in kids) One(x, c); if (c.only) return; if (apart) Flush();
            if (kids.Count == 0) { if (n.name != "" && !(n.type == PANE && n.fw == "Win32") && n.type != WINDOW) { Flush(); Add(n, "글", Cut(n.name, 500), c); } } // 직접 그린 글은 이름에만 있다
            else if (group && !v.items.Skip(from).Any(o => ((string)o["label"]).Contains(n.name))) { Add(n, "글", Cut(n.name), c); Move(from); } // 묶음 이름("받는 방법")은 속보다 먼저
        }
        void Move(int to) { int i = v.items.Count - 1; var o = v.items[i]; var n = v.nodes[i]; v.items.RemoveAt(i); v.nodes.RemoveAt(i); v.items.Insert(to, o); v.nodes.Insert(to, n); }

        /** 누를 수 있는 것이면 그 종류, 아니면 null */
        static string Role(El n, Way c) {
            switch (n.type) {
                case BUTTON: case SPLIT: return n.toggle >= 0 && (n.aria == "switch" || n.cls.Contains("ToggleSwitch")) ? "스위치" : "버튼";
                case CHECK: return n.aria == "switch" ? "스위치" : "체크";
                case RADIO: return "라디오"; case COMBO: return "선택 상자"; case LINK: return "링크"; case TABITEM: return "탭"; case MENUITEM: return "메뉴"; case TREEITEM: return "항목";
                case LISTITEM: case DATAITEM: return n.toggle >= 0 ? "체크" : n.picked == null && !n.invoke ? null : c.pick ? "선택지" : "항목";
                case SLIDER: case SPINNER: return n.still == false || n.stuck == false ? "입력칸" : null;
                case MENU: case MENUBAR: case TOOLBAR: case APPBAR: case STATUS: case HEADER: return null; // 도구 모음은 접고 펴는 기능이 있어도 버튼이 아니다
                default: return n.invoke || n.toggle >= 0 ? "버튼" : null;
            }
        }
        void Act(El n, string role, Way c) {
            Flush();
            // 이름이 있고 속에 따로 누를 것이 없는 종류는 더 물어보지 않는다. 물을 때마다 시간이 든다
            bool peek = n.name == "" || n.type != BUTTON && n.type != CHECK && n.type != RADIO && n.type != LINK && n.type != SLIDER && !(n.type == MENUITEM && n.open != 1); var kids = peek ? Kids(n) : new List<El>();
            if (n.name == "" && n.type != BUTTON && role == "버튼") { var acts = kids.Where(x => Role(x, c) != null).ToList(); if (acts.Count > 1 || acts.Count == 1 && acts[0].name == Inner(kids, 0)) { foreach (var x in kids) One(x, c); return; } } // 누를 것 여럿을 이름도 없이 싸고 있는 껍데기. 속만 읽는다
            string label = n.Row ? Line(n, kids) : n.name != "" ? n.name : n.help != "" ? n.help : n.type == COMBO || n.type == SPINNER ? By(n) : Inner(kids, 0);
            Once(label); var o = Add(n, role, Cut(label), c); var d = v.nodes[v.nodes.Count - 1]; o["tap"] = d.tap = true;
            if (label == "") { Hint(o, n); if (role == "버튼" || role == "링크") Spot(o, n.r); }
            if (role == "입력칸") { d.range = n.still == false; o["value"] = d.range ? n.now.ToString("0.##", CultureInfo.InvariantCulture) : Cut(Clean(n.value), 200); }
            if (role == "선택 상자") { string s = Clean(n.value); if (s == "") s = Chosen(n); if (s == "") s = Inner(kids.Where(x => x.type == TEXT).ToList(), 0); if (s != "" && s != label) o["value"] = Cut(s, 200); }
            if (n.toggle >= 0) { if (n.toggle < 2) o["checked"] = n.toggle == 1; } else if (role == "라디오") o["checked"] = n.picked == true; else if (n.picked == true) o["checked"] = true;
            if (n.type == MENUITEM && n.toggle < 0 && !c.bar && Ticked(n.e)) o["checked"] = true;
            if (n.open >= 0 && n.open < 3) o["open"] = n.open > 0; if (!n.on) o["disabled"] = true; if (kids.Any(x => x.type == EDIT && Here(x, c))) o["focus"] = true; // 숫자 칸과 고치는 상자는 속의 칸이 커서를 받는다
            foreach (var x in kids) {
                var w = c; w.only = true;
                if (n.type == TREEITEM && x.type == TREEITEM) w.only = false; // 나무는 가지째 이어 읽는다
                else if (n.type == MENUITEM) { w.only = w.bar = false; w.pop = true; } // 펼친 메뉴
                else if (n.type == COMBO) { if (x.type == EDIT || x.type == BUTTON || x.type == TEXT || x.Row && n.open == 0) continue; /* 접힌 상자에 보이는 한 줄은 이미 값으로 읽었다 */ w.only = w.bar = false; w.pick = true; }
                else if (n.type == TABITEM && !n.r.Contains(x.r.X + x.r.Width / 2, x.r.Y + x.r.Height / 2)) w.only = false; // 고른 탭의 속이 탭 아래 달려 나온다
                else if (n.Row && !c.web && x.type == EDIT && !x.focus) continue; // 표의 칸은 줄 이름에 합쳐 두었다
                One(x, w);
            }
        }
        /** 목록 한 줄의 이름: 파일 이름 뒤에 날짜, 종류, 크기를 잇는다 */
        string Line(El n, List<El> kids) {
            var l = new List<string>(); if (n.type == LISTITEM || kids.Count == 0) l.Add(n.name);
            foreach (var x in kids) { if (x.Row && n.type == LISTITEM || x.type == IMAGE || x.type == BUTTON || x.type == CHECK) continue; string s = x.type == EDIT ? Clean(x.value) : x.name != "" ? x.name : x.type == TEXT ? "" : Inner(Kids(x), 1); if (s != "" && !l.Contains(s)) l.Add(s); }
            if (l.Count == 0 || l.Count == 1 && l[0] == "") return n.name; return string.Join(", ", l.Where(s => s != ""));
        }
        string Inner(List<El> kids, int deep) {
            var b = new StringBuilder(); if (deep > 3) return "";
            foreach (var x in kids) { if (b.Length > 160) break; string s = x.name != "" ? x.name : x.type == TEXT || x.type == GROUP || x.type == PANE || x.type == CUSTOM ? Inner(Kids(x), deep + 1) : ""; if (s != "") b.Append(b.Length > 0 ? ", " : "").Append(s); }
            return b.ToString();
        }
        static bool Ticked(IUIAutomationElement e) { try { object s = e.GetCurrentPropertyValue(30096); return s is int i && (i & 0x10) != 0; } catch (Exception) { return false; } } // 메뉴의 켜짐은 옛 창구로만 알려 주는 프로그램이 많다
        static string By(El n) { try { var by = n.e.CurrentLabeledBy; return by == null ? "" : Clean(by.CurrentName); } catch (Exception) { return ""; } }
        static string Chosen(El n) { try { var s = Pat<IUIAutomationSelectionPattern>(n.e, 10001).GetCurrentSelection(); return s.Length > 0 ? Clean(s.GetElement(0).CurrentName) : ""; } catch (Exception) { return ""; } }
        static void Hint(D o, El n) { string s = Clean(n.aid); if (s != "" && !s.All(char.IsDigit)) o["hint"] = Cut(s, 60); } // 숫자뿐인 속 이름은 알려 주는 것이 없다
        void Spot(D o, Rectangle r) { if (v.box.Width < 1 || v.box.Height < 1) return; o["x"] = Math.Max(0, Math.Min(100, (r.X + r.Width / 2 - v.box.X) * 100 / v.box.Width)); o["y"] = Math.Max(0, Math.Min(100, (r.Y + r.Height / 2 - v.box.Y) * 100 / v.box.Height)); }

        void Edit(El n, Way c) {
            bool still = n.stuck == true; if (c.only && still) return; Flush(); string label = n.name != "" ? n.name : By(n); if (label == "") label = n.help; Once(label);
            if (n.pass) { var p = Add(n, "입력칸", label == "" ? "비밀번호" : Cut(label), c); p["tap"] = p["password"] = true; if (!n.on) p["disabled"] = true; var w = v.nodes[v.nodes.Count - 1]; w.tap = w.pass = true; return; }
            bool multi = Many(n); string s = multi ? "" : Clean(n.value);
            if (still && !multi) { if (label + s != "") Add(n, "글", Cut($"{label} {s}".Trim(), 500), c); return; } // 읽기만 하는 칸은 글이다
            if (!still) {
                var o = Add(n, "입력칸", Cut(label), c); o["tap"] = true; if (label == "") Hint(o, n); if (s != "" && s != label) o["value"] = Cut(s, 200); if (!n.on) o["disabled"] = true;
                var d = v.nodes[v.nodes.Count - 1]; d.tap = true; d.multi = multi; d.scroll = n.tall;
            } else if (n.tall) { Add(n, "목록", Cut(label), c); v.nodes[v.nodes.Count - 1].scroll = true; }
            if (multi) Paragraphs(n, c);
        }
        /** 여러 줄 칸인지 */
        bool Many(El n) {
            if (n.type == DOCUMENT) return true; if (Is(n.hwnd, "edit")) return (GetWindowLongPtrW(n.hwnd, -16).ToInt64() & 4) != 0;
            try { if (n.fw == "Chrome" && (n.e.CurrentAriaProperties ?? "").Contains("multiline=true")) return true; } catch (Exception) { /* 모르면 크기로 */ }
            return n.texty && n.r.Height > 60 * k;
        }
        /** 보이는 글을 문단마다. 합쳐서 3000자까지 */
        void Paragraphs(El n, Way c) {
            string s = null;
            try {
                var p = Pat<IUIAutomationTextPattern>(n.e, 10014); var all = p?.DocumentRange; var see = p?.GetVisibleRanges(); if (p == null && Is(n.hwnd, "edit") && !Is(n.hwnd, "rich")) s = Seen(n.hwnd, n.value ?? "");
                if (see != null && see.Length > 0) {
                    var r = see.GetElement(0).Clone(); r.MoveEndpointByRange(TextPatternRangeEndpoint.TextPatternRangeEndpoint_End, see.GetElement(see.Length - 1), TextPatternRangeEndpoint.TextPatternRangeEndpoint_End);
                    if (r.CompareEndpoints(TextPatternRangeEndpoint.TextPatternRangeEndpoint_End, all, TextPatternRangeEndpoint.TextPatternRangeEndpoint_End) < 0) v.more = true; all = r;
                }
                if (all != null) s = all.GetText(3001);
            } catch (Exception e) { Log($"text 0x{e.HResult:X8}"); }
            if (s == null) s = n.value ?? ""; if (s.Length > 3000) { v.more = true; s = Cut(s, 3000); }
            foreach (var line in s.Split('\r', '\n', '\v', '\f', '\a')) foreach (var t in Pieces(Clean(line))) { if (Full) { v.more = true; return; } Add(n, "글", t, c); v.nodes[v.nodes.Count - 1].multi = true; }
        }
        /** 글 기능이 없는 옛 칸에서 지금 보이는 줄만 골라낸다 */
        string Seen(IntPtr h, string all) {
            int a = (int)Msg(h, 0xCE), from = (int)Msg(h, 0xBB, a), next = (int)Msg(h, 0xBB, a + 1); if (next <= from || !GetClientRect(h, out var r)) return all;
            int tall = (short)(Msg(h, 0xD6, next) >> 16) - (short)(Msg(h, 0xD6, from) >> 16), to = tall < 1 ? -1 : (int)Msg(h, 0xBB, a + (r.B + tall - 1) / tall);
            if (to < from || to > all.Length) to = all.Length; if (from > to) return all; v.more |= from > 0 || to < all.Length; return all.Substring(from, to - from);
        }
        /** 글 하나는 500자까지. 넘으면 버리지 않고 띄어 쓴 데서 나눈다 */
        static IEnumerable<string> Pieces(string s) { while (s.Length > 500) { int i = s.LastIndexOf(' ', 499, 200); if (i < 0) i = char.IsHighSurrogate(s[499]) ? 499 : 500; yield return s.Substring(0, i).TrimEnd(); s = s.Substring(i).TrimStart(); } if (s != "") yield return s; }

        // 한 문단이 굵은 글씨나 링크 때문에 조각나 오면 한 줄로 잇는다. 같은 줄에서 바로 이어지는 것만
        readonly StringBuilder run = new StringBuilder(); El first; Rectangle last; bool runHead; Way runWay;
        void Text(El n, bool head, Way c) {
            if (run.Length > 0) {
                int lap = Math.Min(last.Bottom, n.r.Bottom) - Math.Max(last.Top, n.r.Top), gap = n.r.Left - last.Right;
                if (head == runHead && lap > Math.Min(10 * k, Math.Min(last.Height, n.r.Height) / 2) && gap < 12 * k && n.r.Right > last.Left) { if (gap > 2 * k && !char.IsWhiteSpace(run[run.Length - 1]) && !char.IsWhiteSpace(n.raw[0])) run.Append(' '); run.Append(n.raw); last = n.r; return; }
                Flush();
            }
            first = n; last = n.r; runHead = head; runWay = c; run.Append(n.raw);
        }
        void Flush() {
            if (run.Length == 0) return; string s = Clean(run.ToString()); run.Clear();
            if (v.items.Count > 0 && (string)v.items[v.items.Count - 1]["label"] == s) return; // 바로 앞과 같은 말은 되풀이하지 않는다
            foreach (var t in Pieces(s)) Add(first, runHead ? "제목" : "글", t, runWay);
        }
    }

    // ── 누르기와 쓰기 ──
    const int SLOW = unchecked((int)0x80131505), OFF = unchecked((int)0x80040200), LOST = unchecked((int)0x80040201);
    static bool Dead(int hr) => hr == LOST || hr == unchecked((int)0x80010108) || hr == unchecked((int)0x800706BA) || hr == unchecked((int)0x800706BE) || hr == unchecked((int)0x80010012);
    /** 그 번호의 항목. 이름이 그새 바뀌었으면 딴것이다. "지우기"로 바뀐 자리를 누르지 않는다 */
    static Node Get(int item) {
        var v = view; if (v == null || item < 1 || item > v.nodes.Count || !IsWindow(v.h) || Target() != v.h) throw new Say(GONE); if (Above(v.h)) throw new Say(HIGH); if (!Alive(v.h)) throw new Say(MUTE); job.on = v;
        var n = v.nodes[item - 1]; var b = Box(v.h); if (n.spot) { if (b.Size != v.box.Size) throw new Say(GONE); return n; }
        try { if (Name(n.e.CurrentName, n.type) != n.name) throw new Say(GONE); return n; } catch (Exception e) when (!(e is Say)) { throw new Say(e.HResult == SLOW ? MUTE : GONE); }
    }
    static object Tap(int item) {
        var n = Get(item); var v = view; if (n.spot) { Click(v.h, Middle(n, v), false); return After(true); }
        if (n.e.CurrentIsEnabled == 0) throw new Say(CANT);
        if (!Press(n, v)) Click(v.h, Middle(n, v), n.role == "항목" && n.type != TREEITEM);
        return After(false);
    }
    /** 누르지 않고 초점만 그 항목에 대 놓는다. 화면 낭독기가 그 자리를 읽어 드리고, 누르는 것은 쓰는 분이 key로 직접 하신다. 누르는 명령도 마우스도 쓰지 않는다 */
    static object Rest(int item) {
        var n = Get(item); var v = view; var e = n.e; bool mild = n.fw == "Chrome" || n.fw == "Gecko" || n.fw == "XAML", typed = n.role == "입력칸" || n.multi, row = n.role == "항목" && n.type != TREEITEM && !mild && n.fw != "WPF"; var no = new Say("그 자리로 옮기지 못했습니다.");
        // 글 쓰는 칸에는 누르는 키가 없다. 거기서 스페이스를 치면 빈칸이 들어간다. 옛 선택 상자는 스페이스로 펼쳐지지 않고, 옛 나무와 WPF의 줄은 엔터로 열린다는 보장이 없다
        job.key = !n.tap || typed || !mild && (n.role == "선택 상자" || n.role == "항목" && !row) ? null : n.role == "링크" || n.role == "메뉴" || n.role == "항목" || n.role == "선택지" ? "enter" : "space";
        if (n.spot || n.type == GROUP || e.CurrentIsEnabled == 0 || e.CurrentIsKeyboardFocusable == 0) throw no; // 묶음은 초점을 받는다고 해 놓고 속의 라디오에 넘긴다
        // 초점만 가도 골라져 버리는 것이 있다. 옛 윈도우의 라디오에는 그러지 말라고 미리 일러두고, 말릴 길이 없는 것(탭, 나무, 윈폼의 라디오, 옛 목록의 선택지)은 옮기지 않는다
        var pick = Pat<IUIAutomationSelectionItemPattern>(e, 10010); bool Picked() => pick == null || pick.CurrentIsSelected != 0;
        bool hush = n.type == RADIO && n.fw == "Win32" && Is(n.hwnd, "button"); if (!hush && !mild && (n.role == "탭" || n.type == TREEITEM || n.fw != "WPF" && (n.type == RADIO || n.role == "선택지")) && !Picked()) throw no;
        if (!Front(v.h)) throw new Say("그 프로그램을 앞으로 가져오지 못했습니다."); Check(false);
        try { if (e.CurrentIsOffscreen != 0) { Pat<IUIAutomationScrollItemPattern>(e, 10017)?.ScrollIntoView(); Thread.Sleep(200); } } catch (COMException x) when (x.HResult != SLOW) { Log($"scroll 0x{x.HResult:X8}"); }
        if (hush) Msg(n.hwnd, 0xF8, 1);
        try {
            for (int i = 0; i < 3; i++) {
                Check(false); if (!Focus(e) && n.role == "링크" && !mild && uia.ControlViewWalker.GetParentElement(e) is IUIAutomationElement up) Focus(up); // 윈폼의 링크는 글 덩이가 초점을 받아 속의 링크로 넘긴다
                try { if (row && !Picked() && Held(e)) pick.Select(); } catch (COMException x) when (x.HResult != SLOW) { Log($"pick 0x{x.HResult:X8}"); } // 탐색기와 옛 목록에서 엔터는 초점이 간 것이 아니라 골라 둔 것을 연다. 화살표로 옮겨 가면 저절로 골라지는 것과 같게 한다
                Thread.Sleep(150); if (Ahead(v.h) && Held(e) && (!row || Picked())) return new D { ["ok"] = true, ["key"] = job.key }; // 잠깐 갔다가 빼앗기는 화면이 있어 조금 뒤에 다시 본다
            }
        } finally { if (hush) Msg(n.hwnd, 0xF8, 0); }
        throw no;
    }
    static Point Middle(Node n, View v) {
        if (n.type == LINK) try { if (n.e.GetClickablePoint(out var c) != 0) return new Point(c.x, c.y); } catch (COMException) { /* 두 줄로 꺾인 링크는 네모의 한가운데가 빈 곳일 수 있어 먼저 물어본 것이다 */ }
        var b = Box(v.h); var r = n.r; if (n.spot) r.Offset(b.X - v.box.X, b.Y - v.box.Y); else { var q = n.e.CurrentBoundingRectangle; r = Rectangle.FromLTRB(q.left, q.top, q.right, q.bottom); }
        if (n.type != MENUITEM) r.Intersect(b); if (r.Width < 1 || r.Height < 1) throw new Say(GONE); return new Point(r.X + r.Width / 2, r.Y + r.Height / 2);
    }
    /** 누른다. 누를 길이 없으면 false.
        누르면 대화 상자를 띄우는 것이 많은데, 접근성 명령은 그 상자가 닫힐 때까지 돌아오지 않고 그동안 그 프로그램의 화면을 물을 수도 없는 때가 있다. 그래서 막히지 않는 길이 있으면 그 길로 먼저 누른다 */
    static bool Press(Node n, View v) {
        if ((n.type == BUTTON || n.type == CHECK || n.type == RADIO) && Is(n.hwnd, "button") && (Msg(n.hwnd, 0x87) & 0x2000) != 0) { Check(); if (PostMessageW(n.hwnd, 0xF5, IntPtr.Zero, IntPtr.Zero)) return true; }
        var e = n.e; T Has<T>(int id) where T : class { try { return Pat<T>(e, id); } catch (Exception) { return null; } }
        var pick = Has<IUIAutomationSelectionItemPattern>(10010); var call = Has<IUIAutomationInvokePattern>(10000); var flip = Has<IUIAutomationTogglePattern>(10015); var fold = Has<IUIAutomationExpandCollapsePattern>(10005); var old = Has<IUIAutomationLegacyIAccessiblePattern>(10018);
        Func<bool> Fold = fold == null ? (Func<bool>)null : () => { int s = (int)fold.CurrentExpandCollapseState; if (s == 3) return false; Check(); if (s == 0) fold.Expand(); else fold.Collapse(); return true; };
        Func<bool> Pick = pick == null ? (Func<bool>)null : () => { Check(); pick.Select(); Tell(e); return true; }, Call = call == null ? (Func<bool>)null : () => { Check(); call.Invoke(); return true; }, Flip = flip == null ? (Func<bool>)null : () => { Check(); flip.Toggle(); return true; };
        Func<bool> Old = old == null ? (Func<bool>)null : () => { if (string.IsNullOrEmpty(old.CurrentDefaultAction)) return false; Check(); old.DoDefaultAction(); return true; };
        // 막히지 않는 길: 옛 창구가 따로 있는 프로그램(윈폼, MFC)은 거기에 대고 바로 누른다. 상자가 떠 있는 동안 막히는 것은 그 창구뿐이다. 새 방식 창(WPF)은 커서를 옮겨 글쇠로 누른다
        bool Soft(int key = 13) {
            if (n.web || n.fw == "Chrome" || n.fw == "Gecko") return false; // 인터넷 창은 부탁만 받아 두고 바로 돌아온다
            if (n.fw == "WPF") { if (n.type == BUTTON && call != null || !Front(v.h) || !Focus(e)) return false; Send(K(key, false), K(key, true)); return true; } // WPF의 보통 버튼도 부탁만 받아 둔다
            try { var a = old?.GetIAccessible(); if (a == null) return false; int kid = old.CurrentChildId; return Try(300, () => { Check(); a.accDoDefaultAction(kid); return true; }); } catch (COMException x) { Log($"soft 0x{x.HResult:X8}"); return false; }
        }
        switch (n.role) {
            case "입력칸": Check(); Aim(n, v); return true; // 누르지 않고 커서만 옮긴다
            case "체크": case "스위치": return Soft(32) || Try(Flip, Call, Pick, Old);
            case "선택지": if (!Try(Pick, Call, Flip, Old)) return false; Shut(v); return true;
            case "라디오": return Soft(32) || Try(Pick, Call, Flip, Old);
            case "탭": return Try(Pick, Call, Flip, Old);
            case "선택 상자": return Try(Fold, Call, Old);
            case "메뉴": Front(v.h); return Try(Fold) || Soft() || Try(Call, Old);
            case "항목": // 누르는 것은 여는 것이다
                if (n.type == TREEITEM) return Try(() => { bool was = pick != null && pick.CurrentIsSelected != 0; Check(); pick?.Select(); if (fold == null) return pick != null; var s = (int)fold.CurrentExpandCollapseState; Check(); if (s == 0) fold.Expand(); else if (s == 1 && was) fold.Collapse(); return pick != null || s != 3; }, Call, Old);
                return Try(Call, n.fw == "WPF" || n.fw == "XAML" ? null : Old); // 새 방식 창의 옛 창구는 두 번 누른다고 해 놓고 고르기만 한다. 마우스로 두 번 누른다
            case "글": case "제목": case "목록": return false;
            default: return Soft(n.type == LINK ? 13 : 32) || Try(Call, Flip, Fold, Old, Pick);
        }
    }
    /** 옛 목록 상자는 접근성 명령으로 고르면 프로그램에 아무 말도 하지 않는다. 사람이 골랐을 때처럼 알려 준다 */
    static void Tell(IUIAutomationElement e) {
        try { var p = uia.ControlViewWalker.GetParentElement(e); var h = p == null ? IntPtr.Zero : p.CurrentNativeWindowHandle; if (Is(h, "listbox")) { Check(); Msg(GetParent(h), 0x111, 1 << 16 | GetDlgCtrlID(h) & 0xFFFF, h.ToInt64()); } } catch (COMException x) { Log($"tell 0x{x.HResult:X8}"); }
    }
    /** 펼친 상자에서 골랐으면 접는다. 사람이 고르면 저절로 접히지만, 접근성 명령으로 고르면 펼친 채로 남는다 */
    static void Shut(View v) {
        for (int i = 0; i < v.nodes.Count; i++) { var e = v.nodes[i].e; if (v.nodes[i].type == COMBO && v.items[i].TryGetValue("open", out var o) && (bool)o) Try(() => { var f = Pat<IUIAutomationExpandCollapsePattern>(e, 10005); if (f != null && (int)f.CurrentExpandCollapseState == 1) f.Collapse(); return true; }); }
    }
    /** 되는 것을 만날 때까지 차례로. 대화 상자를 띄우는 버튼은 상자가 닫힐 때까지 돌아오지 않으므로 따로 돌리고 1.5초만 기다린다 */
    static bool Try(params Func<bool>[] ways) => Try(1500, ways);
    static bool Try(int wait, params Func<bool>[] ways) {
        foreach (var f in ways) {
            if (f == null) continue; Check(false); bool ok = false; Exception bad = null; var done = new ManualResetEventSlim(); var mine = job;
            new Thread(() => { job = mine; try { ok = f(); } catch (Exception e) { bad = e; } done.Set(); }) { IsBackground = true }.Start();
            if (!done.Wait(wait)) return true; if (bad == null) { if (ok) return true; continue; }
            int hr = bad.HResult; Log($"press 0x{hr:X8}"); if (hr == OFF) throw new Say(CANT);
            // 못 하는 일이라고 답한 것만 다른 길로 간다. 나머지는 이미 눌렸을 수 있어(누르자마자 닫히는 창도 오류를 낸다) 두 번 누르지 않고 화면을 본다
            if (hr != unchecked((int)0x80040204) && hr != unchecked((int)0x80131509) && hr != unchecked((int)0x80004001) && hr != unchecked((int)0x80020003) && hr != unchecked((int)0x80004002)) return true;
        }
        return false;
    }
    /** 행동한 뒤의 화면: 0.3초 두고, 0.35초 사이에 달라진 것이 없을 때까지(길어도 2.5초) 본다. 누른 뒤에 프로그램이 멈추면 조금 더 기다렸다가 busy로 답한다 */
    static object After(bool see, IntPtr want = default(IntPtr)) {
        Thread.Sleep(300); var t = Stopwatch.StartNew(); string was = null;
        for (;;) {
            long at = t.ElapsedMilliseconds; View v = null; try { if (want != IntPtr.Zero) Front(want); v = Read(); } catch (Exception e) when (job.clock.ElapsedMilliseconds < 5000) { Log($"after 0x{e.HResult:X8}"); } // 닫히는 중인 창이나, 잠깐 바쁜 프로그램
            string now = v?.Print(); if (v != null && (v.busy || now == was || t.ElapsedMilliseconds > 2500)) { Awake(); return see ? See().Json() : v.Json(); } was = now;
            Thread.Sleep((int)Math.Max(20, 350 - (t.ElapsedMilliseconds - at)));
        }
    }

    static object Type(int item, string text, bool enter) {
        var n = Get(item); var v = view; if (n.pass || !n.spot && n.e.CurrentIsPassword != 0) throw new Say("비밀번호 칸에는 쓰지 않습니다."); if (n.role != "입력칸" && n.role != "선택 상자") throw new Say("쓸 수 있는 칸이 아닙니다. 먼저 눌러 보세요.");
        if (n.e.CurrentIsEnabled == 0) throw new Say("지금은 쓸 수 없는 칸입니다.");
        text = Regex.Replace(text.Replace("\r\n", "\n").Replace('\r', '\n'), n.multi ? @"[\x00-\x09\x0B-\x1F\x7F]" : @"[\x00-\x1F\x7F]", " "); // 탭을 치면 다음 칸으로 넘어가 나머지를 딴 데에 쓰게 된다
        if (n.range) { if (!double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out double d)) throw new Say("이 칸에는 숫자만 쓸 수 있습니다."); Check(); Pat<IUIAutomationRangeValuePattern>(n.e, 10003).SetValue(d); }
        else if (n.role == "선택 상자") Choose(n, v, text);
        else if (n.multi) Insert(n, v, text);
        else Replace(n.e, n, v, text);
        if (enter) { Aim(n, v); Send(K(13, false), K(13, true)); }
        return After(false);
    }
    /** 커서를 그 칸으로 옮긴다. 옮겨진 것을 보고서야 글쇠를 보낸다. 딴 데에 쓰면 안 된다 */
    static void Aim(Node n, View v) {
        if (!Front(v.h)) throw new Say("그 프로그램을 앞으로 가져오지 못했습니다."); if (Focus(n.e) || n.range && n.type == SLIDER) return; // 막대는 누르면 값이 바뀐다
        Click(v.h, Middle(n, v), false); for (int i = 0; i < 12; i++) { if (Held(n.e)) return; Thread.Sleep(30); } throw new Say("그 칸으로 커서를 옮기지 못했습니다.");
    }
    static bool Focus(IUIAutomationElement e) {
        if (Held(e)) return true; try { e.SetFocus(); } catch (COMException x) when (x.HResult != SLOW) { Log($"focus 0x{x.HResult:X8}"); }
        for (int i = 0; i < 12; i++) { if (Held(e)) return true; Thread.Sleep(30); } return false;
    }
    static bool Held(IUIAutomationElement e) {
        if (e.CurrentHasKeyboardFocus == 0 && e.FindFirst(TreeScope.TreeScope_Descendants, uia.CreatePropertyCondition(FOCUS, true)) == null) return false; // 속의 칸이 받아도 된다
        if (!Old(e.CurrentFrameworkId)) return Sure(e); var own = IntPtr.Zero; for (var x = e; x != null && own == IntPtr.Zero; x = uia.RawViewWalker.GetParentElement(x)) own = x.CurrentNativeWindowHandle; return Keyed(own);
    }
    /** 초점이 제게 있다는 말을 그대로 믿으면 안 된다. 믿고 됐다고 하면 쓰는 분이 누르신 스페이스가 다른 버튼으로 간다. 윈폼의 링크는 초점을 잃고도, 도구 버튼은 골라지기만 해도 제게 있다고 한다. 이런 옛 틀은 그 조각의 창이 정말 글쇠를 받고 있는지 본다 */
    static bool Old(string fw) => fw == "" || fw == "Win32" || fw == "WinForm";
    static bool Keyed(IntPtr own) { var g = new GUI { size = Marshal.SizeOf(typeof(GUI)) }; return GetGUIThreadInfo(Tid(own), ref g) && g.focus != IntPtr.Zero && (g.focus == own || IsChild(own, g.focus)); }
    /** 새 틀은 윈도우가 아는 초점과 맞대 본다. 엣지의 화면 속 칸은 도구 버튼으로 초점이 떠난 뒤에도 제게 있다고 한다 */
    static bool Sure(IUIAutomationElement e) { try { var f = uia.GetFocusedElement(); return f != null && (Within(f, e) || Within(e, f)); } catch (COMException x) when (x.HResult != SLOW) { return false; } }
    static bool Within(IUIAutomationElement e, IUIAutomationElement up) { for (int i = 0; e != null && i < 64; i++) { if (uia.CompareElements(e, up) != 0) return true; e = uia.RawViewWalker.GetParentElement(e); } return false; }
    /** 한 줄 칸은 통째로 바꾼다 */
    static void Replace(IUIAutomationElement e, Node n, View v, string text) {
        try {
            if (Pat<IUIAutomationValuePattern>(e, 10002) is IUIAutomationValuePattern p) {
                if (p.CurrentIsReadOnly != 0) throw new Say("지금은 쓸 수 없는 칸입니다."); string was = p.CurrentValue; var h = e.CurrentNativeWindowHandle;
                if (Is(h, "edit") && !Is(h, "rich")) { Check(); Msg(h, 0xB1, 0, -1); SendMessageTimeoutW(h, 0xC2, new IntPtr(1), text, 2, 3000, out _); if (p.CurrentValue == text) return; } // 옛 칸은 사람이 친 것처럼 바꾼다. 값만 바꾸면 고치는 선택 상자가 바뀐 줄 모른다
                Check(); p.SetValue(text); if (p.CurrentValue != was || was == text) return;
            }
        }
        catch (Exception x) when (!(x is Say)) { Log($"value 0x{x.HResult:X8}"); if (x.HResult == SLOW || Dead(x.HResult)) return; } // 이미 들어갔을 수 있다. 덮어쓰지 않고 화면을 본다
        Aim(n, v); Send(K(17, false), K('A', false), K('A', true), K(17, true)); if (text == "") Send(K(46, false), K(46, true)); else Write(text); // 값을 바로 넣지 못하는 칸은 모두 고르고 덮어쓴다
    }
    /** 여러 줄 칸은 있는 글을 지우지 않고 커서 자리에 넣는다. 골라 둔 글이 있어도 덮어쓰지 않게 고른 것부터 푼다 */
    static void Insert(Node n, View v, string text) {
        var h = n.hwnd; if (Is(h, "edit")) {
            long was = Msg(h, 14); Check(); Msg(h, 0xB1, -1, 0); SendMessageTimeoutW(h, 0xC2, new IntPtr(1), text.Replace("\n", "\r\n"), 2, 3000, out _); Msg(h, 0xB7); if (text == "" || Msg(h, 14) != was) return;
        }
        Aim(n, v);
        try { var s = Pat<IUIAutomationTextPattern>(n.e, 10014).GetSelection(); if (s.Length > 0 && s.GetElement(0).GetText(1) != "") { var r = s.GetElement(0); r.MoveEndpointByRange(TextPatternRangeEndpoint.TextPatternRangeEndpoint_Start, r, TextPatternRangeEndpoint.TextPatternRangeEndpoint_End); r.Select(); } } catch (Exception e) { Log($"caret 0x{e.HResult:X8}"); }
        Write(text);
    }
    /** 선택 상자에서 이름으로 고른다 */
    static void Choose(Node n, View v, string want) {
        string Key(string s) => Clean(s).Replace(" ", "").ToLowerInvariant();
        int Best(List<string> l) { int i = l.FindIndex(x => Key(x) == Key(want)); return i >= 0 || Key(want) == "" ? i : l.FindIndex(x => Key(x).Contains(Key(want))); }
        Say None(List<string> l) => new Say($"그런 이름이 없습니다. 고를 수 있는 것: {string.Join(", ", l.Take(20).Select(x => Cut(Clean(x), 60)))}");
        var inside = uia.CreatePropertyCondition(KIND, EDIT); var edit = n.e.FindFirst(TreeScope.TreeScope_Children, inside); // 직접 쓸 수도 있는 상자
        var h = n.hwnd; long style = h == IntPtr.Zero ? 0 : GetWindowLongPtrW(h, -16).ToInt64();
        if (Is(h, "combobox") && ((style & 0x30) == 0 || (style & 0x200) != 0)) { // 옛 상자는 펼치지 않고 고른다
            var l = new List<string>(); for (int i = 0, m = (int)Msg(h, 0x146); i < m && i < 2000; i++) { var b = new StringBuilder((int)Msg(h, 0x149, i) + 2); SendMessageTimeoutW(h, 0x148, new IntPtr(i), b, 2, 1000, out _); l.Add(b.ToString()); }
            int at = edit == null ? Best(l) : l.FindIndex(x => Key(x) == Key(want)); if (at >= 0) { Check(); Msg(h, 0x14E, at); var up = GetParent(h); int id = GetDlgCtrlID(h); foreach (int note in new[] { 9, 1 }) Msg(up, 0x111, note << 16 | id & 0xFFFF, h.ToInt64()); return; }
            if (edit == null) throw None(l);
        }
        if (edit != null) { Replace(edit, n, v, want); return; }
        var fold = Pat<IUIAutomationExpandCollapsePattern>(n.e, 10005); bool opened = false; IUIAutomationElementArray a = null; var some = uia.CreatePropertyCondition(KIND, LISTITEM);
        for (int i = 0; i < 12; i++) { a = n.e.FindAll(TreeScope.TreeScope_Descendants, some); if (a != null && a.Length > 0 || fold == null) break; if (!opened) { opened = true; Check(); fold.Expand(); } Thread.Sleep(100); }
        var names = new List<string>(); for (int i = 0; a != null && i < a.Length; i++) names.Add(a.GetElement(i).CurrentName ?? ""); int k = Best(names);
        if (k >= 0) Try(() => { Check(); Pat<IUIAutomationSelectionItemPattern>(a.GetElement(k), 10010).Select(); return true; }, () => { Check(); Pat<IUIAutomationInvokePattern>(a.GetElement(k), 10000).Invoke(); return true; });
        try { if (fold != null && (int)fold.CurrentExpandCollapseState == 1) fold.Collapse(); } catch (Exception e) { Log($"fold 0x{e.HResult:X8}"); }
        if (k < 0) throw None(names);
    }
    static long Msg(IntPtr h, uint m, long w = 0, long l = 0) => SendMessageTimeoutW(h, m, new IntPtr(w), new IntPtr(l), 2, 1500, out var r) == IntPtr.Zero ? 0 : r.ToInt64();

    // ── 키보드와 마우스 ──
    static readonly Dictionary<string, int> KEYS = new Dictionary<string, int> { ["enter"] = 13, ["esc"] = 27, ["tab"] = 9, ["space"] = 32, ["backspace"] = 8, ["delete"] = 46, ["up"] = 38, ["down"] = 40, ["left"] = 37, ["right"] = 39, ["home"] = 36, ["end"] = 35, ["pageup"] = 33, ["pagedown"] = 34 };
    static readonly Dictionary<string, int> MODS = new Dictionary<string, int> { ["ctrl"] = 17, ["cmd"] = 17, ["alt"] = 18, ["shift"] = 16, ["win"] = 91 }; // 맥의 cmd+s는 윈도우의 ctrl+s다
    static INPUT K(int vk, bool up) => new INPUT { type = 1, vk = (ushort)vk, scan = (ushort)MapVirtualKeyW((uint)vk, 0), kflags = (up ? 2u : 0) | (vk >= 33 && vk <= 40 || vk == 46 || vk == 91 ? 1u : 0) };
    static void Send(params INPUT[] a) { Check(); if (SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT))) != a.Length) throw new Say("누르지 못했습니다."); }
    /** 글쇠가 아니라 글자를 바로 보낸다. 한/영 상태와 상관없이 한글이 그대로 들어간다. 줄은 Shift+Enter로 바꾼다. 채팅 칸에서 Enter는 보내기라, 여쭙지도 않은 말이 첫 줄에서 나가 버린다 */
    static void Write(string s) {
        var l = new List<INPUT>(); var at = GetForegroundWindow(); void Go() { if (l.Count == 0) return; if (GetForegroundWindow() != at) throw new Say("쓰는 사이에 다른 창이 떠서 멈췄습니다. 화면을 다시 읽으세요."); Send(l.ToArray()); l.Clear(); Thread.Sleep(15); }
        foreach (char c in s) { if (c == '\n') l.AddRange(new[] { K(16, false), K(13, false), K(13, true), K(16, true) }); else { l.Add(new INPUT { type = 1, scan = c, kflags = 4 }); l.Add(new INPUT { type = 1, scan = c, kflags = 6 }); } if (l.Count >= 100) Go(); }
        Go();
    }
    static object Key(string keys) {
        var mods = new List<int>(); int key = 0;
        foreach (var x in keys.ToLowerInvariant().Split('+').Select(x => x.Trim())) {
            if (MODS.TryGetValue(x, out int m)) mods.Add(m); else if (key != 0) throw new Say("키는 한 번에 하나만 누를 수 있습니다."); else if (KEYS.TryGetValue(x, out key)) { }
            else if (x.Length == 1 && (x[0] >= 'a' && x[0] <= 'z' || x[0] >= '0' && x[0] <= '9')) key = char.ToUpperInvariant(x[0]); else if (Regex.IsMatch(x, "^f([1-9]|1[0-2])$")) key = 111 + int.Parse(x.Substring(1)); else throw new Say("모르는 키입니다.");
        }
        var h = Target(); job.on = About(h);
        if (mods.Contains(91)) { var f = GetForegroundWindow(); if (f != IntPtr.Zero && Above(f)) throw new Say(HIGH); } // 윈도우 키가 든 것은 어느 창이 앞에 있든 윈도우가 받는다
        else { if (h == IntPtr.Zero) throw new Say("열려 있는 창이 없습니다."); if (Above(h)) throw new Say(HIGH); if (!Alive(h)) throw new Say(MUTE); if (!Front(h)) throw new Say("그 프로그램을 앞으로 가져오지 못했습니다."); }
        var a = mods.Select(m => K(m, false)).ToList(); if (key != 0) { a.Add(K(key, false)); a.Add(K(key, true)); } mods.Reverse(); a.AddRange(mods.Select(m => K(m, true))); if (a.Count > 0) Send(a.ToArray());
        return After(false);
    }
    /** 마우스로 누르고 제자리로 돌린다. 다른 창이 그 자리를 덮고 있으면 누르지 않는다 */
    static void Click(IntPtr h, Point p, bool twice) => Mouse(h, p, () => {
        bool swap = GetSystemMetrics(23) != 0; var a = new[] { new INPUT { type = 0, mflags = swap ? 8u : 2u }, new INPUT { type = 0, mflags = swap ? 16u : 4u } }; Send(a); if (twice) { Thread.Sleep(60); Send(a); }
    });
    static void Mouse(IntPtr h, Point p, Action go) {
        if (!Front(h)) throw new Say("그 프로그램을 앞으로 가져오지 못했습니다."); var at = WindowFromPoint(p); if (GetAncestor(at, 2) != h && !Under(GetAncestor(at, 2), h) && Tid(at) != Tid(h)) throw new Say("다른 창이 가리고 있어 누르지 못했습니다.");
        GetCursorPos(out var was); Check(); SetCursorPos(p.X, p.Y); Thread.Sleep(40); try { go(); Thread.Sleep(100); } finally { SetCursorPos(was.X, was.Y); }
    }
    static object Scroll(string dir, int on) {
        int side = dir == "left" ? 0 : dir == "right" ? 3 : 2, tall = dir == "up" ? 0 : dir == "down" ? 3 : 2; if (side == 2 && tall == 2) throw new Say("어느 쪽으로 넘길지 알 수 없습니다.");
        var v = view; if (v == null || v.h != Target()) { if (on > 0) throw new Say(GONE); v = Read(); if (v.busy) throw new Say(SOON); } if (v.h == IntPtr.Zero) throw new Say("열려 있는 창이 없습니다."); if (v.locked) throw new Say(HIGH); if (!Alive(v.h)) throw new Say(MUTE); job.on = v;
        var n = on > 0 ? Get(on) : v.nodes.Where(x => x.scroll).OrderByDescending(x => (long)x.r.Width * x.r.Height).FirstOrDefault();
        if (n == null || !Try(() => { var e = n.e; for (int i = 0; e != null && i < 8; i++) { if (Pat<IUIAutomationScrollPattern>(e, 10004) is IUIAutomationScrollPattern s && (side == 2 ? s.CurrentVerticallyScrollable : s.CurrentHorizontallyScrollable) != 0) { Check(); s.Scroll((ScrollAmount)side, (ScrollAmount)tall); return true; } e = uia.ControlViewWalker.GetParentElement(e); } return false; })) {
            var r = n?.r ?? v.box; r.Intersect(Box(v.h)); // 넘기는 명령이 없는 프로그램은 바퀴를 돌린다
            Mouse(v.h, new Point(r.X + r.Width / 2, r.Y + r.Height / 2), () => Send(new INPUT { type = 0, mflags = side == 2 ? 0x800u : 0x1000u, data = (dir == "down" || dir == "left" ? -1 : 1) * 480 }));
        }
        return After(false);
    }
    /** 앞으로 가져오기. 윈도우는 뒤에 있는 프로그램이 앞으로 나서는 것을 막으므로, 길을 하나씩 써 보고 정말 앞에 왔는지 확인한다.
        관리자 권한 창이 앞에 있으면 여기서는 어느 길도 통하지 않는다. 그때는 부르는 단축키를 받은 앱만 스스로 나설 수 있다(세 윈도우에서 재 보았다) */
    static bool Front(IntPtr h) {
        if (!IsWindow(h)) return false; if (IsIconic(h)) { ShowWindowAsync(h, 9); for (int i = 0; i < 20 && IsIconic(h); i++) Thread.Sleep(25); }
        if (!IsWindowEnabled(h)) { var p = GetWindow(h, 6); if (p != IntPtr.Zero && IsWindowVisible(p)) h = p; }
        for (int way = 0; way < 4; way++) {
            if (Ahead(h)) return true; Check(false);
            if (way == 1) Claim();
            if (way == 2) SendInput(1, new[] { K(18, false) }, Marshal.SizeOf(typeof(INPUT))); // Alt를 누르고 있는 동안은 막지 않는다
            if (way == 3) { if (Class(GetForegroundWindow()) != "Windows.UI.Core.CoreWindow") break; SendInput(2, new[] { K(27, false), K(27, true) }, Marshal.SizeOf(typeof(INPUT))); Thread.Sleep(250); } // 시작 메뉴와 찾기 창은 열려 있는 동안 자리를 내주지 않는다. Esc로 닫고 다시 한다
            SetWindowPos(h, IntPtr.Zero, 0, 0, 0, 0, 0x4013); SetForegroundWindow(h); if (way == 2) SendInput(1, new[] { K(18, true) }, Marshal.SizeOf(typeof(INPUT)));
            for (int i = 0; i < 12 && !Ahead(h); i++) Thread.Sleep(20);
        }
        return Ahead(h);
    }
    static bool Ahead(IntPtr h) { var f = GetForegroundWindow(); return f == h || f != IntPtr.Zero && Under(f, h); }

    static object Open() {
        var top = Target(); var l = Tops().Where(h => Plain(h, true) && Whole(h) == h).ToList(); if (top != IntPtr.Zero) { l.Remove(top); l.Insert(0, top); }
        return l.Select(h => { App(h, out var app, out var title); return new D { ["wid"] = h.ToInt64(), ["title"] = title, ["window"] = Title(h), ["app"] = app, ["front"] = h == top }; }).ToList();
    }
    static object Go(IntPtr h, bool quiet) {
        if (!IsWindow(h) || !IsWindowVisible(h)) throw new Say("그 창은 이미 닫혔습니다."); job.on = About(h); if (!Front(h)) throw new Say("그 창을 앞으로 가져오지 못했습니다."); Check();
        return quiet ? true : After(false, h); // 멈춘 창 앞에 윈도우가 세우는 가짜 창이 뒤늦게 자리를 빼앗기도 한다. 읽는 동안에도 앞에 있는지 본다
    }

    // ── 켜져 있는 화면 낭독기의 목소리로 말하기. 초점은 그대로 둔다 ──
    static readonly bool nvda = LoadLibraryW(AppDomain.CurrentDomain.BaseDirectory + "nvdaControllerClient.dll") != IntPtr.Zero; // 옆에 없으면 조용히 넘어간다
    /** 말해 준 낭독기의 이름. 없거나 2초 안에 말하지 못하면 null */
    static string Speak(string text) {
        // 낭독기가 떠 있을 때만 부른다. 꺼져 있을 때 부르면 윈도우가 그 낭독기를 켜 버린다
        bool On(string exe) { int me = Process.GetCurrentProcess().SessionId; if (!Process.GetProcessesByName(exe).Any(p => p.SessionId == me)) return false; Check(false); return true; }
        object Com(string id, string what, params object[] a) { var t = System.Type.GetTypeFromProgID(id, true); return t.InvokeMember(what, BindingFlags.InvokeMethod, null, Activator.CreateInstance(t), a); }
        var ways = new (string, Func<bool>)[] {
            ("nvda", () => { if (!nvda || nvdaController_testIfRunning() != 0) return false; Check(false); return nvdaController_speakText(text) == 0; }),
            ("sense", () => { if (!On("xvsrd")) return false; Com("SenseReader.Application", "Speak", text); return true; }),
            ("jaws", () => On("jfw") && Com("FreedomSci.JawsApi", "SayString", text, false) as bool? != false),
        };
        string by = null; var mine = job; var w = new Thread(() => { job = mine; foreach (var (name, say) in ways) try { if (say()) { by = name; return; } } catch (Exception e) { Log($"say {name} 0x{e.HResult:X8}"); } }) { IsBackground = true };
        w.SetApartmentState(ApartmentState.STA); w.Start(); return w.Join(2000) ? by : null;
    }
    delegate int Reached([MarshalAs(UnmanagedType.LPWStr)] string mark); [ThreadStatic] static Action reached; static readonly Reached onMark = _ => { reached?.Invoke(); return 0; }; // 표시를 세우고 기다리는 바로 그 실에서 불린다
    /** 엔브이디에이가 하던 말을 마칠 때까지 기다린다. 줄 끝에 소리 없는 표시를 세워 두면, 앞의 말이 다 끝나 차례가 왔을 때 알려 준다. 엔브이디에이가 없거나, 2024.1보다 옛 판이거나, ms가 지나면 false.
        돌아오는 것만 기다리면 안 된다. 소리가 없는 말은 엔브이디에이가 끝을 볼 채비를 하기도 전에 끝나 버려, 부탁이 돌아오지 않을 때가 있다 */
    static bool Quiet(int ms) {
        try { if (!nvda || nvdaController_getProcessId(out _) != 0) return false; nvdaController_setOnSsmlMarkReachedCallback(onMark); } catch (EntryPointNotFoundException) { return false; }
        var t = Stopwatch.StartNew(); var back = new BlockingCollection<int>(); int more = 20; long next = 700; // 화면에 뜬 글이 엔브이디에이에 닿기까지 조금 걸린다. 너무 일찍 세우면 그 글보다 앞에 선다
        void Stand() => new Thread(() => { reached = () => back.Add(0); back.Add(nvdaController_speakSsml("<speak><mark name='a'/><break time='50ms'/></speak>", -1, 0, false)); }) { IsBackground = true }.Start();
        string Sign() { var i = new LASTINPUTINFO { size = 8 }; GetLastInputInfo(ref i); return $"{i.time} {GetForegroundWindow()}"; }
        bool old = true; try { old = nvdaController_isSpeaking(out _) != 0; } catch (EntryPointNotFoundException) { }
        for (var sign = Sign(); t.ElapsedMilliseconds < ms;) {
            if (t.ElapsedMilliseconds >= next) { next = long.MaxValue; Stand(); }
            if (back.TryTake(out int r, 50)) { if (r == 0 || r == 1223) return true; Log($"quiet {r}"); return false; } // 1223은 쓰는 분이 말을 끊은 것
            if (old && Sign() != sign) { // 2026.2보다 옛 판은 차례가 오기 전에 말이 끊기면 영영 돌아오지 않는다. 키를 눌렀거나 창이 바뀌었으면 하나 더 세운다. 시프트는 말을 잠깐 멈추는 키라 뺀다. 그때 세우면 멈춰 둔 말이 지워진다
                sign = Sign(); if ((GetAsyncKeyState(16) & 0x8001) == 0 && more-- > 0) next = Math.Max(700, t.ElapsedMilliseconds + 200);
            }
        }
        return false;
    }

    // ── 이름표가 없는 화면: 찍어서 이 컴퓨터 안에서 글자를 읽고, 그 자리를 누른다 ──
    static OcrEngine eyes; static volatile bool korean;
    static OcrEngine Eyes() {
        if (eyes == null || !korean) try { var ko = OcrEngine.AvailableRecognizerLanguages.FirstOrDefault(l => l.LanguageTag.StartsWith("ko")); eyes = ko != null ? OcrEngine.TryCreateFromLanguage(ko) : OcrEngine.TryCreateFromUserProfileLanguages(); korean = ko != null && eyes != null; } catch (Exception e) { Log($"ocr 0x{e.HResult:X8}"); }
        return eyes;
    }
    sealed class Line { public string t; public Rectangle r; }
    /** 작은 글씨는 키워서 읽어야 한글을 덜 틀린다 */
    static List<Line> Lines(Bitmap b, float scale) {
        var eng = Eyes(); if (eng == null) throw new Say("이 컴퓨터에는 화면의 글자를 읽는 기능이 없습니다.");
        double k = Math.Min(Math.Max(1, Math.Min(3, 2 / scale)), (double)OcrEngine.MaxImageDimension / Math.Max(b.Width, b.Height)); var l = new List<Line>();
        using (var big = Fit(b, k)) {
            var d = big.LockBits(new Rectangle(0, 0, big.Width, big.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb); var px = new byte[d.Stride * d.Height]; Marshal.Copy(d.Scan0, px, 0, px.Length); big.UnlockBits(d);
            using (var s = SoftwareBitmap.CreateCopyFromBuffer(px.AsBuffer(), BitmapPixelFormat.Bgra8, big.Width, big.Height, BitmapAlphaMode.Ignore))
                foreach (var x in eng.RecognizeAsync(s).AsTask().Result.Lines) { var r = Rectangle.Empty; foreach (var w in x.Words) { var q = w.BoundingRect; var one = Rectangle.FromLTRB((int)(q.Left / k), (int)(q.Top / k), (int)Math.Ceiling(q.Right / k), (int)Math.Ceiling(q.Bottom / k)); r = r.IsEmpty ? one : Rectangle.Union(r, one); } string t = Clean(x.Text); if (t != "") l.Add(new Line { t = t, r = r }); }
        }
        return l;
    }
    static Bitmap Fit(Bitmap b, double k) { var o = new Bitmap(Math.Max(1, (int)(b.Width * k)), Math.Max(1, (int)(b.Height * k)), PixelFormat.Format32bppRgb); using (var g = Graphics.FromImage(o)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.DrawImage(b, new Rectangle(0, 0, o.Width, o.Height), new Rectangle(0, 0, b.Width, b.Height), GraphicsUnit.Pixel); } return o; }
    /** 창 그림. 다른 창에 가려 있어도 그 창만 찍힌다. 띄운 메뉴와 목록은 그 위에 얹는다 */
    static Bitmap Shot(IntPtr h) {
        var b = Print(h, out var box); if (Blank(b) && Clear(h, box)) using (var g = Graphics.FromImage(b)) g.CopyFromScreen(box.Location, System.Drawing.Point.Empty, box.Size); // 덮은 창이 없을 때만 화면에서 베낀다. 남의 창이 찍히면 안 된다
        if (Blank(b)) { b.Dispose(); throw new Say("이 프로그램이 화면 찍기를 막아 두었습니다."); }
        using (var g = Graphics.FromImage(b)) foreach (var p in Popups(h).AsEnumerable().Reverse()) using (var s = Print(p, out var at)) if (!Blank(s)) g.DrawImage(s, at.X - box.X, at.Y - box.Y, at.Width, at.Height);
        return b;
    }
    static Bitmap Print(IntPtr h, out Rectangle box) {
        GetWindowRect(h, out var w); box = Box(h); if (box.Width < 1 || box.Height < 1) throw new Say(GONE); var o = new Bitmap(box.Width, box.Height, PixelFormat.Format32bppRgb);
        var mine = SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(h)); GetWindowRect(h, out var own); SetThreadDpiAwarenessContext(mine); // 화면 배율을 모르는 옛 프로그램은 늘리기 전의 크기로 찍힌다. 보이는 크기로 늘려 둔다
        using (var all = new Bitmap(Math.Max(1, own.R - own.L), Math.Max(1, own.B - own.T), PixelFormat.Format32bppRgb)) { using (var g = Graphics.FromImage(all)) { var dc = g.GetHdc(); try { PrintWindow(h, dc, 2); } finally { g.ReleaseHdc(dc); } } using (var g = Graphics.FromImage(o)) g.DrawImage(all, w.L - box.X, w.T - box.Y, w.R - w.L, w.B - w.T); }
        return o;
    }
    static bool Blank(Bitmap b) { int c = b.GetPixel(0, 0).ToArgb(); for (int i = 0; i < 48; i++) for (int j = 0; j < 48; j++) if (b.GetPixel(i * b.Width / 48, j * b.Height / 48).ToArgb() != c) return false; return true; }
    static bool Clear(IntPtr h, Rectangle r) { for (int i = 1; i < 8; i++) for (int j = 1; j < 8; j++) if (GetAncestor(WindowFromPoint(new Point(r.X + r.Width * i / 8, r.Y + r.Height * j / 8)), 2) != h) return false; return true; }
    static string Jpeg(Bitmap b) {
        double k = Math.Min(1, 1280.0 / Math.Max(b.Width, b.Height)); using (var s = k < 1 ? Fit(b, k) : new Bitmap(b)) using (var m = new MemoryStream()) using (var q = new EncoderParameters(1)) { q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 80L); s.Save(m, ImageCodecInfo.GetImageEncoders().First(x => x.MimeType == "image/jpeg"), q); return Convert.ToBase64String(m.ToArray()); }
    }

    static View See() {
        var v = Read(); if (v.h == IntPtr.Zero || v.locked || v.busy) return v;
        using (var b = Shot(v.h)) {
            // 이미 이름으로 읽은 자리의 글자는 되풀이하지 않는다. 비밀번호 칸의 글자는 크기와 상관없이 뺀다
            var known = v.nodes.Where((n, i) => n.pass || n.multi || (string)v.items[i]["label"] != "" && n.role != "목록" && (long)n.r.Width * n.r.Height < (long)b.Width * b.Height / 3).Select(n => { var r = n.r; r.Offset(-v.box.X, -v.box.Y); return r; }).ToList();
            foreach (var l in Lines(b, Scale(v.h))) {
                int x = l.r.X + l.r.Width / 2, y = l.r.Y + l.r.Height / 2; if (known.Any(r => r.Contains(x, y)) || v.items.Count >= 400) continue; var at = l.r; at.Offset(v.box.X, v.box.Y);
                v.items.Add(new D { ["id"] = 0, ["role"] = "이미지 글자", ["label"] = Cut(l.t), ["tap"] = true, ["x"] = x * 100 / b.Width, ["y"] = y * 100 / b.Height }); v.nodes.Add(new Node { role = "이미지 글자", name = l.t, r = at, spot = true, tap = true });
            }
        }
        v.seen = true; return Keep(v);
    }
    /** 비밀번호 칸이 하나라도 있는 창인지. 화면 밖에 있어도, 알아낼 수 없어도 그림을 주지 않는다 */
    static bool Secret(View v) => v.nodes.Any(n => n.pass) || Popups(v.h).Concat(new[] { v.h, Page(v.h) }).Any(h => h != IntPtr.Zero && uia.ElementFromHandle(h).FindFirst(TreeScope.TreeScope_Subtree, uia.CreatePropertyCondition(SECRET, true)) != null);
    static View Snap(out D o) {
        var v = Scan(); if (v.h == IntPtr.Zero) throw new Say("열려 있는 창이 없습니다."); if (v.locked) throw new Say(HIGH); if (v.busy) throw new Say(SOON); /* 비밀번호 칸이 있는지 아직 모른다 */ lock (gate) if (job == turn) shown = v.h; // 번호표는 그대로 둔다. 그림을 주는 사이에 번호가 달라지면 딴 것을 누르게 된다
        o = new D { ["title"] = v.title, ["app"] = v.app }; if (Secret(v)) o["password"] = true; return v;
    }
    /** AI에게 보일 창 그림과, 가려야 할 글자의 자리. 보낼지와 무엇을 가릴지는 두뇌가 정한다 */
    static object Picture() {
        var v = Snap(out var o); if (o.ContainsKey("password")) return o;
        using (var b = Shot(v.h)) { double w = b.Width, h = b.Height; o["lines"] = Lines(b, Scale(v.h)).Select(l => new D { ["t"] = l.t, ["x"] = Math.Round(l.r.X / w, 4), ["y"] = Math.Round(l.r.Y / h, 4), ["w"] = Math.Round(l.r.Width / w, 4), ["h"] = Math.Round(l.r.Height / h, 4) }).ToList(); o["image"] = Jpeg(b); }
        return o;
    }
    /** 창 안에서 가장 큰 그림 하나, 없으면 창 전체. 창을 거의 덮는 것은 바탕 그림일 수 있어 창 전체로 친다 */
    static object Photo(bool whole) {
        var v = Snap(out var o); if (o.ContainsKey("password")) return o; var best = Rectangle.Empty;
        if (!whole) {
            var a = uia.ElementFromHandle(v.h).FindAll(TreeScope.TreeScope_Descendants, uia.CreateAndCondition(uia.CreatePropertyCondition(KIND, IMAGE), uia.CreatePropertyCondition(HIDDEN, false)));
            for (int i = 0; a != null && i < a.Length && i < 300; i++) { var q = a.GetElement(i).CurrentBoundingRectangle; var r = Rectangle.FromLTRB(q.left, q.top, q.right, q.bottom); r.Intersect(v.box); long s = (long)r.Width * r.Height; if (r.Width >= v.box.Width / 5 && r.Height >= v.box.Height * 8 / 100 && s < (long)v.box.Width * v.box.Height * 85 / 100 && s > (long)best.Width * best.Height) best = r; }
        }
        using (var b = Shot(v.h)) { best.Offset(-v.box.X, -v.box.Y); best.Intersect(new Rectangle(0, 0, b.Width, b.Height)); o["whole"] = best.Width < 1; if (best.Width < 1) o["image"] = Jpeg(b); else using (var c = b.Clone(best, b.PixelFormat)) o["image"] = Jpeg(c); }
        return o;
    }
    /** 그림에서 본 자리를 누른다. 0에서 100까지 */
    static object Point(double x, double y) {
        var h = Target(); if (h == IntPtr.Zero) throw new Say("열려 있는 창이 없습니다."); if (shown != IntPtr.Zero && shown != h) throw new Say(GONE); if (Above(h)) throw new Say(HIGH); if (!Alive(h)) throw new Say(MUTE); job.on = About(h); var b = Box(h);
        Click(h, new Point(b.X + (int)(b.Width * Math.Max(0, Math.Min(99.5, x)) / 100), b.Y + (int)(b.Height * Math.Max(0, Math.Min(99.5, y)) / 100)), false); return After(true);
    }

    // ── 윈도우 함수 ──
    struct RECT { public int L, T, R, B; }
    struct GUI { public int size, flags; public IntPtr active, focus, capture, menu, move, caret; public RECT at; }
    [StructLayout(LayoutKind.Explicit, Size = 40)] struct INPUT {
        [FieldOffset(0)] public uint type; [FieldOffset(8)] public int dx; [FieldOffset(12)] public int dy; [FieldOffset(16)] public int data; [FieldOffset(20)] public uint mflags; [FieldOffset(24)] public uint mtime; [FieldOffset(32)] public IntPtr mextra;
        [FieldOffset(8)] public ushort vk; [FieldOffset(10)] public ushort scan; [FieldOffset(12)] public uint kflags; [FieldOffset(16)] public uint ktime; [FieldOffset(24)] public IntPtr kextra;
    }
    delegate bool Each(IntPtr h, IntPtr l);
    [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
    [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
    [DllImport("user32")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
    [DllImport("user32")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32")] static extern bool EnumWindows(Each f, IntPtr l);
    [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, Each f, IntPtr l);
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint how);
    [DllImport("user32")] static extern IntPtr HungWindowFromGhostWindow(IntPtr h);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern uint RealGetWindowClassW(IntPtr h, StringBuilder s, uint n);
    [DllImport("user32")] static extern bool GetClientRect(IntPtr h, out RECT r);
    [DllImport("user32")] static extern bool ShowWindowAsync(IntPtr h, int how);
    [DllImport("user32")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] static extern bool IsHungAppWindow(IntPtr h);
    [DllImport("user32")] static extern IntPtr GetWindow(IntPtr h, uint how);
    [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr h, uint how);
    [DllImport("user32")] static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowExW(IntPtr h, IntPtr after, string cls, string name);
    [DllImport("user32")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32")] static extern int GetDlgCtrlID(IntPtr h);
    [DllImport("user32")] static extern bool IsChild(IntPtr up, IntPtr h);
    [DllImport("user32")] static extern bool GetGUIThreadInfo(uint tid, ref GUI g);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32")] static extern IntPtr GetWindowLongPtrW(IntPtr h, int i);
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32")] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint how, uint ms, out IntPtr r);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, string l, uint how, uint ms, out IntPtr r);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, StringBuilder l, uint how, uint ms, out IntPtr r);
    [DllImport("user32")] static extern uint SendInput(uint n, INPUT[] a, int size);
    [DllImport("user32")] static extern uint MapVirtualKeyW(uint c, uint t);
    [DllImport("user32")] static extern bool GetCursorPos(out Point p);
    [DllImport("user32")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32")] static extern int GetSystemMetrics(int i);
    [DllImport("user32")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint how);
    [DllImport("user32")] static extern IntPtr OpenInputDesktop(uint f, bool inherit, uint access);
    [DllImport("user32")] static extern bool CloseDesktop(IntPtr d);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
    [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32")] static extern bool TerminateProcess(IntPtr p, uint code);
    [DllImport("kernel32")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(IntPtr p, uint f, StringBuilder s, ref int n);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern int GetApplicationUserModelId(IntPtr p, ref int n, StringBuilder s);
    [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr t);
    [DllImport("advapi32")] static extern bool GetTokenInformation(IntPtr t, int what, IntPtr b, int n, out int need);
    [DllImport("advapi32")] static extern IntPtr GetSidSubAuthority(IntPtr sid, uint n);
    [DllImport("advapi32")] static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);
    [DllImport("wtsapi32", CharSet = CharSet.Unicode)] static extern bool WTSQuerySessionInformationW(IntPtr s, int id, int what, out IntPtr b, out int n);
    [DllImport("wtsapi32")] static extern void WTSFreeMemory(IntPtr p);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryW(string path);
    [DllImport("nvdaControllerClient")] static extern int nvdaController_testIfRunning();
    [DllImport("nvdaControllerClient", CharSet = CharSet.Unicode)] static extern int nvdaController_speakText(string s);
    [DllImport("nvdaControllerClient", CharSet = CharSet.Unicode)] static extern int nvdaController_speakSsml(string s, int symbols, int priority, [MarshalAs(UnmanagedType.I1)] bool later); // 2024.1부터
    [DllImport("nvdaControllerClient")] static extern int nvdaController_setOnSsmlMarkReachedCallback(Reached f);
    [DllImport("nvdaControllerClient")] static extern int nvdaController_getProcessId(out uint pid); // 2024.1부터
    [DllImport("nvdaControllerClient")] static extern int nvdaController_isSpeaking(out byte on); // 2026.3부터
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public int size; public uint time; }
    [DllImport("user32")] static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
    [DllImport("user32")] static extern short GetAsyncKeyState(int k);
}
