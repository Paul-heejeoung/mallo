// 손을 시험하는 창. 흔한 부품을 하나씩 담고, 무슨 일이 있었는지 한 줄씩 적는다.
import Cocoa

func say(_ s: String) { print(s); fflush(stdout) }
/// 이름표 없이 글자를 그려 넣기만 한 칸. 눌러야 상태가 바뀐다
final class Drawn: NSView {
    var on = false
    override var isFlipped: Bool { true }
    override func isAccessibilityElement() -> Bool { false }
    override func draw(_ r: NSRect) {
        NSColor.white.setFill(); bounds.fill()
        let f: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 22, weight: .medium), .foregroundColor: NSColor.black]
        "거실 에어컨".draw(at: NSPoint(x: 12, y: 8), withAttributes: f); (on ? "켜짐 24도" : "꺼짐").draw(at: NSPoint(x: 12, y: 44), withAttributes: f)
    }
    override func mouseDown(with e: NSEvent) { on.toggle(); needsDisplay = true; say("그림 \(on ? "켜짐" : "꺼짐")") }
    override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true }
}
/// 대화창의 쓰는 칸. 엔터면 보내고 시프트 엔터면 줄을 바꾼다. 접근성으로는 값을 넣지 못해 글쇠로 써야 한다
final class Chat: NSTextView {
    override func doCommand(by s: Selector) {
        guard [#selector(insertNewline(_:)), #selector(insertLineBreak(_:)), #selector(insertNewlineIgnoringFieldEditor(_:))].contains(s) else { return super.doCommand(by: s) }
        if NSApp.currentEvent?.modifierFlags.contains(.shift) == true { insertText("\n", replacementRange: selectedRange()) } else { say("보냄 \(string.replacingOccurrences(of: "\n", with: "/"))"); string = "" }
    }
    override func isAccessibilitySelectorAllowed(_ s: Selector) -> Bool { [#selector(setAccessibilityValue(_:)), #selector(setAccessibilitySelectedText(_:))].contains(s) ? false : super.isAccessibilitySelectorAllowed(s) }
    override func setAccessibilityValue(_ v: Any?) {}
    override func setAccessibilitySelectedText(_ t: String?) {}
}
final class App: NSObject, NSApplicationDelegate, NSTableViewDataSource, NSTableViewDelegate, NSOutlineViewDataSource, NSOutlineViewDelegate, NSTextFieldDelegate {
    var win: NSWindow!; let table = NSTableView(), tree = NSOutlineView(), text = NSTextView(), status = NSTextField(labelWithString: "준비됨")
    let places = ["서울": ["종로구", "마포구"], "부산": ["해운대구"]]
    func applicationDidFinishLaunching(_: Notification) {
        let main = NSMenu(); for (t, l) in [("시험", ["시험 끝내기"]), ("파일", ["새로 만들기", "저장", "", "인쇄"]), ("보기", ["크게", "작게"])] {
            let i = NSMenuItem(title: t, action: nil, keyEquivalent: ""), m = NSMenu(title: t); m.autoenablesItems = false
            for x in l { if x.isEmpty { m.addItem(.separator()); continue }; let c = NSMenuItem(title: x, action: #selector(menu(_:)), keyEquivalent: x == "저장" ? "s" : ""); c.target = self; c.isEnabled = x != "인쇄"; if x == "크게" { c.state = .on }; m.addItem(c) }
            i.submenu = m; main.addItem(i)
        }
        NSApp.mainMenu = main
        win = NSWindow(contentRect: NSRect(x: 160, y: 160, width: 760, height: 700), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false); win.title = "시험 창"
        func b(_ t: String, _ s: Selector) -> NSButton { let x = NSButton(title: t, target: self, action: s); return x }
        func row(_ v: [NSView]) -> NSStackView { let s = NSStackView(views: v); s.orientation = .horizontal; s.spacing = 10; return s }
        let off = b("보내기", #selector(tap(_:))); off.isEnabled = false
        let nameless = NSButton(image: NSImage(size: NSSize(width: 20, height: 20), flipped: false) { NSColor.red.setFill(); $0.fill(); return true }, target: self, action: #selector(tap(_:))); nameless.setAccessibilityIdentifier("btn_send"); nameless.setAccessibilityLabel(""); nameless.identifier = .init("btn_send")
        let check = NSButton(checkboxWithTitle: "알림 받기", target: self, action: #selector(tap(_:)))
        let sw = NSSwitch(); sw.target = self; sw.action = #selector(tap(_:)); sw.setAccessibilityLabel("어두운 화면")
        let r1 = NSButton(radioButtonWithTitle: "왕복", target: self, action: #selector(radio(_:))), r2 = NSButton(radioButtonWithTitle: "편도", target: self, action: #selector(radio(_:))); r1.state = .on
        let pop = NSPopUpButton(); pop.addItems(withTitles: ["서울", "부산", "제주"]); pop.target = self; pop.action = #selector(tap(_:)); pop.setAccessibilityLabel("떠나는 곳")
        let name = NSTextField(string: "홍길동"); name.setAccessibilityLabel("이름"); name.delegate = self; name.target = self; name.action = #selector(enter(_:)); name.widthAnchor.constraint(equalToConstant: 140).isActive = true
        let find = NSSearchField(); find.placeholderString = "찾을 말"; find.widthAnchor.constraint(equalToConstant: 140).isActive = true
        let pw = NSSecureTextField(string: "topsecret77"); pw.setAccessibilityLabel("비밀번호"); pw.widthAnchor.constraint(equalToConstant: 120).isActive = true; pw.identifier = .init("pw")
        let slide = NSSlider(value: 30, minValue: 0, maxValue: 100, target: self, action: #selector(tap(_:))); slide.setAccessibilityLabel("소리 크기")
        let bar = NSProgressIndicator(); bar.isIndeterminate = false; bar.doubleValue = 40; bar.setAccessibilityLabel("받는 중")
        func scroll(_ v: NSView, _ h: CGFloat) -> NSScrollView { let s = NSScrollView(); s.documentView = v; s.hasVerticalScroller = true; s.heightAnchor.constraint(equalToConstant: h).isActive = true; s.widthAnchor.constraint(greaterThanOrEqualToConstant: 220).isActive = true; return s }
        text.string = "첫 줄입니다.\n둘째 줄입니다."; text.isEditable = true; text.setAccessibilityLabel("메모"); text.isVerticallyResizable = true; text.autoresizingMask = [.width]; text.frame = NSRect(x: 0, y: 0, width: 220, height: 90)
        let chat = Chat(frame: NSRect(x: 0, y: 0, width: 220, height: 40)); chat.isEditable = true; chat.isRichText = false; chat.setAccessibilityLabel("대화"); chat.isVerticallyResizable = true; chat.autoresizingMask = [.width]
        for (n, w) in [("이름", 120.0), ("날짜", 90.0)] { let c = NSTableColumn(identifier: .init(n)); c.title = n; c.width = w; table.addTableColumn(c) }
        table.dataSource = self; table.delegate = self; table.doubleAction = #selector(openRow); table.target = self; table.setAccessibilityLabel("받은 편지")
        let c = NSTableColumn(identifier: .init("곳")); tree.addTableColumn(c); tree.outlineTableColumn = c; tree.headerView = nil; tree.dataSource = self; tree.delegate = self
        let tabs = NSTabView(); for t in ["일반", "소리"] { let i = NSTabViewItem(identifier: t); i.label = t; i.view = NSTextField(labelWithString: "\(t) 설정입니다"); tabs.addTabViewItem(i) }; tabs.heightAnchor.constraint(equalToConstant: 70).isActive = true
        let drawn = Drawn(); drawn.widthAnchor.constraint(equalToConstant: 240).isActive = true; drawn.heightAnchor.constraint(equalToConstant: 80).isActive = true
        let all = NSStackView(views: [NSTextField(labelWithString: "안녕하세요. 시험 창입니다."), status,
            row([b("저장", #selector(tap(_:))), b("지우기", #selector(ask)), b("종이 붙이기", #selector(sheet)), b("멈추기", #selector(hang)), off, nameless]),
            row([check, sw, r1, r2, pop]), row([name, find, pw] + (CommandLine.arguments.contains("--nopw") ? [] : [])), row([slide, bar, scroll(chat, 40)]),
            row([scroll(text, 90), scroll(tree, 90)]), scroll(table, 110), tabs, drawn])
        if CommandLine.arguments.contains("--nopw") { pw.removeFromSuperview() }
        all.orientation = .vertical; all.alignment = .leading; all.spacing = 10; all.edgeInsets = NSEdgeInsets(top: 14, left: 14, bottom: 14, right: 14)
        win.contentView = all; win.center(); win.makeKeyAndOrderFront(nil)
        if !CommandLine.arguments.contains("--quiet") { NSApp.activate(ignoringOtherApps: true) }
        say("준비 \(ProcessInfo.processInfo.processIdentifier)")
    }
    func note(_ s: String) { say(s); status.stringValue = s }
    @objc func tap(_ x: NSControl) { let n = (x as? NSPopUpButton)?.titleOfSelectedItem ?? (x as? NSButton)?.title ?? ""; note("누름 \(n.isEmpty ? (x as? NSSlider).map { "소리 \(Int($0.doubleValue))" } ?? (x is NSSwitch ? "스위치 \((x as! NSSwitch).state == .on)" : "이름 없는 것") : n)") }
    @objc func radio(_ x: NSButton) { note("고름 \(x.title)") }
    @objc func menu(_ x: NSMenuItem) { note("메뉴 \(x.title)") }
    @objc func enter(_ x: NSTextField) { note("엔터 \(x.stringValue)") }
    @objc func openRow() { note("열기 \(table.clickedRow)") }
    @objc func hang() { note("멈춤"); DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { Thread.sleep(forTimeInterval: 20); say("풀림") } }
    @objc func ask() { let a = NSAlert(); a.messageText = "정말 지울까요?"; a.informativeText = "지우면 되돌릴 수 없습니다."; a.addButton(withTitle: "지우기"); a.addButton(withTitle: "그만두기"); let r = a.runModal(); note(r == .alertFirstButtonReturn ? "지웠음" : "안 지움") }
    @objc func sheet() { let a = NSAlert(); a.messageText = "종이 위의 물음"; a.addButton(withTitle: "확인"); a.addButton(withTitle: "취소"); a.beginSheetModal(for: win) { r in self.note(r == .alertFirstButtonReturn ? "종이 확인" : "종이 취소") } }
    func numberOfRows(in t: NSTableView) -> Int { 100 }
    func tableView(_ t: NSTableView, viewFor c: NSTableColumn?, row: Int) -> NSView? { NSTextField(labelWithString: c?.title == "이름" ? "편지 \(row + 1)" : "12월 \(row % 28 + 1)일") }
    func tableViewSelectionDidChange(_: Notification) { say("줄 \(table.selectedRow + 1)") }
    func outlineView(_ o: NSOutlineView, numberOfChildrenOfItem i: Any?) -> Int { i == nil ? places.count : places[i as! String]?.count ?? 0 }
    func outlineView(_ o: NSOutlineView, child n: Int, ofItem i: Any?) -> Any { i == nil ? places.keys.sorted(by: >)[n] : places[i as! String]![n] }
    func outlineView(_ o: NSOutlineView, isItemExpandable i: Any) -> Bool { places[i as! String] != nil }
    func outlineView(_ o: NSOutlineView, viewFor c: NSTableColumn?, item: Any) -> NSView? { NSTextField(labelWithString: item as! String) }
    func controlTextDidChange(_ n: Notification) { say("글 \((n.object as! NSTextField).stringValue)") }
    func applicationShouldTerminateAfterLastWindowClosed(_: NSApplication) -> Bool { true }
}
let a = NSApplication.shared, d = App(); a.delegate = d; a.setActivationPolicy(.regular); a.run()
