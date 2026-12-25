// 까닭을 찾는 동안만 쓰는 것. 다 쓰면 지운다
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Runtime.InteropServices.WindowsRuntime; using System.Text; using System.Threading; using System.Windows.Forms;
using UIA; using Windows.Graphics.Imaging; using Windows.Media.Ocr;
static class Probe {
    [STAThread] static void Main(string[] a) {
        SetProcessDpiAwarenessContext(new IntPtr(-4)); Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true });
        switch (a[0]) { case "win": Win(); break; case "wpf": Wpf(); break; case "read": Console.WriteLine(Read(New(), new IntPtr(long.Parse(a[1])))); break; case "block": Block(); break; case "front": Front(); break; case "ocr": Ocr(); break; case "desk": Desk(); break; case "try": Try(int.Parse(a[1]), new IntPtr(long.Parse(a[2]))); break; case "draw": Draw(); break; case "native": Native(); break; }
    }
    static void P(string s) { Console.WriteLine(s); Console.Out.Flush(); }
    static IUIAutomation2 New() { IUIAutomation2 u = new CUIAutomation8(); u.ConnectionTimeout = 2000; u.TransactionTimeout = 2500; return u; }
    static string Read(IUIAutomation2 u, IntPtr h) { var t = Stopwatch.StartNew(); try { var e = u.ElementFromHandle(h); var l = new List<string>(); for (var c = u.ControlViewWalker.GetFirstChildElement(e); c != null; c = u.ControlViewWalker.GetNextSiblingElement(c)) l.Add(c.CurrentName); return $"{t.ElapsedMilliseconds}ms {string.Join("/", l)}"; } catch (Exception x) { return $"{t.ElapsedMilliseconds}ms 안 됨 0x{x.HResult:X8}"; } }

    // 여러 가지가 상자를 띄우는 창
    static void Win() {
        Application.EnableVisualStyles(); var f = new Form { Text = "막힘 시험", ClientSize = new Size(700, 420), StartPosition = FormStartPosition.Manual, Location = new Point(80, 60) }; void Box(object s, EventArgs e) => MessageBox.Show(f, "상자의 글", "상자");
        var menu = new MenuStrip(); var file = new ToolStripMenuItem("차림"); file.DropDownItems.Add("인쇄", null, Box); menu.Items.Add(file); f.MainMenuStrip = menu; var bar = new ToolStrip(); bar.Items.Add(new ToolStripButton("도구", null, Box)); f.Controls.Add(bar); f.Controls.Add(menu);
        var b = new Button { Text = "단추", Bounds = new Rectangle(20, 70, 100, 28) }; b.Click += Box; f.Controls.Add(b); var k = new LinkLabel { Text = "이음", Bounds = new Rectangle(140, 74, 100, 24) }; k.LinkClicked += (s, e) => Box(s, e); f.Controls.Add(k);
        var k2 = new LinkLabel { Text = "앞말 하나 둘 뒷말", Bounds = new Rectangle(260, 74, 200, 24) }; k2.Links.Clear(); k2.Links.Add(3, 2); k2.Links.Add(6, 1); f.Controls.Add(k2);
        var l = new ListView { View = View.Details, Bounds = new Rectangle(20, 110, 200, 100), FullRowSelect = true }; l.Columns.Add("이름", 120); l.Items.Add("줄 하나"); l.ItemActivate += Box; f.Controls.Add(l); var c = new CheckBox { Text = "확인칸", Bounds = new Rectangle(480, 70, 100, 24) }; c.CheckedChanged += Box; f.Controls.Add(c);
        var g = new DataGridView { Bounds = new Rectangle(240, 110, 430, 130), AllowUserToAddRows = false }; g.Columns.Add("n", "이름"); g.Columns.Add("m", "금액"); g.Rows.Add("김손님", "12,000"); g.Rows.Add("이손님", "3,500"); f.Controls.Add(g);
        var ck = new CheckedListBox { Bounds = new Rectangle(20, 220, 200, 80) }; ck.Items.Add("우유", true); ck.Items.Add("달걀"); f.Controls.Add(ck); f.Controls.Add(new DateTimePicker { Bounds = new Rectangle(20, 310, 200, 24), AccessibleName = "날짜" }); f.Controls.Add(new RichTextBox { Text = "꾸민 글 첫 줄\n둘째 줄", AccessibleName = "꾸민 글", Bounds = new Rectangle(240, 250, 200, 80) });
        var tb = new TabControl { Bounds = new Rectangle(460, 250, 210, 80) }; tb.TabPages.Add("하나"); tb.TabPages.Add("둘"); f.Controls.Add(tb); f.Controls.Add(new Label { Text = "이름표", Bounds = new Rectangle(20, 350, 80, 20) }); f.Controls.Add(new DomainUpDown { AccessibleName = "고르개", Bounds = new Rectangle(110, 348, 100, 24) }); f.Controls.Add(new MaskedTextBox { AccessibleName = "전화", Mask = "000-0000-0000", Bounds = new Rectangle(240, 348, 120, 24) });
        f.Shown += (s, e) => P(f.Handle.ToInt64().ToString()); Application.Run(f);
    }
    static void Wpf() {
        var p = new System.Windows.Controls.StackPanel(); var w = new System.Windows.Window { Title = "막힘 시험", Width = 400, Height = 300, Left = 80, Top = 60, Content = p, WindowStartupLocation = System.Windows.WindowStartupLocation.Manual }; void Box(object s, EventArgs e) => System.Windows.MessageBox.Show(w, "상자의 글", "상자");
        var t = new System.Windows.Controls.TextBlock(); var k = new System.Windows.Documents.Hyperlink(new System.Windows.Documents.Run("이음")) { NavigateUri = new Uri("http://localhost/") }; k.Click += (s, e) => Box(s, e); t.Inlines.Add("앞말 "); t.Inlines.Add(k); p.Children.Add(t); var b = new System.Windows.Controls.Button { Content = "단추" }; b.Click += (s, e) => Box(s, e); p.Children.Add(b); var mn = new System.Windows.Controls.Menu(); var mi = new System.Windows.Controls.MenuItem { Header = "차림" }; var leaf = new System.Windows.Controls.MenuItem { Header = "인쇄" }; leaf.Click += (s, e) => Box(s, e); mi.Items.Add(leaf); mn.Items.Add(mi); p.Children.Add(mn); var c = new System.Windows.Controls.CheckBox { Content = "확인칸" }; c.Click += (s, e) => Box(s, e); p.Children.Add(c);
        w.Loaded += (s, e) => P(new System.Windows.Interop.WindowInteropHelper(w).Handle.ToInt64().ToString()); new System.Windows.Application().Run(w);
    }
    static Process Go(string exe, string args, out IntPtr h) { var p = Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardInput = true, StandardOutputEncoding = Encoding.UTF8 }); var s = p.StandardOutput.ReadLine() ?? "0"; var m = System.Text.RegularExpressions.Regex.Match(s, @"\d+"); h = new IntPtr(long.Parse(m.Value)); Thread.Sleep(500); return p; }
    static readonly string me = Process.GetCurrentProcess().MainModule.FileName, app = Path.Combine(Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName), "hands-app.exe");
    static IUIAutomationElement Find(IUIAutomation2 u, IUIAutomationElement root, string name, int not = 50020) { var a = root.FindAll(TreeScope.TreeScope_Descendants, u.CreatePropertyCondition(30005, name)); for (int i = a.Length - 1; i >= 0; i--) { var e = a.GetElement(i); if (e.CurrentControlType != not) return e; } return null; }

    static void Block() {
        foreach (var win in new[] { "win", "wpf" }) foreach (var name in win == "win" ? new[] { "단추", "도구", "이음", "줄 하나", "확인칸", "인쇄" } : new[] { "단추", "이음", "확인칸", "인쇄" }) foreach (var how in new[] { "invoke", "acc", "mouse" }) {
            var u = New(); var p = Go(me, win, out var h); try {
                Raise(h); var root = u.ElementFromHandle(h); if (name == "인쇄") { var m = Find(u, root, "차림"); object ex = m.GetCurrentPattern(10005); ((IUIAutomationExpandCollapsePattern)ex).Expand(); Thread.Sleep(500); root = u.GetRootElement(); }
                IUIAutomationElement e = null; if (name == "인쇄") { foreach (var t in Tops().Where(x => Pid(x) == p.Id)) { e = Find(u, u.ElementFromHandle(t), name); if (e != null) break; } } else e = Find(u, root, name); if (e == null) { P($"{win} {name} {how}: 못 찾음"); continue; }
                var r = e.CurrentBoundingRectangle; var hw = (IntPtr)e.CurrentNativeWindowHandle; string info = $"{e.CurrentControlType - 50000} hwnd={hw} {e.CurrentFrameworkId}"; string back = "안 돌아옴"; var sw = Stopwatch.StartNew(); Action act;
                if (how == "invoke") { object v = e.GetCurrentPattern(10000), tg = e.GetCurrentPattern(10015); if (v is IUIAutomationInvokePattern iv) act = () => iv.Invoke(); else if (tg is IUIAutomationTogglePattern tp) act = () => tp.Toggle(); else { P($"{win} {name} {how}: 기능 없음 {info}"); continue; } }
                else if (how == "legacy") { object o = e.GetCurrentPattern(10018); if (o is IUIAutomationLegacyIAccessiblePattern lp) act = () => lp.DoDefaultAction(); else { P($"{win} {name} {how}: 기능 없음"); continue; } }
                else if (how == "acc") { object o = e.GetCurrentPattern(10018); Accessibility.IAccessible acc = null; int kid = 0; if (o is IUIAutomationLegacyIAccessiblePattern lp) { try { acc = (Accessibility.IAccessible)(object)lp.GetIAccessible(); kid = lp.CurrentChildId; } catch (Exception x) { info += " " + x.Message; } } string who = ""; try { object w0 = e.GetCurrentPropertyValue(30107); who = w0 as string ?? ""; } catch (Exception) { } info += $" 창구 {(who.Contains("MSAA") ? "옛것" : "새것")}"; if (acc == null) { P($"{win} {name} {how}: 옛 창구 없음 {info}"); continue; } act = () => acc.accDoDefaultAction(kid); }
                else if (how == "mouse") act = () => { SetCursorPos((r.left + r.right) / 2, (r.top + r.bottom) / 2); Thread.Sleep(40); SendInput(2, new[] { new INPUT { type = 0, mflags = 2 }, new INPUT { type = 0, mflags = 4 } }, 40); };
                else if (how == "msaa") act = () => { var pt = new Point((r.left + r.right) / 2, (r.top + r.bottom) / 2); int hr = AccessibleObjectFromPoint(pt, out var acc, out object ch); if (hr != 0) throw new Exception("hr " + hr); back = "이름 " + acc.get_accName(ch); acc.accDoDefaultAction(ch); };
                else { if (hw == IntPtr.Zero) continue; act = () => PostMessageW(hw, 0xF5, IntPtr.Zero, IntPtr.Zero); }
                new Thread(() => { try { act(); back = $"{sw.ElapsedMilliseconds}ms에 돌아옴"; } catch (Exception x) { back = $"오류 0x{x.HResult:X8} {x.Message.Trim()}"; } }) { IsBackground = true }.Start(); Thread.Sleep(1500);
                var d = Tops().FirstOrDefault(x => Pid(x) == p.Id && Title(x) == "상자"); if (d == IntPtr.Zero) { P($"{win} {name} {how}: 상자가 뜨지 않음 ({back}) {info}"); continue; }
                string same = Read(u, d), fresh = Read(New(), d); string other = Out(me, "read " + d.ToInt64()); P($"{win} {name} {how}: 명령 {back} | 같은 창구 {same} | 새 창구 {fresh} | 다른 프로그램 {other} | {info}");
            } catch (Exception x) { P($"{win} {name} {how}: {x.GetType().Name} 0x{x.HResult:X8} {x.Message.Trim()}"); } finally { p.Kill(); p.WaitForExit(); }
        }
    }
    static string Out(string exe, string args) { using (var p = Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false, RedirectStandardOutput = true, StandardOutputEncoding = Encoding.UTF8 })) { var s = p.StandardOutput.ReadToEnd().Trim(); p.WaitForExit(); return s; } }

    // 앞으로 가져오는 길들
    static readonly (string, Func<IntPtr, bool>)[] ways = {
        ("그냥", h => SetForegroundWindow(h)), ("빈 마우스", h => { SendInput(1, new[] { new INPUT { type = 0 } }, 40); return SetForegroundWindow(h); }),
        ("바꾸기", h => { SwitchToThisWindow(h, true); return true; }), ("초점", h => { New().ElementFromHandle(h).SetFocus(); return true; }),
        ("Alt", h => { SendInput(1, new[] { K(18, false) }, 40); bool r = SetForegroundWindow(h); SendInput(1, new[] { K(18, true) }, 40); return r; }),
        ("F22", h => { bool g = Hot(0x85); bool r = SetForegroundWindow(h); return g; }), ("누름창", h => { bool g = Tap(); bool r = SetForegroundWindow(h); return g; }),
        ("Esc+F22", h => { SendInput(2, new[] { K(27, false), K(27, true) }, 40); Thread.Sleep(250); bool g = Hot(0x85); SetForegroundWindow(h); return g; }),
    };
    static INPUT K(int vk, bool up) => new INPUT { type = 1, vk = (ushort)vk, scan = (ushort)MapVirtualKeyW((uint)vk, 0), kflags = up ? 2u : 0 };
    static bool Hot(int vk) { if (!RegisterHotKey(IntPtr.Zero, 1, 0x4000, (uint)vk)) return false; try { SendInput(2, new[] { K(vk, false), K(vk, true) }, 40); for (int i = 0; i < 30; i++) { if (PeekMessageW(out var m, IntPtr.Zero, 0x312, 0x312, 1)) return true; Thread.Sleep(10); } return false; } finally { UnregisterHotKey(IntPtr.Zero, 1); } }
    static bool Tap() {
        GetCursorPos(out var c); var w = CreateWindowExW(0x08080088, "Static", "", 0x90000100, c.X - 2, c.Y - 2, 5, 5, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); if (w == IntPtr.Zero) return false; SetLayeredWindowAttributes(w, 0, 1, 2); bool hit = false;
        try { SendInput(2, new[] { new INPUT { type = 0, mflags = 2 }, new INPUT { type = 0, mflags = 4 } }, 40); for (int i = 0; i < 30 && !hit; i++) { while (PeekMessageW(out var m, IntPtr.Zero, 0, 0, 1)) { if (m.message == 0x202) hit = true; DispatchMessageW(ref m); } Thread.Sleep(10); } return hit; } finally { DestroyWindow(w); }
    }
    static bool Raise(IntPtr h) { foreach (var (n, w) in ways) { if (GetForegroundWindow() == h) return true; w(h); Thread.Sleep(250); } return GetForegroundWindow() == h; }
    // 시도 하나. 새 프로세스라서 앞선 시도의 권한이 남지 않는다
    static void Try(int way, IntPtr h) { bool ok = ways[way].Item2(h); Thread.Sleep(300); bool now = GetForegroundWindow() == h; Thread.Sleep(700); bool still = GetForegroundWindow() == h; var f = GetForegroundWindow(); P($"{(now ? still ? "됨" : "됐다가 빼앗김" : still ? "늦게 됨" : "안 됨")} (허락 {ok}, 지금 {Title(f)}[{Class(f)}])"); }
    // 옛 프로그램의 진짜 메뉴에서 상자를 띄우는 것
    static void Native() {
        foreach (var how in new[] { "invoke", "acc", "mouse" }) { var p = Process.Start("notepad.exe"); try { IntPtr h = IntPtr.Zero; for (int i = 0; i < 40 && h == IntPtr.Zero; i++) { Thread.Sleep(200); h = Tops().FirstOrDefault(x => Class(x) == "Notepad"); } Thread.Sleep(800); if (h == IntPtr.Zero) { P("메모장 없음"); return; } Raise(h); var u = New(); var root = u.ElementFromHandle(h);
            var m = Find(u, root, "Format") ?? Find(u, root, "File"); if (m == null) { P($"옛 메뉴 {how}: 못 찾음"); continue; } object ex = m.GetCurrentPattern(10005); if (ex is IUIAutomationExpandCollapsePattern ep) ep.Expand(); else ((IUIAutomationInvokePattern)(object)m.GetCurrentPattern(10000)).Invoke(); Thread.Sleep(600);
            IUIAutomationElement e = null; foreach (var t in Tops().Where(x => Pid(x) == Pid(h))) { e = Find(u, u.ElementFromHandle(t), "Font..."); if (e != null) break; } if (e == null) { P($"옛 메뉴 {how}: Font 못 찾음, 메뉴 창 {string.Join(",", Tops().Where(x => Pid(x) == Pid(h)).Select(Class))}"); continue; }
            var r = e.CurrentBoundingRectangle; string back = "안 돌아옴"; var sw = Stopwatch.StartNew(); Action act; if (how == "invoke") { object v = e.GetCurrentPattern(10000); act = () => ((IUIAutomationInvokePattern)v).Invoke(); } else if (how == "acc") { object o = e.GetCurrentPattern(10018); var lp = (IUIAutomationLegacyIAccessiblePattern)o; var acc = (Accessibility.IAccessible)(object)lp.GetIAccessible(); if (acc == null) { P($"옛 메뉴 {how}: 옛 창구 없음"); continue; } int kid = lp.CurrentChildId; act = () => acc.accDoDefaultAction(kid); } else act = () => { SetCursorPos((r.left + r.right) / 2, (r.top + r.bottom) / 2); Thread.Sleep(40); SendInput(2, new[] { new INPUT { type = 0, mflags = 2 }, new INPUT { type = 0, mflags = 4 } }, 40); };
            new Thread(() => { try { act(); back = $"{sw.ElapsedMilliseconds}ms에 돌아옴"; } catch (Exception x) { back = $"오류 0x{x.HResult:X8}"; } }) { IsBackground = true }.Start(); Thread.Sleep(1500); var d = Tops().FirstOrDefault(x => Pid(x) == Pid(h) && Title(x) == "Font"); P($"옛 메뉴 {how}: 명령 {back} | 상자 {(d == IntPtr.Zero ? "안 뜸" : Read(u, d))}");
        } catch (Exception x) { P($"옛 메뉴 {how}: {x.GetType().Name} 0x{x.HResult:X8} {x.Message.Trim()}"); } finally { foreach (var q in Process.GetProcessesByName("notepad")) q.Kill(); Thread.Sleep(500); } }
    }
    // 그림 창을 여러 배율로 읽어 본다
    static void Draw() {
        var ko = OcrEngine.AvailableRecognizerLanguages.FirstOrDefault(l => l.LanguageTag.StartsWith("ko")); if (ko == null) { P("한국어 글자 읽기 없음"); return; } var eng = OcrEngine.TryCreateFromLanguage(ko); var p = Go(app, "drawn", out var h); Raise(h); Thread.Sleep(800); GetWindowRect(h, out var r);
        using (var b = new Bitmap(r.R - r.L, r.B - r.T, PixelFormat.Format32bppRgb)) { using (var g = Graphics.FromImage(b)) g.CopyFromScreen(r.L, r.T, 0, 0, b.Size); foreach (var gray in new[] { false, true }) foreach (double k in new[] { 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4 }) P($"{(gray ? "회" : "")}{k}배: {One(eng, b, k, gray, " / ")}"); } p.Kill();
    }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; } [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out RECT r); [DllImport("user32")] static extern bool SetCursorPos(int x, int y); [DllImport("user32")] static extern void SwitchToThisWindow(IntPtr h, bool alt);
    static void Front() {
        var a = Go(app, "plain 가", out var A); int no = -1;
        foreach (var when in new[] { "보통 창", "막 멈춘 창", "멈춘 지 오래된 창", "펼친 메뉴", "시작 메뉴", "관리자 창" }) foreach (var (n, w) in ways) { no = Array.FindIndex(ways, z => z.Item1 == n);
            Process x = null; IntPtr X = IntPtr.Zero; string was; try {
                if (when == "보통 창") x = Go(app, "plain 나", out X); else if (when.Contains("멈춘")) { x = Go(app, "hang", out X); Raise(X); Thread.Sleep(when[0] == '막' ? 1500 : 8000); } else if (when == "펼친 메뉴") { x = Go(me, "win", out X); Raise(X); SendInput(2, new[] { K(18, false), K(18, true) }, 40); Thread.Sleep(200); SendInput(2, new[] { K(40, false), K(40, true) }, 40); Thread.Sleep(400); }
                else if (when == "시작 메뉴") { Raise(A); SendInput(2, new[] { K(91, false), K(91, true) }, 40); Thread.Sleep(2000); } else { File.WriteAllText("high.flag", ""); Thread.Sleep(1500); }
                if (when == "보통 창") Raise(X); var f = GetForegroundWindow(); was = $"{Title(f)}[{Class(f)}]"; P($"{when} | {n}: {(f == A ? "처음부터 앞에 있음 " : "")}{Out(me, $"try {no} {A.ToInt64()}")} 앞서 {was}");
            } catch (Exception e) { P($"{when} | {n}: {e.Message}"); } finally { if (x != null) { x.Kill(); x.WaitForExit(); } File.Delete("high.flag"); Thread.Sleep(400); if (when == "시작 메뉴" && GetForegroundWindow() != A) { SendInput(2, new[] { K(27, false), K(27, true) }, 40); Thread.Sleep(500); } }
        }
        a.Kill();
    }
    static void Desk() {
        SendInput(4, new[] { K(91, false), K('D', false), K('D', true), K(91, true) }, 40); Thread.Sleep(1500); var f = GetForegroundWindow(); P($"바탕 화면 앞 창: {f} {Title(f)}[{Class(f)}] 속 {FindWindowExW(f, IntPtr.Zero, "SHELLDLL_DefView", null)}"); foreach (var h in Tops().Where(x => Class(x) == "Progman" || Class(x) == "WorkerW")) P($"  {h} {Title(h)}[{Class(h)}] 보임={IsWindowVisible(h)} 속 {FindWindowExW(h, IntPtr.Zero, "SHELLDLL_DefView", null)}");
        SendInput(4, new[] { K(91, false), K('D', false), K('D', true), K(91, true) }, 40); Thread.Sleep(800);
    }

    // 글자 읽기: 글씨 크기마다 몇 배로 키울 때 가장 잘 맞나
    static void Ocr() {
        var ko = OcrEngine.AvailableRecognizerLanguages.FirstOrDefault(l => l.LanguageTag.StartsWith("ko")); if (ko == null) { P("한국어 글자 읽기 없음"); return; } var eng = OcrEngine.TryCreateFromLanguage(ko);
        var say = new[] { "기차표 예매 안내", "시간표 보기", "받는 사람 주소를 써 주세요", "총 결제 금액 35,000원", "로그인이 필요합니다", "다음 단계로 넘어가기", "휴대전화 010-1234-5678", "설정을 저장했습니다", "취소하고 처음으로 돌아가기", "오늘 오후 3시 회의가 있습니다" };
        string[] faces = { "Malgun Gothic", "Gulim" }; foreach (var face in faces) foreach (int pt in new[] { 9, 10, 12, 14, 18, 20, 24, 32 }) foreach (var bold in new[] { FontStyle.Regular, FontStyle.Bold }) {
            var line = new StringBuilder($"{face} {pt}pt {(bold == FontStyle.Bold ? "굵게" : "보통")}:"); using (var fnt = new Font(face, pt, bold)) using (var b = new Bitmap(1000, say.Length * (pt * 3) + 20, PixelFormat.Format32bppRgb)) {
                using (var g = Graphics.FromImage(b)) { g.Clear(Color.White); g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit; for (int i = 0; i < say.Length; i++) g.DrawString(say[i], fnt, Brushes.Black, 20, 10 + i * pt * 3); if (pt == 9 && bold == FontStyle.Regular) line.Append($" [{fnt.Name}]"); }
                foreach (var gray in new[] { false, true }) foreach (double k in new[] { 1, 1.5, 2, 3 }) { var t = Stopwatch.StartNew(); string got = One(eng, b, k, gray); line.Append($" {(gray ? "회" : "")}{k}배 {Score(string.Concat(say), got):0}%({t.ElapsedMilliseconds}ms)"); }
            }
            P(line.ToString());
        }
    }
    static string One(OcrEngine eng, Bitmap b, double k, bool gray, string gap = "") {
        using (var o = new Bitmap((int)(b.Width * k), (int)(b.Height * k), PixelFormat.Format32bppRgb)) {
            using (var g = Graphics.FromImage(o)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; var at = new ImageAttributes(); if (gray) at.SetColorMatrix(new ColorMatrix(new[] { new[] { .3f, .3f, .3f, 0, 0 }, new[] { .59f, .59f, .59f, 0, 0 }, new[] { .11f, .11f, .11f, 0, 0 }, new[] { 0f, 0, 0, 1, 0 }, new[] { 0f, 0, 0, 0, 1 } })); g.DrawImage(b, new Rectangle(0, 0, o.Width, o.Height), 0, 0, b.Width, b.Height, GraphicsUnit.Pixel, at); }
            var d = o.LockBits(new Rectangle(0, 0, o.Width, o.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb); var px = new byte[d.Stride * d.Height]; Marshal.Copy(d.Scan0, px, 0, px.Length); o.UnlockBits(d); using (var s = SoftwareBitmap.CreateCopyFromBuffer(px.AsBuffer(), BitmapPixelFormat.Bgra8, o.Width, o.Height, BitmapAlphaMode.Ignore)) return string.Join(gap, eng.RecognizeAsync(s).AsTask().Result.Lines.Select(l => l.Text));
        }
    }
    static double Score(string a, string b) { a = a.Replace(" ", ""); b = b.Replace(" ", ""); var d = new int[a.Length + 1, b.Length + 1]; for (int i = 0; i <= a.Length; i++) d[i, 0] = i; for (int j = 0; j <= b.Length; j++) d[0, j] = j; for (int i = 1; i <= a.Length; i++) for (int j = 1; j <= b.Length; j++) d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1)); return 100.0 * (a.Length - Math.Min(a.Length, d[a.Length, b.Length])) / a.Length; }

    static List<IntPtr> Tops() { var l = new List<IntPtr>(); EnumWindows((h, _) => { if (IsWindowVisible(h)) l.Add(h); return true; }, IntPtr.Zero); return l; } static int Pid(IntPtr h) { GetWindowThreadProcessId(h, out uint p); return (int)p; }
    static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowTextW(h, s, 300); return s.ToString(); } static string Class(IntPtr h) { var s = new StringBuilder(300); GetClassNameW(h, s, 300); return s.ToString(); }
    delegate bool Each(IntPtr h, IntPtr l); struct MSG { public IntPtr h; public uint message; public IntPtr w, l; public uint time; public int x, y, z; }
    [StructLayout(LayoutKind.Explicit, Size = 40)] struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public int dx; [FieldOffset(12)] public int dy; [FieldOffset(20)] public uint mflags; [FieldOffset(8)] public ushort vk; [FieldOffset(10)] public ushort scan; [FieldOffset(12)] public uint kflags; }
    [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c); [DllImport("user32")] static extern bool EnumWindows(Each f, IntPtr l); [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h); [DllImport("user32")] static extern bool IsHungAppWindow(IntPtr h); [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n); [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n); [DllImport("user32")] static extern IntPtr GetForegroundWindow(); [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool AttachThreadInput(uint a, uint b, bool on); [DllImport("kernel32")] static extern uint GetCurrentThreadId(); [DllImport("user32")] static extern uint SendInput(uint n, INPUT[] a, int size); [DllImport("user32")] static extern uint MapVirtualKeyW(uint c, uint t); [DllImport("user32")] static extern bool RegisterHotKey(IntPtr h, int id, uint mod, uint vk); [DllImport("user32")] static extern bool UnregisterHotKey(IntPtr h, int id);
    [DllImport("user32")] static extern bool PeekMessageW(out MSG m, IntPtr h, uint a, uint b, uint how); [DllImport("user32")] static extern IntPtr DispatchMessageW(ref MSG m); [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowExW(uint ex, string cls, string name, uint style, int x, int y, int w, int h, IntPtr up, IntPtr menu, IntPtr inst, IntPtr p); [DllImport("user32")] static extern bool DestroyWindow(IntPtr h); [DllImport("user32")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint how);
    [DllImport("user32")] static extern bool GetCursorPos(out Point p); [DllImport("user32")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowExW(IntPtr h, IntPtr after, string cls, string name); [DllImport("oleacc")] static extern int AccessibleObjectFromPoint(Point p, out Accessibility.IAccessible a, [MarshalAs(UnmanagedType.Struct)] out object child);
}
