// 윈도우 손(mallo-hands.exe) 시험에 쓰는 창들과, 손을 거치지 않고 사정을 알려 주는 눈. tests/hands-win.e2e.mjs가 띄운다.
//   form 흔한 창, wpf 새 방식 창, drawn 글자를 그림으로만 그린 창, hang 멈추는 창, slow 일을 시키면 10초씩 멈추는 창, plain 빈 창, eye 눈, medium 보통 권한으로 다른 프로그램 띄우기
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using W = System.Windows;
using C = System.Windows.Controls;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly: System.Reflection.AssemblyTitle("손 시험")]

static class App {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static readonly Stream Out = Console.OpenStandardOutput();
    static void Print(object o) { var b = Encoding.UTF8.GetBytes(Json.Serialize(o) + "\n"); lock (Out) { Out.Write(b, 0, b.Length); Out.Flush(); } }
    static void Lines(Func<string[], object> f, bool end) => new Thread(() => { using (var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) for (string l; (l = r.ReadLine()) != null;) { object o; try { o = f(l.Split('\t')); } catch (Exception e) { o = new { error = e.Message }; } Print(o); } if (end) Environment.Exit(0); }) { IsBackground = true }.Start();

    [STAThread] static void Main(string[] a) {
        if (a.Last() != "옛") SetProcessDpiAwarenessContext(new IntPtr(-4)); // 화면 배율을 모르는 옛 프로그램은 윈도우가 그림째 늘려 보여 준다
        switch (a[0]) {
            case "medium": Environment.Exit(Medium(a.Skip(1).ToArray())); break;
            case "boxes":
                if (a.Length > 1) { var x = NewBoxes(); Lines(q => x.Dispatcher.Invoke(Take), true); new W.Application().Run(x); break; }
                Application.EnableVisualStyles(); var y = OldBoxes(); y.Shown += (s, e) => Print(new { hwnd = y.Handle.ToInt64(), pid = Process.GetCurrentProcess().Id }); Lines(q => y.Invoke((Func<object>)Take), true); Application.Run(y); break;
            case "eye": Lines(Eye, true); Thread.Sleep(Timeout.Infinite); break;
            case "wpf": var w = Wpf(); Lines(q => w.Dispatcher.Invoke(Take), true); new W.Application().Run(w); break;
            default:
                Application.EnableVisualStyles(); var f = a[0] == "form" ? Usual() : a[0] == "drawn" ? Drawn() : a[0] == "hang" ? Hang(a.Length > 1) : a[0] == "slow" ? Slow() : a[0] == "cold" || a[0] == "busy" ? new Cold { busy = a[0] == "busy", Text = a[1], Size = new Size(420, 260), StartPosition = FormStartPosition.Manual, Location = new Point(300, 200) } : new Form { Text = a[1], Size = new Size(420, 260), StartPosition = FormStartPosition.Manual, Location = new Point(300, 200) };
                if ("plain old cold busy".Split().Contains(a[0])) f.Controls.Add(new TextBox { AccessibleName = "말씀", Bounds = new Rectangle(20, 20, 300, 24) });
                if (a[0] == "old") { var o = new Form { Text = a[1], FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, Location = new Point(600, 400), Size = Size.Empty }; o.Show(); o.Size = Size.Empty; f.Owner = o; } // 델파이로 만든 옛 프로그램처럼, 이름이 같고 크기가 없는 주인 창이 보이는 채로 뒤에 있다
                f.Shown += (s, e) => Print(new { hwnd = f.Handle.ToInt64(), pid = Process.GetCurrentProcess().Id });
                if (a.Length < 3) Lines(q => f.Invoke((Func<object>)(() => Tell(q, f))), true); Application.Run(f); break;
        }
    }
    static readonly Dictionary<string, object> state = new Dictionary<string, object>();
    static readonly List<string> log = new List<string>();
    static object Tell(string[] q, Form f) {
        if (q[0] == "sly") return sly = q[1] == "켜기"; if (q[0] == "syrup") return syrup = q[1] == "켜기"; if (q[0] == "caret") { var t = (TextBoxBase)f.Controls.Find(q[1], true)[0]; t.Focus(); t.Select(int.Parse(q[2]), int.Parse(q[3])); return true; }
        foreach (var t in All(f).OfType<TextBoxBase>()) state[t.Name] = t.Text;
        state["active"] = f.ActiveControl?.Name; return Take();
    }
    static object Take() { state["log"] = log.ToArray(); log.Clear(); return new Dictionary<string, object>(state); }
    static IEnumerable<Control> All(Control c) => c.Controls.Cast<Control>().SelectMany(x => new[] { x }.Concat(All(x)));

    // ── 흔한 창: 한국어 이름의 단추와 칸들 ──
    static Form Usual() {
        var f = new Form { Text = "말로 손 시험", ClientSize = new Size(900, 600), StartPosition = FormStartPosition.Manual, Location = new Point(60, 40), KeyPreview = true, Font = new Font("Malgun Gothic", 9) };
        f.KeyDown += (s, e) => { if (e.KeyCode != Keys.ControlKey && e.KeyCode != Keys.ShiftKey && e.KeyCode != Keys.Menu) log.Add($"키 {e.KeyData}"); };
        T Put<T>(T c, int x, int y, int w, int h, Control to = null) where T : Control { c.SetBounds(x, y, w, h); (to ?? f).Controls.Add(c); return c; }
        Button B(string text, int x, int y, Action go, string name = "") { var b = Put(new Button { Text = text, Name = name }, x, y, 110, 28); b.Click += (s, e) => { log.Add($"누름 {text}{name}"); go?.Invoke(); }; return b; }
        var menu = new MenuStrip(); var file = new ToolStripMenuItem("파일(&F)"); foreach (var t in new[] { "새로 만들기", "불러오기", "인쇄" }) file.DropDownItems.Add(t, null, (s, e) => log.Add($"메뉴 {t}")); var see = new ToolStripMenuItem("보기(&V)"); see.DropDownItems.Add(new ToolStripMenuItem("큰 글자") { Checked = true }); menu.Items.AddRange(new ToolStripItem[] { file, see }); f.MainMenuStrip = menu; f.Controls.Add(menu);
        var bar = new StatusStrip(); var said = new ToolStripStatusLabel("준비됨"); bar.Items.Add(said); f.Controls.Add(bar);
        int saved = 0; var count = Put(new Label { Text = "저장한 횟수 0", Name = "count" }, 20, 72, 200, 20);
        B("저장", 20, 38, () => count.Text = $"저장한 횟수 {++saved}"); B("보내기", 140, 38, null).Enabled = false; B("", 260, 38, null, "btnMystery");
        B("모두 지우기", 380, 38, () => { var r = MessageBox.Show(f, "정말 모두 지울까요?", "확인", MessageBoxButtons.YesNo, MessageBoxIcon.Question); log.Add($"대답 {r}"); });
        B("이름 바꾸기", 500, 38, () => { var b = (Button)f.Controls.Find("turn", true)[0]; b.Text = "모두 삭제"; }); B("듣기", 620, 38, null, "turn");
        var news = Put(new CheckBox { Text = "소식 받기" }, 20, 96, 120, 24); news.CheckedChanged += (s, e) => log.Add($"소식 {news.Checked}");
        var how = Put(new GroupBox { Text = "받는 방법" }, 20, 124, 240, 54); foreach (var (t, x) in new[] { ("택배", 12), ("직접 찾기", 100) }) { var r = Put(new RadioButton { Text = t, Checked = x == 12 }, x, 22, 90, 24, how); r.CheckedChanged += (s, e) => { if (r.Checked) log.Add($"방법 {t}"); }; }
        Put(new Label { Text = "이름" }, 20, 190, 60, 20); Put(new TextBox { Name = "who", Text = "홍길동" }, 90, 187, 170, 24);
        Put(new Label { Text = "비밀번호" }, 20, 220, 60, 20); Put(new TextBox { Name = "secret", Text = "hunter2비밀값", UseSystemPasswordChar = true }, 90, 217, 170, 24);
        Put(new Label { Text = "메모" }, 20, 250, 60, 20); Put(new TextBox { Name = "memo", Multiline = true, ScrollBars = ScrollBars.Vertical, Text = "첫째 줄입니다.\r\n둘째 줄입니다." }, 90, 247, 170, 70);
        Put(new Label { Text = "도시" }, 20, 330, 60, 20); var city = Put(new ComboBox { Name = "city", DropDownStyle = ComboBoxStyle.DropDownList }, 90, 327, 170, 24); city.Items.AddRange("서울 부산 대구 인천 광주 대전 울산 세종 수원 성남 고양 용인 부천 안산 안양 평택 의정부 파주 김포 화성 춘천 강릉 제주".Split(' ')); city.SelectedIndex = 0; city.SelectedIndexChanged += (s, e) => log.Add($"도시 {city.SelectedItem}");
        Put(new Label { Text = "받는 곳" }, 20, 360, 60, 20); var place = Put(new ComboBox { Name = "place" }, 90, 357, 170, 24); place.Items.AddRange(new[] { "집", "회사" }); place.TextChanged += (s, e) => log.Add($"받는 곳 글 {place.Text}"); place.SelectedIndexChanged += (s, e) => { if (place.SelectedIndex >= 0) log.Add($"받는 곳 고름 {place.SelectedItem}"); };
        Put(new Label { Text = "과일" }, 20, 392, 60, 20); var fruit = Put(new ListBox { Name = "fruit" }, 90, 390, 170, 56); fruit.Items.AddRange(new[] { "사과", "배", "포도" }); fruit.SelectedIndexChanged += (s, e) => log.Add($"과일 {fruit.SelectedItem}");
        var tabs = Put(new TabControl(), 290, 84, 290, 110); tabs.TabPages.Add("기본"); tabs.TabPages.Add("고급"); tabs.TabPages[0].Controls.Add(new Label { Text = "기본 설정입니다.", Location = new Point(12, 12), AutoSize = true }); tabs.TabPages[1].Controls.Add(new Label { Text = "고급 설정입니다.", Location = new Point(12, 12), AutoSize = true }); tabs.SelectedIndexChanged += (s, e) => log.Add($"탭 {tabs.SelectedTab.Text}");
        var tree = Put(new TreeView { Name = "tree" }, 290, 206, 290, 110); var d = tree.Nodes.Add("문서"); d.Nodes.Add("회사"); d.Nodes.Add("집안일"); tree.Nodes.Add("사진"); tree.AfterSelect += (s, e) => log.Add($"나무 {e.Node.Text}");
        var list = Put(new ListView { Name = "files", View = View.Details, FullRowSelect = true }, 290, 328, 290, 118); foreach (var (t, w) in new[] { ("이름", 120), ("날짜", 90), ("크기", 60) }) list.Columns.Add(t, w); foreach (var r in new[] { "보고서.hwp|2026-12-24|24KB", "사진 모음|2026-12-20|", "장보기.txt|2026-12-01|1KB" }) list.Items.Add(new ListViewItem(r.Split('|'))); list.ItemActivate += (s, e) => log.Add($"열기 {list.SelectedItems[0].Text}");
        var many = Put(new ListBox { Name = "many", AccessibleName = "긴 목록" }, 600, 84, 280, 362); for (int i = 1; i <= 3000; i++) many.Items.Add($"{i}번째 줄"); many.SelectedIndexChanged += (s, e) => log.Add($"줄 {many.SelectedItem}");
        var link = Put(new LinkLabel { Text = "도움말 보기" }, 20, 460, 120, 20); link.LinkClicked += (s, e) => log.Add("링크");
        Put(new ProgressBar { Value = 45, AccessibleName = "받는 중" }, 160, 460, 200, 18);
        var slide = Put(new TrackBar { Name = "volume", AccessibleName = "소리 크기", Maximum = 100, Value = 30, TickFrequency = 10 }, 380, 454, 200, 40); slide.ValueChanged += (s, e) => log.Add($"소리 {slide.Value}");
        Put(new Label { Text = "나이" }, 600, 460, 40, 20); var age = Put(new NumericUpDown { Name = "age", Value = 52 }, 650, 457, 80, 24); age.ValueChanged += (s, e) => log.Add($"나이 {age.Value}");
        Put(new TextBox { Name = "fixed", ReadOnly = true, Text = "고칠 수 없는 글", AccessibleName = "안내" }, 20, 500, 240, 24);
        return f;
    }
    // ── 글자를 그림으로만 그린 창: 누를 자리도 스스로 가린다 ──
    static Form Drawn() {
        var f = new Form { Text = "그림 창", ClientSize = new Size(620, 420), StartPosition = FormStartPosition.Manual, Location = new Point(120, 90), BackColor = Color.White }; var last = new Rectangle(200, 300, 220, 50);
        f.Paint += (s, e) => { var g = e.Graphics; g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit; using (var big = new Font("Malgun Gothic", 20, FontStyle.Bold)) using (var small = new Font("Malgun Gothic", 10)) { g.DrawString("기차표 예매 안내", big, Brushes.Black, 40, 30); g.DrawString("서울에서 부산까지 오전 9시에 떠납니다.", small, Brushes.Black, 42, 90); g.DrawString("Seoul to Busan 010-1234-5678", small, Brushes.Black, 42, 120); g.FillRectangle(Brushes.SteelBlue, last); g.DrawString("시간표 보기", small, Brushes.White, last.X + 70, last.Y + 14); } };
        f.MouseDown += (s, e) => log.Add(last.Contains(e.Location) ? "그림 단추" : $"빈 곳 {e.X},{e.Y}"); return f;
    }
    /** 뜨고 나서 1초 뒤부터 아무 대답도 하지 않는 창. deep이면 대답하는 척하다가 화면을 물으면 멈춘다 */
    sealed class Stuck : Form { public bool deep; protected override void WndProc(ref Message m) { if (deep && m.Msg == 0x3D) Thread.Sleep(20000); base.WndProc(ref m); } }
    static Form Hang(bool deep) { var f = new Stuck { deep = deep, Text = "멈춘 창", Size = new Size(400, 200), StartPosition = FormStartPosition.Manual, Location = new Point(200, 150) }; f.Controls.Add(new Button { Text = "누르기", Location = new Point(20, 20) }); var t = new System.Windows.Forms.Timer { Interval = 1000 }; t.Tick += (s, e) => { t.Stop(); Thread.Sleep(Timeout.Infinite); }; f.Shown += (s, e) => { if (!deep) t.Start(); }; return f; }

    // ── 일을 시키면 10초 동안 멈추는 창. 한 번 눌렀는지 두 번 눌렀는지 센다 ──
    static bool sly; // 켜면 이름을 물을 때마다 늦게 답한다
    static bool syrup; // 켜면 선택지를 하나 물을 때마다 0.8초씩 늦게 답한다. 열두 개를 다 물으면 10초쯤
    sealed class Syrup : ComboBox { protected override void WndProc(ref Message m) { if (syrup && m.Msg == 0x148) Thread.Sleep(800); base.WndProc(ref m); } }
    static void Nap(string why) { log.Add(why); Thread.Sleep(14000); log.Add("깸"); }
    sealed class Slug : Control { protected override AccessibleObject CreateAccessibilityInstance() => new Slow1(this); sealed class Slow1 : ControlAccessibleObject { public Slow1(Control c) : base(c) { } public override string Name { get { if (sly) Thread.Sleep(3000); return "느린 이름"; } set { } } public override AccessibleRole Role => AccessibleRole.StaticText; } }
    sealed class Lazy : ListBox { protected override void WndProc(ref Message m) { if (sly && (m.Msg == 0x115 || m.Msg == 0x197 || m.Msg == 0x20A)) { sly = false; Nap("넘김"); } base.WndProc(ref m); } }
    /** 막 켜져 아직 굼뜬 창. 화면을 처음 묻는 말에 2초 넘게 걸려 답하거나, 말을 처음 걸면 3.5초 동안 아무 대답이 없다(busy) */
    sealed class Cold : Form { public bool busy; bool woke; protected override void WndProc(ref Message m) { if (!woke && (busy ? m.Msg == 0 : m.Msg == 0x3D && (int)m.LParam.ToInt64() == -25)) { woke = true; Thread.Sleep(busy ? 3500 : 2400); } base.WndProc(ref m); } }
    sealed class Still : Form { protected override void WndProc(ref Message m) { if (sly && m.Msg == 0) Thread.Sleep(2200); base.WndProc(ref m); } }
    static Form Slow() {
        var f = new Still { Text = "느린 창", ClientSize = new Size(500, 400), StartPosition = FormStartPosition.Manual, Location = new Point(180, 120), KeyPreview = true }; f.KeyDown += (s, e) => { if (e.KeyCode == Keys.F9) Nap("키"); };
        var b = new Button { Text = "보내기", Bounds = new Rectangle(20, 20, 100, 28) }; b.Click += (s, e) => Nap("보냄"); f.Controls.Add(b);
        var t = new TextBox { Name = "who", AccessibleName = "받는 사람", Bounds = new Rectangle(140, 22, 200, 24) }; t.TextChanged += (s, e) => { if (t.Text != "") Nap("씀"); }; f.Controls.Add(t);
        var c = new Button { Text = "세기", Bounds = new Rectangle(20, 60, 100, 28) }; c.Click += (s, e) => log.Add("셈"); f.Controls.Add(c); var y = new Syrup { AccessibleName = "느린 상자", DropDownStyle = ComboBoxStyle.DropDownList, Bounds = new Rectangle(20, 110, 180, 24) }; for (int i = 1; i <= 12; i++) y.Items.Add($"{i}째"); y.SelectedIndexChanged += (s, e) => log.Add($"고름 {y.SelectedItem}"); f.Controls.Add(y);
        var l = new Lazy { Name = "lazy", AccessibleName = "긴 목록", Bounds = new Rectangle(240, 60, 200, 100) }; for (int i = 1; i < 500; i++) l.Items.Add($"{i}번"); f.Controls.Add(l);
        for (int i = 0; i < 4; i++) { var p = new Panel { Bounds = new Rectangle(20, 180 + i * 40, 300, 34) }; p.Controls.Add(new Slug { Bounds = new Rectangle(4, 4, 200, 24) }); f.Controls.Add(p); }
        return f;
    }

    // ── 무엇을 눌러도 대화 상자가 뜨는 창: 상자가 떠 있는 동안 누른 쪽이 묶이는지 본다 ──
    static Form OldBoxes() {
        var f = new Form { Text = "상자 창", ClientSize = new Size(620, 300), StartPosition = FormStartPosition.Manual, Location = new Point(80, 60) }; void Box(string s) { log.Add(s); MessageBox.Show(f, "상자의 글", "상자"); }
        var menu = new MenuStrip(); var file = new ToolStripMenuItem("차림"); file.DropDownItems.Add("인쇄", null, (s, e) => Box("인쇄")); menu.Items.Add(file); f.MainMenuStrip = menu; var bar = new ToolStrip(); bar.Items.Add(new ToolStripButton("도구", null, (s, e) => Box("도구"))); f.Controls.Add(bar); f.Controls.Add(menu);
        var b = new Button { Text = "단추", Bounds = new Rectangle(20, 70, 100, 28) }; b.Click += (s, e) => Box("단추"); f.Controls.Add(b); f.Controls.Add(new Label { Text = "앞의 말과", Bounds = new Rectangle(140, 74, 70, 24) }); var k = new LinkLabel { Text = "이음", Bounds = new Rectangle(212, 74, 60, 24) }; k.LinkClicked += (s, e) => Box("이음"); f.Controls.Add(k);
        var c = new CheckBox { Text = "확인칸", Bounds = new Rectangle(320, 70, 100, 24) }; c.CheckedChanged += (s, e) => Box("확인칸"); f.Controls.Add(c); var l = new ListView { View = View.Details, Bounds = new Rectangle(20, 110, 240, 100), FullRowSelect = true }; l.Columns.Add("이름", 120); l.Items.Add("줄 하나"); l.ItemActivate += (s, e) => Box("줄 하나"); f.Controls.Add(l); return f;
    }
    static W.Window NewBoxes() {
        var p = new C.StackPanel(); var w = new W.Window { Title = "상자 창", Width = 420, Height = 300, Left = 80, Top = 60, Content = p, WindowStartupLocation = W.WindowStartupLocation.Manual }; void Box(string s) { log.Add(s); W.MessageBox.Show(w, "상자의 글", "상자"); }
        var menu = new C.Menu(); var file = new C.MenuItem { Header = "차림" }; var leaf = new C.MenuItem { Header = "인쇄" }; leaf.Click += (s, e) => Box("인쇄"); file.Items.Add(leaf); menu.Items.Add(file); p.Children.Add(menu);
        var t = new C.TextBlock(); var k = new W.Documents.Hyperlink(new W.Documents.Run("이음")) { NavigateUri = new Uri("http://localhost/") }; k.Click += (s, e) => Box("이음"); t.Inlines.Add("앞의 말과 "); t.Inlines.Add(k); p.Children.Add(t);
        var b = new C.Button { Content = "단추" }; b.Click += (s, e) => Box("단추"); p.Children.Add(b); var c = new C.CheckBox { Content = "확인칸" }; c.Click += (s, e) => Box("확인칸"); p.Children.Add(c);
        w.Loaded += (s, e) => Print(new { hwnd = new W.Interop.WindowInteropHelper(w).Handle.ToInt64(), pid = Process.GetCurrentProcess().Id }); return w;
    }

    // ── 새 방식(WPF) 창 ──
    static W.Window Wpf() {
        var p = new C.StackPanel { Margin = new W.Thickness(12) }; var w = new W.Window { Title = "새 방식 창", Width = 760, Height = 690, Left = 100, Top = 20, Content = p, WindowStartupLocation = W.WindowStartupLocation.Manual }; void Log(string s) => log.Add(s);
        var menu = new C.Menu(); var file = new C.MenuItem { Header = "파일" }; foreach (var t in new[] { "새 글", "보내기" }) { var m = new C.MenuItem { Header = t }; m.Click += (s, e) => Log($"메뉴 {t}"); file.Items.Add(m); } menu.Items.Add(file); p.Children.Add(menu);
        var line = new C.TextBlock { Margin = new W.Thickness(0, 6, 0, 6) }; line.Inlines.Add("오늘은 "); line.Inlines.Add(new W.Documents.Bold(new W.Documents.Run("날씨가 맑고"))); var link = new W.Documents.Hyperlink(new W.Documents.Run("미세 먼지")) { NavigateUri = new Uri("http://localhost/") }; link.Click += (s, e) => Log("링크"); line.Inlines.Add(" "); line.Inlines.Add(link); line.Inlines.Add("도 적습니다."); p.Children.Add(line);
        var go = new C.Button { Content = "확인", Width = 120, HorizontalAlignment = W.HorizontalAlignment.Left }; go.Click += (s, e) => { Log("확인"); W.MessageBox.Show(w, "저장했습니다.", "알림"); Log("알림 닫힘"); }; p.Children.Add(go);
        var bold = new C.Primitives.ToggleButton { Content = "굵게", Width = 120, HorizontalAlignment = W.HorizontalAlignment.Left }; bold.Click += (s, e) => Log($"굵게 {bold.IsChecked}"); p.Children.Add(bold);
        var news = new C.CheckBox { Content = "알림 켜기" }; news.Click += (s, e) => Log($"알림 {news.IsChecked}"); p.Children.Add(news); foreach (var t in new[] { "창가", "통로" }) { var o = new C.RadioButton { Content = t, GroupName = "자리", IsChecked = t == "창가" }; o.Checked += (s, e) => Log($"자리 {t}"); p.Children.Add(o); }
        var name = new C.TextBox { Text = "한 줄 칸", Width = 300, HorizontalAlignment = W.HorizontalAlignment.Left }; W.Automation.AutomationProperties.SetName(name, "제목"); name.TextChanged += (s, e) => state["제목"] = name.Text; p.Children.Add(name);
        var memo = new C.TextBox { Text = "가나다\n라마바", AcceptsReturn = true, Height = 70, Width = 300, HorizontalAlignment = W.HorizontalAlignment.Left, VerticalScrollBarVisibility = C.ScrollBarVisibility.Auto }; W.Automation.AutomationProperties.SetName(memo, "본문"); state["본문"] = memo.Text; memo.TextChanged += (s, e) => state["본문"] = memo.Text; p.Children.Add(memo);
        var pass = new C.PasswordBox { Password = "wpf비밀값77", Width = 300, HorizontalAlignment = W.HorizontalAlignment.Left }; W.Automation.AutomationProperties.SetName(pass, "비밀번호"); p.Children.Add(pass);
        var city = new C.ComboBox { Width = 200, HorizontalAlignment = W.HorizontalAlignment.Left }; foreach (var t in "서울 부산 제주".Split(' ')) city.Items.Add(new C.ComboBoxItem { Content = t }); city.SelectedIndex = 0; W.Automation.AutomationProperties.SetName(city, "도시"); city.SelectionChanged += (s, e) => Log($"도시 {((C.ComboBoxItem)city.SelectedItem)?.Content}"); p.Children.Add(city);
        var tabs = new C.TabControl { Height = 80 }; foreach (var t in new[] { "첫 탭", "둘째 탭" }) tabs.Items.Add(new C.TabItem { Header = t, Content = new C.TextBlock { Text = $"{t}의 내용" } }); p.Children.Add(tabs);
        var grid = new C.ListView { Height = 140 }; var v = new C.GridView(); foreach (var t in new[] { "번호", "이름" }) v.Columns.Add(new C.GridViewColumn { Header = t, Width = 160, DisplayMemberBinding = new W.Data.Binding(t == "번호" ? "Item1" : "Item2") }); grid.View = v; for (int i = 1; i <= 5000; i++) grid.Items.Add(Tuple.Create($"{i}", $"손님 {i}")); grid.MouseDoubleClick += (s, e) => Log($"열기 {((Tuple<string, string>)grid.SelectedItem)?.Item2}"); p.Children.Add(grid);
        w.Loaded += (s, e) => Print(new { hwnd = new W.Interop.WindowInteropHelper(w).Handle.ToInt64(), pid = Process.GetCurrentProcess().Id }); return w;
    }

    // ── 눈: 손이 한 말이 맞는지 다른 길로 본다 ──
    static object Eye(string[] q) {
        IntPtr H() => new IntPtr(long.Parse(q[1]));
        switch (q[0]) {
            case "front": return One(GetForegroundWindow());
            case "mouse": GetCursorPos(out var m); return new { x = m.X, y = m.Y };
            case "windows": var l = new List<object>(); EnumWindows((h, _) => { if (IsWindowVisible(h)) l.Add(One(h)); return true; }, IntPtr.Zero); return l;
            case "edit": var e = Edit(H()); var b = new StringBuilder(100000); SendMessageW(e, 13, new IntPtr(100000), b); long s = SendMessageW(e, 0xB0, IntPtr.Zero, IntPtr.Zero).ToInt64(); return new { hwnd = e.ToInt64(), text = b.ToString(), start = s & 0xFFFF, end = s >> 16 & 0xFFFF };
            case "select": return SendMessageW(Edit(H()), 0xB1, new IntPtr(long.Parse(q[2])), new IntPtr(long.Parse(q[3]))).ToInt64();
            case "close": return PostMessageW(H(), 16, IntPtr.Zero, IntPtr.Zero);
            case "fold": return ShowWindow(H(), 6);
            case "press": var vk = byte.Parse(q[1]); keybd_event(vk, 0, 0, IntPtr.Zero); Thread.Sleep(60); keybd_event(vk, 0, 2, IntPtr.Zero); return true; // 쓰는 분이 직접 누른 키
            case "lock": return LockWorkStation(); case "locked": return Process.GetProcessesByName("LogonUI").Length > 0; // 잠긴 화면을 그리는 윈도우의 프로그램
            case "zoom": return Zoom(int.Parse(q[1]));
            case "peek": return Peek(H());
            case "shot": var r = SystemInformation.VirtualScreen; using (var i = new Bitmap(r.Width, r.Height)) { using (var g = Graphics.FromImage(i)) g.CopyFromScreen(r.Location, Point.Empty, r.Size); i.Save(q[1]); } return true;
        }
        return null;
    }
    static object One(IntPtr h) { var t = new StringBuilder(300); GetWindowTextW(h, t, 300); var c = new StringBuilder(300); GetClassNameW(h, c, 300); GetWindowThreadProcessId(h, out uint pid); string exe = ""; try { exe = Process.GetProcessById((int)pid).ProcessName; } catch (ArgumentException) { } return new { hwnd = h.ToInt64(), title = t.ToString(), cls = c.ToString(), pid, exe }; }
    /** 화면을 가장 넓게 하고 배율을 바꾼다. 윈도우 설정 화면이 쓰는 길인데 문서에는 없다. 된 배율을 돌려준다 */
    static int Zoom(int want) {
        int I(byte[] b, int at) => BitConverter.ToInt32(b, at); var m = new byte[220]; BitConverter.GetBytes((short)220).CopyTo(m, 68); byte[] best = null; // DEVMODEW: 172 너비, 176 높이
        for (int i = 0; EnumDisplaySettingsW(null, i, m); i++) if (best == null || I(m, 172) * I(m, 176) > I(best, 172) * I(best, 176)) best = (byte[])m.Clone(); if (best != null) ChangeDisplaySettingsW(best, 0);
        var steps = new[] { 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500 }; GetDisplayConfigBufferSizes(2, out int n, out int k); var path = new byte[72 * n]; QueryDisplayConfig(2, ref n, path, ref k, new byte[64 * k], IntPtr.Zero);
        byte[] Ask(int what, int size) { var b = new byte[size]; BitConverter.GetBytes(what).CopyTo(b, 0); BitConverter.GetBytes(size).CopyTo(b, 4); Array.Copy(path, 0, b, 8, 12); return b; } int Now(out int min) { var b = Ask(-3, 32); DisplayConfigGetDeviceInfo(b); min = I(b, 20); return steps[I(b, 24) - min]; } // 20 가장 작은 칸, 24 지금 칸. 추천 배율에서 몇 칸 떨어졌는지로 센다
        Now(out int low); var set = Ask(-4, 24); BitConverter.GetBytes(Array.IndexOf(steps, want) + low).CopyTo(set, 20); DisplayConfigSetDeviceInfo(set); return Now(out _);
    }
    static IntPtr Edit(IntPtr top) { IntPtr hit = IntPtr.Zero; EnumChildWindows(top, (h, _) => { var c = new StringBuilder(300); GetClassNameW(h, c, 300); if (c.ToString() == "Edit" || c.ToString().StartsWith("RichEdit")) { hit = h; return false; } return true; }, IntPtr.Zero); return hit; }

    /** 접근성 나무를 있는 그대로 적는다. 손이 잘못 읽었을 때 까닭을 찾는 데 쓴다 */
    static string Peek(IntPtr h) {
        var u = new UIA.CUIAutomation8(); var b = new StringBuilder(); int n = 0; var kinds = new[] { ("Invoke", 30031), ("Toggle", 30041), ("Expand", 30028), ("Pick", 30036), ("Value", 30043), ("Range", 30033), ("Text", 30040), ("Scroll", 30034), ("Old", 30090) };
        void Go(UIA.IUIAutomationElement e, int deep) {
            if (n++ > 1200 || deep > 30) return; var r = e.CurrentBoundingRectangle; bool pass = e.CurrentIsPassword != 0; string name = e.CurrentName ?? ""; var old = e.GetCurrentPattern(10018) as UIA.IUIAutomationLegacyIAccessiblePattern;
            b.Append(' ', deep).Append($"{e.CurrentControlType - 50000} \"{name.Substring(0, Math.Min(80, name.Length))}\" [{e.CurrentClassName}] #{e.CurrentAutomationId} {e.CurrentFrameworkId} h={e.CurrentNativeWindowHandle} {r.left},{r.top},{r.right},{r.bottom}{(e.CurrentIsOffscreen != 0 ? " 안보임" : "")}{(e.CurrentIsEnabled == 0 ? " 못누름" : "")}{(e.CurrentIsControlElement == 0 ? " 날것" : "")}");
            foreach (var (what, id) in kinds) { object has = e.GetCurrentPropertyValue(id); if (has is bool y && y) b.Append(' ').Append(what); }
            if (old != null) b.Append($" 옛:{old.CurrentRole}/{old.CurrentDefaultAction}/{(pass ? "***" : (old.CurrentValue ?? "").Replace("\r", " ").Replace("\n", " "))}"); b.Append('\n');
            int m = 0; for (var c = u.RawViewWalker.GetFirstChildElement(e); c != null && m++ < 40; c = u.RawViewWalker.GetNextSiblingElement(c)) Go(c, deep + 1); // 긴 목록은 앞의 마흔 줄만
        }
        try { Go(u.ElementFromHandle(h), 0); } catch (Exception e) { b.Append(e.Message); } return b.ToString();
    }

    /** 깃허브의 윈도우는 관리자 권한으로 돈다. 실제로 쓰는 것과 같게 보통 권한으로 내려서 띄운다 */
    static int Medium(string[] a) {
        // 보통 권한인 시험이 이 파일을 만들면 관리자 권한 창을 띄우고, 지우면 닫는다
        var flag = Path.GetFullPath("high.flag"); File.Delete(flag); var t2 = new Thread(() => { for (;;) { while (!File.Exists(flag)) Thread.Sleep(100); var f = new Form { Text = "관리자 창", Size = new Size(420, 260), StartPosition = FormStartPosition.Manual, Location = new Point(240, 160) }; f.Controls.Add(new Button { Text = "관리자 단추", Bounds = new Rectangle(20, 20, 120, 28) }); var w = new System.Windows.Forms.Timer { Interval = 100, Enabled = true }; w.Tick += (s, e) => { if (!File.Exists(flag)) f.Close(); if (File.Exists("high.key")) { File.Delete("high.key"); keybd_event(16, 0, 0, IntPtr.Zero); keybd_event(16, 0, 2, IntPtr.Zero); } /* 쓰는 분이 그 창에서 글쇠를 누른 것 */ }; f.Shown += (s, e) => { keybd_event(18, 0, 0, IntPtr.Zero); SetForegroundWindow(f.Handle); keybd_event(18, 0, 2, IntPtr.Zero); }; Application.Run(f); w.Dispose(); } }) { IsBackground = true }; t2.SetApartmentState(ApartmentState.STA); t2.Start();
        OpenProcessToken(Process.GetCurrentProcess().Handle, 0xF01FF, out var t); DuplicateTokenEx(t, 0x2000000, IntPtr.Zero, 2, 1, out var low); ConvertStringSidToSidW("S-1-16-8192", out var sid);
        var label = Marshal.AllocHGlobal(16); Marshal.WriteIntPtr(label, sid); Marshal.WriteInt32(label, 8, 0x20); if (!SetTokenInformation(low, 25, label, 16)) throw new System.ComponentModel.Win32Exception();
        var s = new STARTUP { cb = Marshal.SizeOf(typeof(STARTUP)), flags = 0x100, i = GetStdHandle(-10), o = GetStdHandle(-11), e = GetStdHandle(-12) }; foreach (var h in new[] { s.i, s.o, s.e }) SetHandleInformation(h, 1, 1);
        if (!CreateProcessAsUserW(low, null, new StringBuilder(string.Join(" ", a.Select(x => x.Contains(" ") ? $"\"{x}\"" : x))), IntPtr.Zero, IntPtr.Zero, true, 0, IntPtr.Zero, null, ref s, out var p)) throw new System.ComponentModel.Win32Exception();
        WaitForSingleObject(p.process, 0xFFFFFFFF); GetExitCodeProcess(p.process, out int code); return code;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUP { public int cb; public string a, b, c; public int x, y, w, h, cx, cy, fill, flags; public short show, n; public IntPtr r, i, o, e; }
    struct PROC { public IntPtr process, thread; public int pid, tid; }
    delegate bool Each(IntPtr h, IntPtr l);
    [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool GetCursorPos(out Point p);
    [DllImport("user32")] static extern bool EnumWindows(Each f, IntPtr l);
    [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, Each f, IntPtr l);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int how);
    [DllImport("user32")] static extern bool LockWorkStation();
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string dev, int i, [In, Out] byte[] mode);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsW(byte[] mode, uint f);
    [DllImport("user32")] static extern int GetDisplayConfigBufferSizes(uint f, out int paths, out int modes);
    [DllImport("user32")] static extern int QueryDisplayConfig(uint f, ref int paths, [In, Out] byte[] path, ref int modes, [In, Out] byte[] mode, IntPtr top);
    [DllImport("user32")] static extern int DisplayConfigGetDeviceInfo([In, Out] byte[] b);
    [DllImport("user32")] static extern int DisplayConfigSetDeviceInfo(byte[] b);
    [DllImport("user32")] static extern void keybd_event(byte vk, byte scan, uint f, IntPtr x);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, StringBuilder l);
    [DllImport("user32")] static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("kernel32")] static extern IntPtr GetStdHandle(int n);
    [DllImport("kernel32")] static extern bool SetHandleInformation(IntPtr h, uint mask, uint f);
    [DllImport("kernel32")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32")] static extern bool GetExitCodeProcess(IntPtr h, out int code);
    [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr t);
    [DllImport("advapi32")] static extern bool DuplicateTokenEx(IntPtr t, uint access, IntPtr sec, int level, int type, out IntPtr o);
    [DllImport("advapi32", CharSet = CharSet.Unicode)] static extern bool ConvertStringSidToSidW(string s, out IntPtr sid);
    [DllImport("advapi32")] static extern bool SetTokenInformation(IntPtr t, int what, IntPtr b, int n);
    [DllImport("advapi32", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessAsUserW(IntPtr t, string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inherit, uint f, IntPtr env, string dir, ref STARTUP s, out PROC p);
}
