// 맥에서 다른 프로그램의 화면을 읽고 누르는 손. 두뇌가 부를 때만 화면을 보고, 읽은 것은 메모리에만 둔다.
// 한 줄에 부탁 하나, 한 줄에 답 하나. 약속은 desktop/hands/README.md에 있고, 윈도우판(win/Hands.cs)과 똑같이 답한다.
import Carbon.HIToolbox
import Cocoa
import ScreenCaptureKit
import Vision

typealias Obj = [String: Any]
struct Oops: Error { let why: String; init(_ why: String) { self.why = why } }
let CHANGED = "화면이 바뀌었습니다. 화면을 다시 읽으세요.", SILENT = "프로그램이 대답하지 않습니다.", LOCKED = "컴퓨터 화면이 잠겨 있습니다."

@_silgen_name("_AXUIElementGetWindow") func axWindowNumber(_ e: AXUIElement, _ n: UnsafeMutablePointer<CGWindowID>) -> AXError
func number(_ e: AXUIElement) -> CGWindowID { var n: CGWindowID = 0; return axWindowNumber(e, &n) == .success ? n : 0 }
func pause(_ s: Double) { Thread.sleep(forTimeInterval: s) }
/// 지금 하는 부탁의 차례. 늦게 끝난 지난 부탁이 뒤늦게 누르거나 번호를 바꾸지 못하게 한다
var turn = 0
func mine() throws { if (Thread.current.threadDictionary["turn"] as? Int ?? turn) != turn { throw Oops(SILENT) } }

/// 눈에 보이지 않는 글자를 빼고 빈칸을 하나로 줄인다
func clean(_ s: String?) -> String {
    guard let s, !s.isEmpty else { return "" }
    var out = "", gap = false
    for c in s.unicodeScalars {
        if c.properties.isWhitespace { gap = true; continue }
        switch c.value { case 0x200B...0x200F, 0x202A...0x202E, 0x2060...0x2064, 0xFEFF, 0xFFFC, 0xAD: continue; case 0xE000...0xF8FF, 0xF0000...0x10FFFF: gap = true; continue; default: break }
        if c.value < 32 { gap = true; continue }
        if gap && !out.isEmpty { out += " " }; gap = false; out.unicodeScalars.append(c)
    }
    return out
}

// ── 화면 요소 하나 ──
/// 한 번 물을 때마다 저쪽 프로그램에 다녀와야 해서, 쓸 것을 한꺼번에 받는다
struct Node {
    let e: AXUIElement
    private let got: [String: AnyObject]
    static var stalls = 0
    private static let names = ["AXRole", "AXSubrole", "AXTitle", "AXDescription", "AXValue", "AXEnabled", "AXFocused", "AXSelected", "AXPosition", "AXSize", "AXChildren", "AXPlaceholderValue", "AXHelp", "AXIdentifier", "AXTitleUIElement", "AXRoleDescription", "AXExpanded", "AXVisibleRows", "AXRows", "AXValueDescription", "AXMenuItemMarkChar", "AXVerticalScrollBar", "AXHorizontalScrollBar", "AXMaxValue"]

    init?(_ e: AXUIElement) throws {
        var out: CFArray?; let t = Date()
        let r = AXUIElementCopyMultipleAttributeValues(e, Node.names as CFArray, AXCopyMultipleAttributeOptions(), &out)
        if r == .cannotComplete, Date().timeIntervalSince(t) > 1.2 { Node.stalls += 1; if Node.stalls > 1 { throw Oops(SILENT) } }
        guard r == .success, let l = out as? [AnyObject] else { return nil }
        var d: [String: AnyObject] = [:]
        for (k, v) in zip(Node.names, l) where !(v is NSNull) { if CFGetTypeID(v) == AXValueGetTypeID(), AXValueGetType(v as! AXValue) == .axError { continue }; d[k] = v }
        self.e = e; got = d
    }
    func str(_ k: String) -> String { let v = got[k]; return (v as? String) ?? (v as? NSAttributedString)?.string ?? "" }
    func num(_ k: String) -> Double? { (got[k] as? NSNumber)?.doubleValue }
    func one(_ k: String) -> AXUIElement? { guard let v = got[k], CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! AXUIElement) }
    func all(_ k: String) -> [AXUIElement] { (got[k] as? [AnyObject])?.filter { CFGetTypeID($0) == AXUIElementGetTypeID() }.map { $0 as! AXUIElement } ?? [] }
    var role: String { str("AXRole") }
    var sub: String { str("AXSubrole") }
    var kids: [AXUIElement] { all("AXChildren") }
    var on: Bool { num("AXValue") == 1 }
    var box: CGRect {
        guard let p = got["AXPosition"], let s = got["AXSize"], CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return .zero }
        var o = CGPoint.zero, z = CGSize.zero; AXValueGetValue(p as! AXValue, .cgPoint, &o); AXValueGetValue(s as! AXValue, .cgSize, &z); return CGRect(origin: o, size: z)
    }
    /// 저쪽이 붙여 둔 이름
    var name: String {
        for k in ["AXTitle", "AXDescription"] { let s = clean(str(k)); if !s.isEmpty { return s } }
        if let t = one("AXTitleUIElement"), let m = try? Node(t) { let s = clean(m.str("AXValue")); return s.isEmpty ? clean(m.str("AXTitle")) : s }
        return ""
    }
}
/// 네모만 가볍게 묻는다
func rect(_ e: AXUIElement) -> CGRect? {
    var out: CFArray?; guard AXUIElementCopyMultipleAttributeValues(e, ["AXPosition", "AXSize"] as CFArray, AXCopyMultipleAttributeOptions(), &out) == .success, let l = out as? [AnyObject], l.count == 2, l.allSatisfy({ CFGetTypeID($0) == AXValueGetTypeID() && AXValueGetType($0 as! AXValue) != .axError }) else { return nil }
    var o = CGPoint.zero, z = CGSize.zero; AXValueGetValue(l[0] as! AXValue, .cgPoint, &o); AXValueGetValue(l[1] as! AXValue, .cgSize, &z); return CGRect(origin: o, size: z)
}
/// 크롬과 엣지는 화면 밖에 있는 것을 가장자리에 붙은 실금으로 알려 준다. -1 이미 지나간 것, 1 아직 안 나온 것, 0 보이거나 모르는 것
func off(_ r: CGRect, _ v: CGRect) -> Int {
    if r.width <= 0, r.height <= 0 { return 0 }
    if r.height <= 1 { if r.minY >= v.maxY - 3 { return 1 }; if r.maxY <= v.minY + 3 { return -1 } }
    if r.width <= 1 { if r.minX >= v.maxX - 3 { return 1 }; if r.maxX <= v.minX + 3 { return -1 } }
    return 0
}
/// 속까지 화면 밖인지. 높이가 없는 상자에 보이는 것이 들어 있을 때가 있다
func gone(_ n: Node, _ v: CGRect, _ depth: Int = 0) -> Bool {
    if off(n.box, v) == 0 { return false }; let k = n.kids; if k.isEmpty || depth > 2 { return true }
    for e in k.count == 1 ? [k[0]] : [k[0], k[k.count - 1]] { if let c = try? Node(e), !gone(c, v, depth + 1) { return false } }
    return true
}
func get(_ e: AXUIElement, _ k: String) -> AnyObject? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func child(_ e: AXUIElement, _ k: String) -> AXUIElement? { guard let v = get(e, k), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! AXUIElement) }
@discardableResult func set(_ e: AXUIElement, _ k: String, _ v: AnyObject) -> Bool { AXUIElementSetAttributeValue(e, k as CFString, v) == .success }
func actions(_ e: AXUIElement) -> [String] { var a: CFArray?; return AXUIElementCopyActionNames(e, &a) == .success ? (a as? [String]) ?? [] : [] }
/// 누르면 대화 상자가 떠서 돌아오지 않는 버튼이 있다. 기다리다 말고 화면을 보면 된다. stuck은 그렇게 두고 온 것이 있다는 뜻이다
var stuck = false
func act(_ e: AXUIElement, _ a: String) -> Bool {
    if (try? mine()) == nil { return false }
    let done = DispatchSemaphore(value: 0); var r = AXError.success
    Thread.detachNewThread { let x = AXUIElementPerformAction(e, a as CFString); r = x; done.signal() }
    stuck = done.wait(timeout: .now() + 1.5) == .timedOut; return stuck || r == .success || r == .cannotComplete
}

// ── 어느 창을 보나 ──
var skip: Set<pid_t> = []      // 말로 자신
var lastApp: pid_t = 0         // 말로 바로 전에 쓰시던 프로그램. 전체 화면이던 창은 화면 목록에 안 나와서 따로 기억한다
var only: pid_t = 0            // 시험할 때만. 이 프로그램의 창 말고는 보지 않는다
/// 허락을 묻는 창처럼, 앞에 있는 프로그램과 상관없이 먼저 답해야 하는 창
let ASKING: Set<String> = ["com.apple.UserNotificationCenter", "com.apple.SecurityAgent", "com.apple.coreservices.uiagent", "com.apple.accessibility.universalAccessAuthWarn", "com.apple.LocalAuthentication.UIAgent", "com.apple.CoreLocationAgent"]

struct Win { let wid: CGWindowID, pid: pid_t, layer: Int, box: CGRect }
/// 화면에 보이는 창들. 앞에서부터
func shown() -> [Win] {
    guard let l = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Obj] else { return [] }
    return l.compactMap { w in
        guard let n = w[kCGWindowNumber as String] as? CGWindowID, let p = w[kCGWindowOwnerPID as String] as? pid_t, let y = w[kCGWindowLayer as String] as? Int, let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return nil }
        if skip.contains(p) || (w[kCGWindowAlpha as String] as? Double ?? 1) < 0.05 { return nil }
        return Win(wid: n, pid: p, layer: y, box: r)
    }
}
func locked() -> Bool { ((CGSessionCopyCurrentDictionary() as? Obj)?["CGSSessionScreenIsLocked"] as? Bool ?? false) }
func app(_ pid: pid_t) -> NSRunningApplication? { NSRunningApplication(processIdentifier: pid) }
func frontPid() -> pid_t {
    if let a = child(AXUIElementCreateSystemWide(), "AXFocusedApplication") { var p: pid_t = 0; AXUIElementGetPid(a, &p); if p > 0 { return p } }
    return NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0
}
/// 그 프로그램에서 지금 쓰시는 창. 창에 딸린 대화 상자가 떠 있으면 그것
func window(_ pid: pid_t, _ wid: CGWindowID = 0) -> AXUIElement? {
    let a = AXUIElementCreateApplication(pid)
    let l = (get(a, "AXWindows") as? [AnyObject])?.map { $0 as! AXUIElement } ?? []
    let some = wid > 0 ? l.first { number($0) == wid } : [child(a, "AXFocusedWindow"), child(a, "AXMainWindow"), l.first].compactMap { $0 }.first { get($0, "AXRole") as? String == "AXWindow" || get($0, "AXRole") as? String == "AXSheet" }
    guard var w = some, get(w, "AXMinimized") as? Bool != true else { return nil }
    while let s = (get(w, "AXChildren") as? [AnyObject])?.map({ $0 as! AXUIElement }).first(where: { get($0, "AXRole") as? String == "AXSheet" }) { w = s }
    return w
}
/// 멈춘 프로그램은 물을 때마다 한참 기다리게 한다. 먼저 한 가지만 물어보고, 두 번 대답이 없으면 그렇다고 말한다
func awake(_ pid: pid_t) throws {
    var v: CFTypeRef?
    for _ in 0..<(stuck ? 1 : 2) { let t = Date(); if AXUIElementCopyAttributeValue(AXUIElementCreateApplication(pid), "AXRole" as CFString, &v) != .cannotComplete || Date().timeIntervalSince(t) < 1.2 { return } }
    throw Oops(SILENT)
}
func target() throws -> (pid: pid_t, win: AXUIElement)? {
    if only > 0 { return window(only).map { (only, $0) } }
    if locked() { throw Oops(LOCKED) }
    if !AXIsProcessTrusted() { throw Oops("다른 프로그램의 화면을 보는 것이 아직 허락되지 않았습니다.") }
    let l = shown()
    if let q = l.first(where: { w in ASKING.contains(app(w.pid)?.bundleIdentifier ?? "") }), let w = window(q.pid) { return (q.pid, w) }
    let f = frontPid(), pid = skip.contains(f) || f == 0 ? lastApp : f
    if pid > 0, app(pid)?.isTerminated == false { try awake(pid); if let w = window(pid) { return (pid, w) } }
    for x in l where x.layer >= 0 && x.layer < 25 && x.box.width > 60 && x.box.height > 40 && app(x.pid)?.activationPolicy == .regular { if (try? awake(x.pid)) != nil, let w = window(x.pid, x.wid) { return (x.pid, w) } }
    return nil
}
/// 그 창을 정말 앞으로 가져왔는지까지 본다. 글쇠가 엉뚱한 곳에 들어가면 안 된다
@discardableResult func bring(_ pid: pid_t, _ win: AXUIElement?) -> Bool {
    if let win { set(win, "AXMinimized", false as CFBoolean); AXUIElementPerformAction(win, "AXRaise" as CFString); set(win, "AXMain", true as CFBoolean) }
    for i in 0..<12 {
        if frontPid() == pid { return true }
        if i % 4 == 0 { set(AXUIElementCreateApplication(pid), "AXFrontmost", true as CFBoolean); app(pid)?.activate(options: [.activateIgnoringOtherApps]) }
        pause(0.1)
    }
    return frontPid() == pid
}

// ── 화면 읽기 ──
let CONTROL = ["AXButton": "버튼", "AXMenuButton": "버튼", "AXPopUpButton": "선택 상자", "AXCheckBox": "체크", "AXRadioButton": "라디오", "AXLink": "링크", "AXTextField": "입력칸", "AXTextArea": "입력칸", "AXComboBox": "입력칸", "AXSlider": "입력칸", "AXDateField": "입력칸", "AXTimeField": "입력칸", "AXDateTimeArea": "입력칸", "AXDisclosureTriangle": "버튼", "AXColorWell": "버튼", "AXSwitch": "스위치", "AXTab": "탭", "AXDockItem": "버튼"]
let NAMED = ["AXCloseButton": "닫기", "AXMinimizeButton": "최소화", "AXZoomButton": "창 크기 바꾸기", "AXFullScreenButton": "전체 화면", "AXToolbarButton": "도구 막대", "AXIncrementArrow": "올리기", "AXDecrementArrow": "내리기", "AXIncrementPage": "올리기", "AXDecrementPage": "내리기", "AXSearchField": "검색"]
let INLINE: Set<String> = ["AXStrongStyleGroup", "AXEmphasisStyleGroup", "AXCodeStyleGroup", "AXMarkStyleGroup", "AXDeleteStyleGroup", "AXInsertStyleGroup", "AXSubscriptStyleGroup", "AXSuperscriptStyleGroup", "AXTimeGroup"]
let IGNORE: Set<String> = ["AXScrollBar", "AXSplitter", "AXGrowArea", "AXRuler", "AXRulerMarker", "AXMatte", "AXValueIndicator", "AXHandle", "AXColumn", "AXLevelIndicator", "AXRelevanceIndicator"]

final class Screen {
    let pid: pid_t, win: AXUIElement, wid: CGWindowID, box: CGRect, window: String
    private(set) var items: [Obj] = [], nodes: [AXUIElement?] = [nil], spots: [Int: CGPoint] = [:]
    /// 화면이 넘어갔는지 견줄 자리들
    var places: [String] { items.enumerated().filter { $0.element["bar"] == nil }.prefix(40).map { "\($0.element["label"] ?? "") \($0.element["y"] ?? "")" } }
    private(set) var more = false, secret = false, empty = false // empty: 인터넷 화면이 있는데 속이 비어 있다
    private var past = false // 방금 본 것이 실금으로만 남은, 화면 밖의 것이었다
    private var chars = 0, line = "", lineHead = false, lineAt: AXUIElement?
    private let stop = Date().addingTimeInterval(5)
    private struct At { var clip: CGRect, bar = false, web = false, head = false, scrolls = false }

    init(_ pid: pid_t, _ win: AXUIElement) throws {
        guard let n = try Node(win) else { throw Oops(CHANGED) }
        self.pid = pid; self.win = win; wid = number(win); box = n.box; window = n.name
    }
    var json: Obj { let a = app(pid); var o: Obj = ["title": a?.localizedName ?? "", "app": a?.bundleIdentifier ?? "", "window": window, "wid": Int(wid), "items": items, "more": more]; if spots.count > 0 || seen { o["seen"] = true }; return o }
    var seen = false
    /// 창에서 가장 큰 인터넷 화면과, 그 가운데 지금 보이는 자리
    private(set) var web: (e: AXUIElement, view: CGRect)?
    func role(_ id: Int) -> String { id > 0 && id <= items.count ? items[id - 1]["role"] as? String ?? "" : "" }

    func read() throws {
        if let m = menu() { try walk(m, At(clip: .infinite)); flush(At(clip: .infinite)); return }
        guard let n = try Node(win) else { throw Oops(CHANGED) }
        let at = At(clip: box.width > 1 ? box : .infinite)
        // 창 위에 떠 있는 작은 상자(풍선, 고르는 목록)가 먼저다
        let kids = n.kids, over = kids.filter { get($0, "AXRole") as? String == "AXPopover" }
        for k in over + kids.filter({ k in !over.contains { CFEqual($0, k) } }) { try walk(k, over.contains { CFEqual($0, k) } ? At(clip: .infinite) : at) }
        flush(at)
        if n.role == "AXWindow", let b = child(AXUIElementCreateApplication(pid), "AXMenuBar"), let m = try Node(b) { for k in m.kids.dropFirst() { if let x = try Node(k), !x.name.isEmpty { put(k, "메뉴", x.name, At(clip: .infinite, bar: true), ["tap": true]) } } }
    }
    /// 열려 있는 메뉴
    private func menu() -> AXUIElement? {
        guard let w = shown().first(where: { $0.pid == pid && $0.layer == 101 }) else { return nil }
        var e: AXUIElement?; AXUIElementCopyElementAtPosition(AXUIElementCreateApplication(pid), Float(w.box.midX), Float(w.box.midY), &e)
        for _ in 0..<6 { guard let x = e else { return nil }; if get(x, "AXRole") as? String == "AXMenu" { return x }; e = child(x, "AXParent") }
        return nil
    }
    /// 메뉴 줄의 메뉴는 열지 않고도 속을 읽을 수 있다
    func readMenu(_ e: AXUIElement) throws -> Bool {
        guard let m = try Node(e)?.kids.first, get(m, "AXRole") as? String == "AXMenu" else { return false }
        try walk(m, At(clip: .infinite)); return !items.isEmpty
    }

    @discardableResult private func put(_ e: AXUIElement?, _ role: String, _ label: String, _ at: At, _ add: Obj = [:]) -> Int {
        let id = nodes.count; var o: Obj = ["id": id, "role": role, "label": String(label.prefix(role == "글" ? 500 : 180))]; if at.bar { o["bar"] = true }
        nodes.append(e); items.append(o.merging(add) { $1 }); chars += label.count + 8; return id
    }
    private func say(_ s: String, _ e: AXUIElement, _ at: At) { if clean(s).isEmpty { return }; if line.isEmpty { lineAt = e; lineHead = at.head }; line += " " + s }
    private func flush(_ at: At) {
        let s = clean(line); line = ""
        if !s.isEmpty, items.last?["label"] as? String != s { put(lineAt, lineHead ? "제목" : "글", s, at) } // 바로 앞 버튼 이름의 되풀이는 뺀다
    }
    private func spot(_ r: CGRect) -> Obj { box.width < 1 ? [:] : ["x": max(0, min(100, Int((r.midX - box.minX) * 100 / box.width))), "y": max(0, min(100, Int((r.midY - box.minY) * 100 / box.height)))] }

    private func walk(_ e: AXUIElement, _ from: At, _ depth: Int = 0) throws {
        guard items.count < 260, chars < 9000, Date() < stop else { more = true; return }
        guard depth < 90, let n = try Node(e), !IGNORE.contains(n.role) else { return }
        var at = from; let r = n.box
        if r.width > 1, r.height > 1 {
            let v = r.intersection(at.clip)
            if v.isNull || v.width < 2 || v.height < 2 { if at.scrolls && (r.minY >= at.clip.maxY - 2 || r.minX >= at.clip.maxX - 2) { more = true }; return }
            if ["AXScrollArea", "AXWebArea", "AXTable", "AXOutline", "AXList", "AXBrowser"].contains(n.role) { at.clip = v; at.scrolls = true }
        } else if at.web, gone(n, at.clip) { if off(r, at.clip) > 0 { more = true }; past = true; return }
        if n.sub == "AXSecureTextField" { secret = true }
        if let k = CONTROL[n.role] { flush(at); try control(n, k, at); return }
        switch n.role {
        case "AXStaticText": say(n.str("AXValue").isEmpty ? n.name : n.str("AXValue"), e, at); if !at.web { flush(at) }; return
        case "AXHeading": flush(at); at.head = true; if n.kids.isEmpty { say(n.name, e, at) } else { for k in n.kids { try walk(k, at, depth + 1) }; past = false }; flush(at); return
        case "AXMenuItem": try menuItem(n, at); return
        case "AXRow" where !at.web: flush(at); try row(n, at); return
        case "AXImage":
            // 파인더의 아이콘 보기: 그림 하나가 파일 하나다
            if !at.web, !n.name.isEmpty, actions(e).contains("AXOpen") { flush(at); var o: Obj = ["tap": true]; if n.num("AXSelected") == 1 { o["checked"] = true }; put(e, "항목", n.name, at, o); return }
            if at.web || !n.name.isEmpty, actions(e).contains("AXPress") { flush(at); try control(n, "버튼", at) } else if n.name.count > 1 { say(n.name, e, at); if !at.web { flush(at) } }
            return
        case "AXProgressIndicator", "AXBusyIndicator":
            flush(at); if let v = n.num("AXValue") { let m = n.num("AXMaxValue") ?? 1; put(e, "글", clean("\(n.name) 진행 \(Int(v * 100 / max(m, 0.0001)))퍼센트"), at) }; return
        case "AXIncrementor" where n.kids.isEmpty: flush(at); try control(n, "입력칸", at); return
        case "AXToolbar", "AXMenuBar": at.bar = true
        case "AXWebArea": at.web = true; at.bar = false; if n.kids.isEmpty { empty = true }; if at.clip.width * at.clip.height > (web?.view.width ?? 0) * (web?.view.height ?? 0) { web = (e, at.clip) }
        case "AXScrollArea": if n.one("AXVerticalScrollBar") != nil || n.one("AXHorizontalScrollBar") != nil { flush(at); put(e, "목록", "", at) }
        case "AXGroup", "AXUnknown", "AXCell", "AXLayoutItem", "AXGenericElement":
            // 이름표 없이 누를 수 있게만 만든 상자. 안에 진짜 버튼이 있으면 그 버튼이 따로 나온다
            if n.kids.count < 9, actions(e).contains("AXPress"), try !inner(n, 0) { flush(at); try control(n, "버튼", at); return }
        default: break
        }
        let rows = n.all("AXVisibleRows"), kids = rows.isEmpty ? n.kids : rows
        if !rows.isEmpty, let l = n.all("AXRows").last, let s = rows.last, !CFEqual(l, s) { more = true }
        let block = !INLINE.contains(n.sub)
        if block { flush(at) }
        // 긴 글에는 화면 밖의 것이 수백 개 있다. 잇달아 몇 개를 지나면 네모만 보고 건너뛴다
        var far = 0
        for k in kids {
            if far > 3, let b = rect(k), off(b, at.clip) != 0 { if off(b, at.clip) > 0 { more = true }; continue }
            past = false; try walk(k, at, depth + 1); far = past ? far + 1 : 0
        }
        past = false; if block { flush(at) }
    }
    private func inner(_ n: Node, _ depth: Int) throws -> Bool {
        if depth > 5 { return false }
        for k in n.kids { if let c = try Node(k), try CONTROL[c.role] != nil || inner(c, depth + 1) { return true } }
        return false
    }
    /// 이름이 없으면 안에 든 글로
    private func inside(_ n: Node, _ depth: Int = 0) throws -> String {
        var out: [String] = []
        for k in n.kids.prefix(20) where depth < 8 && out.joined().count < 160 {
            guard let c = try Node(k), CONTROL[c.role] == nil, !IGNORE.contains(c.role) else { continue }
            let s = c.role == "AXStaticText" ? clean(c.str("AXValue").isEmpty ? c.name : c.str("AXValue")) : c.kids.isEmpty ? c.name : try inside(c, depth + 1); if !s.isEmpty, out.last != s { out.append(s) }
        }
        return out.joined(separator: ", ")
    }

    private func control(_ n: Node, _ kind: String, _ from: At) throws {
        var o: Obj = ["tap": true], kind = kind, at = from, name = n.name; let v = clean(n.str("AXValue"))
        if n.sub == "AXSwitch" || n.sub == "AXToggle" { kind = "스위치" }
        if n.sub == "AXTabButton" || kind == "탭" { kind = "탭"; at.bar = true }
        if ["체크", "라디오", "스위치", "탭"].contains(kind) { o["checked"] = n.on || n.num("AXValue") == nil && n.num("AXSelected") == 1 }
        if n.num("AXEnabled") == 0 { o["disabled"] = true }
        if n.num("AXFocused") == 1 { o["focus"] = true }
        if n.role == "AXDisclosureTriangle" { o["open"] = n.on } else if let x = n.num("AXExpanded"), kind == "버튼" || kind == "링크" { o["open"] = x == 1 }
        if kind == "선택 상자" { let s = v.isEmpty ? clean(n.str("AXTitle")) : v; if s == name { name = clean(n.str("AXDescription")) }; if name.isEmpty, let t = n.one("AXTitleUIElement"), let m = try Node(t) { name = clean(m.str("AXValue")) }; if !s.isEmpty { o["value"] = s } }
        if kind == "입력칸" {
            if name.isEmpty { name = clean(n.str("AXPlaceholderValue")) }
            if n.sub == "AXSecureTextField" { o["password"] = true; if name.isEmpty { name = "비밀번호" } }
            else if n.role == "AXSlider" || n.role == "AXIncrementor" { let d = clean(n.str("AXValueDescription")); o["value"] = d.isEmpty ? n.num("AXValue").map { String(format: "%g", ($0 * 100).rounded() / 100) } ?? v : d }
            else if n.role != "AXTextArea", !v.isEmpty { o["value"] = String(v.prefix(200)) }
        }
        if name.isEmpty { name = kind == "입력칸" ? "" : try inside(n) }
        if name.isEmpty { name = NAMED[n.sub] ?? "" }
        if name.isEmpty { name = clean(n.str("AXHelp")) }
        if name.isEmpty { let i = n.str("AXIdentifier"); if !i.isEmpty, !i.hasPrefix("_NS:") { o["hint"] = String(i.prefix(80)) }; if kind != "입력칸" { o.merge(spot(n.box)) { $1 } } }
        if ["AXCloseButton", "AXMinimizeButton", "AXZoomButton", "AXFullScreenButton"].contains(n.sub) { at.bar = true }
        put(n.e, kind, name, at, o)
        if n.role == "AXTextArea" { for p in written(n) { put(n.e, "글", p, at) } }
        // 버튼 안에 또 누를 것이 있을 때가 있다(탭의 닫기 버튼)
        if kind == "탭" || kind == "링크" || n.role == "AXGroup" { for k in n.kids.prefix(12) { if let c = try Node(k), let x = CONTROL[c.role] { try control(c, x, at) } } }
    }
    /// 여러 줄 칸에서 지금 보이는 글. 문단마다
    private func written(_ n: Node) -> [String] {
        var s = n.str("AXValue"), r = CFRange()
        if let v = get(n.e, "AXVisibleCharacterRange"), CFGetTypeID(v) == AXValueGetTypeID(), AXValueGetValue(v as! AXValue, .cfRange, &r), r.length > 0 {
            var t: CFTypeRef?; if AXUIElementCopyParameterizedAttributeValue(n.e, "AXStringForRange" as CFString, v, &t) == .success, let x = t as? String { if r.location + r.length < (s as NSString).length { more = true }; s = x }
        }
        var left = 3000, out: [String] = []
        for p in s.components(separatedBy: .newlines) { let c = clean(p); if c.isEmpty { continue }; if left <= 0 { more = true; break }; out.append(String(c.prefix(500))); left -= c.count }
        return out
    }
    private func menuItem(_ n: Node, _ at: At) throws {
        if n.name.isEmpty { return } // 칸을 나누는 줄
        var o: Obj = ["tap": true]; if n.num("AXEnabled") == 0 { o["disabled"] = true }; if !n.str("AXMenuItemMarkChar").isEmpty { o["checked"] = true }
        put(n.e, n.kids.isEmpty ? "선택지" : "메뉴", n.name, at, o)
    }
    /// 목록의 한 줄. 칸마다 있는 글을 이름으로 합치고, 따로 누를 수 있는 것은 그 뒤에 붙인다
    private func row(_ n: Node, _ at: At) throws {
        var words: [String] = [], pics: [String] = [], own: [(Node, String)] = [], open: Bool?
        func dig(_ e: AXUIElement, _ depth: Int) throws {
            guard depth < 9, let c = try Node(e), !IGNORE.contains(c.role) else { return }
            if c.sub == "AXSecureTextField" { secret = true; own.append((c, "입력칸")); return }
            switch c.role {
            case "AXStaticText", "AXTextField": let s = clean(c.str("AXValue").isEmpty ? c.name : c.str("AXValue")); if !s.isEmpty, words.last != s { words.append(s) }
            case "AXDisclosureTriangle": open = c.on
            case "AXImage": if !c.name.isEmpty { pics.append(c.name) }
            default: if let k = CONTROL[c.role] { own.append((c, k)) } else { if c.kids.isEmpty, !c.name.isEmpty { words.append(c.name) }; for k in c.kids { try dig(k, depth + 1) } }
            }
        }
        for k in n.kids { try dig(k, 0) }
        var o: Obj = ["tap": true]; if n.num("AXSelected") == 1 { o["checked"] = true }; if let open { o["open"] = open }
        let name = (words.isEmpty ? pics : words).joined(separator: ", ")
        if name.isEmpty { if own.count == 1 { try control(own[0].0, own[0].1, at); return }; if n.name.isEmpty { for (c, k) in own { try control(c, k, at) }; return } }
        put(n.e, "항목", name.isEmpty ? n.name : name, at, o)
        for (c, k) in own { try control(c, k, at) }
    }

    /// 그림으로만 된 화면: 찍어서 이 컴퓨터 안에서 글자를 읽고, 그 자리를 누를 수 있게 한다
    func see(_ img: CGImage) throws {
        seen = true
        var known: [CGRect] = [] // 이미 이름으로 읽은 자리의 글자는 되풀이하지 않는다
        for i in items where !((i["label"] as? String) ?? "").isEmpty && i["role"] as? String != "목록" { if let e = nodes[i["id"] as! Int], let n = try Node(e) { known.append(n.box) } }
        for (t, q) in try letters(img) {
            let r = CGRect(x: box.minX + q.minX * box.width, y: box.minY + q.minY * box.height, width: q.width * box.width, height: q.height * box.height), c = CGPoint(x: r.midX, y: r.midY), s = clean(t)
            if s.isEmpty || known.contains(where: { $0.insetBy(dx: -2, dy: -2).contains(c) && $0.width * $0.height < box.width * box.height / 3 }) { continue }
            let id = put(nil, "이미지 글자", s, At(clip: .infinite), ["tap": true].merging(spot(r)) { $1 }); spots[id] = c
        }
    }
    /// 비밀번호 칸이 있는 창은 찍지 않는다. 읽기는 260개에서 멈추니 끝까지 따로 본다
    func hasSecret() throws -> Bool {
        if secret { return true }
        let end = Date().addingTimeInterval(2.5); var q = [win], i = 0
        while i < q.count { if Date() > end { return true }; if let n = try Node(q[i]) { if n.sub == "AXSecureTextField" { return true }; let v = n.all("AXVisibleRows"); q += v.isEmpty ? n.kids : v }; i += 1 }
        return false
    }
    /// 창 안에서 가장 큰 그림
    func biggest() throws -> CGRect? {
        var best = CGRect.zero, q = [win], i = 0; let end = Date().addingTimeInterval(2)
        while i < q.count, Date() < end {
            if let n = try Node(q[i]) { let r = n.box.intersection(box); if n.role == "AXImage", r.width >= box.width / 6, r.height >= box.height / 12, r.width * r.height < box.width * box.height * 0.9, r.width * r.height > best.width * best.height { best = r }; q += n.kids }
            i += 1
        }
        return best.isEmpty ? nil : best
    }
}

// ── 찍기와 글자 읽기 ──
func shot(_ s: Screen) throws -> CGImage {
    if locked() { throw Oops(LOCKED) }
    guard CGPreflightScreenCaptureAccess() else { throw Oops("화면 그림을 보는 것이 아직 허락되지 않았습니다.") }
    var img: CGImage?
    if #available(macOS 14, *) {
        let done = DispatchSemaphore(value: 0)
        Task {
            if let w = try? await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false).windows.first(where: { $0.windowID == s.wid }) {
                let c = SCStreamConfiguration(), k = NSScreen.main?.backingScaleFactor ?? 2; c.width = Int(w.frame.width * k); c.height = Int(w.frame.height * k); c.showsCursor = false; c.ignoreShadowsSingleWindow = true
                img = try? await SCScreenshotManager.captureImage(contentFilter: SCContentFilter(desktopIndependentWindow: w), configuration: c)
            }
            done.signal()
        }
        _ = done.wait(timeout: .now() + 4)
    } else if let f = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage") {
        typealias F = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
        img = unsafeBitCast(f, to: F.self)(.null, 1 << 3, s.wid, 1)?.takeRetainedValue()
    }
    guard let img else { throw Oops("화면을 찍지 못했습니다.") }
    return img
}
/// 이 컴퓨터 안에서만 읽는다. 자리는 0에서 1까지, 위에서부터
func letters(_ img: CGImage) throws -> [(String, CGRect)] {
    let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.usesLanguageCorrection = true; r.recognitionLanguages = ["ko-KR", "en-US"].filter { korean() || $0 != "ko-KR" }
    try VNImageRequestHandler(cgImage: img).perform([r])
    return (r.results ?? []).compactMap { o in o.topCandidates(1).first.map { ($0.string, CGRect(x: o.boundingBox.minX, y: 1 - o.boundingBox.maxY, width: o.boundingBox.width, height: o.boundingBox.height)) } }
}
func korean() -> Bool { (try? VNRecognizeTextRequest().supportedRecognitionLanguages().contains("ko-KR")) ?? false }
func jpeg(_ img: CGImage, _ part: CGRect? = nil) throws -> String {
    let src = part.flatMap { img.cropping(to: $0) } ?? img, k = min(1, 1280 / Double(max(src.width, src.height))), w = max(1, Int(Double(src.width) * k)), h = max(1, Int(Double(src.height) * k))
    guard let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Oops("화면을 찍지 못했습니다.") }
    c.setFillColor(.white); c.fill(CGRect(x: 0, y: 0, width: w, height: h)); c.interpolationQuality = .high; c.draw(src, in: CGRect(x: 0, y: 0, width: w, height: h))
    guard let out = c.makeImage(), let d = NSBitmapImageRep(cgImage: out).representation(using: .jpeg, properties: [.compressionFactor: 0.8]) else { throw Oops("화면을 찍지 못했습니다.") }
    return d.base64EncodedString()
}

// ── 누르기와 쓰기 ──
var cur: Screen?
func look(_ s: Screen? = nil) throws -> Screen {
    Node.stalls = 0
    guard let t = try s.map({ ($0.pid, $0.win) }) ?? target().map({ ($0.pid, $0.win) }) else { throw None() }
    let a = AXUIElementCreateApplication(t.0); set(a, "AXManualAccessibility", true as CFBoolean) // 일렉트론으로 만든 프로그램은 이 말을 들어야 속을 보여 준다
    var out = try Screen(t.0, t.1); try out.read()
    // 크롬과 엣지는 화면 낭독기가 있다고 알려야 속을 보여 준다. 그려질 때까지 기다린다
    for i in 0..<8 where out.empty || out.items.isEmpty { if out.empty, i == 0 { set(a, "AXEnhancedUserInterface", true as CFBoolean) }; if out.items.isEmpty && i > 3 { break }; pause(0.4); out = try Screen(t.0, t.1); try out.read() }
    return out
}
struct None: Error {}
struct Busy: Error { let pid: pid_t }
func none() -> Obj { ["title": "바탕 화면", "app": "", "window": "", "items": [Obj](), "more": false, "none": true] }

/// 행동한 뒤의 화면. 두 번 읽어 같을 때까지, 길어도 2.5초
func after(_ pid: pid_t = 0) throws -> Screen {
    pause(0.3); let end = Date().addingTimeInterval(2.2); var a: Screen?
    do {
        do { a = try look() } catch let e as Oops where e.why == SILENT { throw e } catch {} // 창이 막 바뀌는 중이면 한 번 더 본다
        while Date() < end { pause(0.35); let b = try look(); if let a, same(a, b) { return b }; a = b }
        return try a ?? look()
    } catch let e as Oops where e.why == SILENT { throw Busy(pid: pid > 0 ? pid : frontPid()) } // 누르기는 했다. 못 했다고 말하면 두 번 누르시게 된다
}
func same(_ a: Screen, _ b: Screen) -> Bool { a.wid == b.wid && a.items.count == b.items.count && zip(a.items, b.items).allSatisfy { $0["label"] as? String == $1["label"] as? String && $0["value"] as? String == $1["value"] as? String && $0["checked"] as? Bool == $1["checked"] as? Bool } }

func node(_ id: Int) throws -> (Screen, Node) {
    guard let s = cur, id > 0, id < s.nodes.count, let e = s.nodes[id], let n = try Node(e), !n.role.isEmpty else { throw Oops(CHANGED) }
    return (s, n)
}
func tap(_ id: Int) throws -> Screen {
    try mine(); if let s = cur, let p = s.spots[id] { try click(p, s); pause(0.4); return try see() }
    let (s, n) = try node(id), kind = s.role(id)
    if n.num("AXEnabled") == 0 { throw Oops("지금은 누를 수 없는 버튼입니다.") }
    if n.role == "AXMenuBarItem" || n.role == "AXMenuItem" && !n.kids.isEmpty { let m = try Screen(s.pid, s.win); if try m.readMenu(n.e) { return m } }
    if kind == "항목" { try open(n, s); return try after() }
    if kind == "입력칸", n.role != "AXSlider" { if !set(n.e, "AXFocused", true as CFBoolean) { try click(CGPoint(x: n.box.midX, y: n.box.midY), s) }; return try after() }
    // 이름표에 가려 진짜 누를 것이 위에 있을 때가 있다
    var e: AXUIElement? = n.e
    for _ in 0..<5 { guard let x = e else { break }; if let a = ["AXPress", "AXPick"].first(where: actions(x).contains), act(x, a) { return try after() }; e = child(x, "AXParent"); if let y = e, get(y, "AXRole") as? String == "AXWindow" { break } }
    if n.box.width < 1 { throw Oops("누르지 못했습니다.") }
    try click(CGPoint(x: n.box.midX, y: n.box.midY), s); return try after()
}
/// 목록의 한 줄을 연다. 여는 법을 알려 주는 것이 없으면 고르고, 이미 골라 둔 것이면 두 번 누른다
func open(_ n: Node, _ s: Screen) throws {
    var q = [n.e], i = 0
    while i < q.count, i < 40 { let a = actions(q[i]); if a.contains("AXOpen"), act(q[i], "AXOpen") { return }; q += (try Node(q[i]))?.kids ?? []; i += 1 }
    if n.num("AXSelected") != 1, set(n.e, "AXSelected", true as CFBoolean) { return }
    if actions(n.e).contains("AXPress"), act(n.e, "AXPress") { return }
    try click(CGPoint(x: n.box.midX, y: n.box.midY), s, 2)
}
/// 진짜 마우스로 누른다. 누를 자리가 다른 창에 가려 있으면 누르지 않는다
func click(_ p: CGPoint, _ s: Screen, _ times: Int = 1) throws {
    if locked() { throw Oops(LOCKED) }
    guard bring(s.pid, s.win) else { throw Oops("그 창을 앞으로 가져오지 못해서 누르지 않았습니다.") }
    pause(0.15); try mine()
    if let top = owner(p), top != s.pid { throw Oops("그 자리가 다른 창에 가려 있어서 누르지 않았습니다.") }
    let was = CGEvent(source: nil)?.location
    for i in 1...times { for t in [CGEventType.leftMouseDown, .leftMouseUp] { let e = CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left); e?.setIntegerValueField(.mouseEventClickState, value: Int64(i)); e?.post(tap: .cghidEventTap); pause(0.05) } }
    pause(0.1); if let was { CGWarpMouseCursorPosition(was) }
}
/// 그 자리를 누르면 받을 프로그램. 말로의 창도 센다. 독(Dock)처럼 화면을 다 덮지만 비어 있는 창이 있어서, 자리에 무엇이 있는지를 먼저 묻는다
func owner(_ p: CGPoint) -> pid_t? {
    var e: AXUIElement?, n: pid_t = 0
    if AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &e) == .success, let e, AXUIElementGetPid(e, &n) == .success, n > 0 { return n }
    let l = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Obj] ?? []
    for w in l { if (w[kCGWindowAlpha as String] as? Double ?? 1) > 0.05, let y = w[kCGWindowLayer as String] as? Int, y < 20 || y == 101, let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b), r.contains(p) { return w[kCGWindowOwnerPID as String] as? pid_t } }
    return nil
}

func type(_ id: Int, _ text: String, _ enter: Bool) throws -> Screen {
    try mine(); let (s, n) = try node(id)
    if n.sub == "AXSecureTextField" { throw Oops("비밀번호 칸에는 쓰지 않습니다.") }
    if n.num("AXEnabled") == 0 { throw Oops("지금은 쓸 수 없는 칸입니다.") }
    if n.role == "AXPopUpButton" { try choose(n, text); return try after() }
    guard s.role(id) == "입력칸" || n.role == "AXTextArea" else { throw Oops("쓸 수 있는 칸이 아닙니다. 먼저 눌러 보세요.") }
    if n.role == "AXSlider" || n.role == "AXIncrementor" { guard let v = Double(text.filter { "0123456789.-".contains($0) }), set(n.e, "AXValue", v as NSNumber) else { throw Oops("숫자로 정하지 못했습니다.") }; return try after() }
    let many = n.role == "AXTextArea", flat = text.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n") // 탭을 치면 다음 칸으로 넘어가 나머지를 딴 데에 쓰게 된다. 한 줄 칸에서는 줄 바꿈도 빈칸으로
    var plain = String.UnicodeScalarView(); for c in flat.unicodeScalars { plain.append(c == "\n" && many ? c : c.value < 32 || c.value == 127 ? " " : c) }; let text = String(plain)
    set(n.e, "AXFocused", true as CFBoolean)
    if !write(n, text) {
        guard bring(s.pid, s.win), set(n.e, "AXFocused", true as CFBoolean) || get(n.e, "AXFocused") as? Bool == true else { throw Oops("쓰지 못했습니다.") }
        for i in 0... { if spot(s.pid, n.e) != false { break }; if i > 5 { throw Oops("그 칸으로 커서를 옮기지 못했습니다.") }; pause(0.1) }
        if n.role != "AXTextArea" { try press("cmd+a") }
        try keys(text)
    }
    if enter { guard bring(s.pid, s.win) else { throw Oops("썼지만 엔터는 누르지 못했습니다.") }; set(n.e, "AXFocused", true as CFBoolean); pause(0.1); if spot(s.pid, n.e) == false { throw Oops("썼지만 엔터는 누르지 못했습니다.") }; try press("enter") }
    return try after()
}
/// 접근성 길로 쓰고, 정말 들어갔는지 다시 읽어 본다. 여러 줄 칸은 있던 글을 두고 커서 자리에 넣는다
func write(_ n: Node, _ text: String) -> Bool {
    func now() -> String { (get(n.e, "AXValue") as? String) ?? "" }
    func can(_ k: String) -> Bool { var b: DarwinBoolean = false; return AXUIElementIsAttributeSettable(n.e, k as CFString, &b) == .success && b.boolValue }
    func took(_ want: String) -> Bool { for _ in 0..<5 { if now() == want { return true }; pause(0.08) }; return false }
    if n.role != "AXTextArea" { return can("AXValue") && set(n.e, "AXValue", text as CFString) && took(text) }
    let old = now() as NSString; var r = CFRange(location: old.length, length: 0)
    if let v = get(n.e, "AXSelectedTextRange"), CFGetTypeID(v) == AXValueGetTypeID() { AXValueGetValue(v as! AXValue, .cfRange, &r) }
    if r.location < 0 || r.location + r.length > old.length { r = CFRange(location: old.length, length: 0) }
    let want = old.replacingCharacters(in: NSRange(location: r.location, length: r.length), with: text)
    if can("AXSelectedText"), set(n.e, "AXSelectedText", text as CFString), took(want) { return true }
    return now() == old as String && can("AXValue") && set(n.e, "AXValue", want as CFString) && took(want)
}
/// 고르는 상자: 열어서 같은 이름을 누른다
func choose(_ n: Node, _ text: String) throws {
    let want = clean(text); if clean(n.str("AXValue")) == want { return }
    _ = act(n.e, "AXPress"); var l: [Node] = [], menu: AXUIElement?
    for _ in 0..<15 { pause(0.1); if let m = try Node(n.e)?.kids.first(where: { get($0, "AXRole") as? String == "AXMenu" }) { menu = m; l = try Node(m)?.kids.compactMap { try Node($0) } ?? []; if !l.isEmpty { break } } }
    if let x = l.first(where: { $0.name == want }) ?? l.first(where: { $0.name.contains(want) }) { _ = act(x.e, "AXPress"); return }
    // 없는 이름이면 열어 둔 목록을 도로 닫는다
    if let m = menu { _ = act(m, "AXCancel"); for _ in 0..<8 { pause(0.1); if try Node(n.e)?.kids.contains(where: { get($0, "AXRole") as? String == "AXMenu" }) != true || !shown().contains(where: { $0.layer == 101 }) { break } }; if shown().contains(where: { $0.layer == 101 }) { try press("esc"); pause(0.2) } }
    throw Oops(l.isEmpty ? "고를 목록이 열리지 않았습니다." : "그런 이름이 없습니다. 고를 수 있는 것: \(l.map(\.name).filter { !$0.isEmpty }.prefix(20).joined(separator: ", "))")
}
let KEYS: [String: Int] = ["enter": kVK_Return, "esc": kVK_Escape, "tab": kVK_Tab, "space": kVK_Space, "backspace": kVK_Delete, "delete": kVK_ForwardDelete, "up": kVK_UpArrow, "down": kVK_DownArrow, "left": kVK_LeftArrow, "right": kVK_RightArrow, "home": kVK_Home, "end": kVK_End, "pageup": kVK_PageUp, "pagedown": kVK_PageDown,
    "f1": kVK_F1, "f2": kVK_F2, "f3": kVK_F3, "f4": kVK_F4, "f5": kVK_F5, "f6": kVK_F6, "f7": kVK_F7, "f8": kVK_F8, "f9": kVK_F9, "f10": kVK_F10, "f11": kVK_F11, "f12": kVK_F12,
    "a": kVK_ANSI_A, "b": kVK_ANSI_B, "c": kVK_ANSI_C, "d": kVK_ANSI_D, "e": kVK_ANSI_E, "f": kVK_ANSI_F, "g": kVK_ANSI_G, "h": kVK_ANSI_H, "i": kVK_ANSI_I, "j": kVK_ANSI_J, "k": kVK_ANSI_K, "l": kVK_ANSI_L, "m": kVK_ANSI_M, "n": kVK_ANSI_N, "o": kVK_ANSI_O, "p": kVK_ANSI_P, "q": kVK_ANSI_Q, "r": kVK_ANSI_R, "s": kVK_ANSI_S, "t": kVK_ANSI_T, "u": kVK_ANSI_U, "v": kVK_ANSI_V, "w": kVK_ANSI_W, "x": kVK_ANSI_X, "y": kVK_ANSI_Y, "z": kVK_ANSI_Z,
    "0": kVK_ANSI_0, "1": kVK_ANSI_1, "2": kVK_ANSI_2, "3": kVK_ANSI_3, "4": kVK_ANSI_4, "5": kVK_ANSI_5, "6": kVK_ANSI_6, "7": kVK_ANSI_7, "8": kVK_ANSI_8, "9": kVK_ANSI_9, "+": kVK_ANSI_Equal, "=": kVK_ANSI_Equal, "-": kVK_ANSI_Minus, ",": kVK_ANSI_Comma, ".": kVK_ANSI_Period, "/": kVK_ANSI_Slash, "[": kVK_ANSI_LeftBracket, "]": kVK_ANSI_RightBracket]
/// 앞에 온 창에만 쓴다. 부르기 전에 bring으로 확인한다
func press(_ combo: String) throws {
    if locked() { throw Oops(LOCKED) }; try mine()
    var flags: CGEventFlags = [], code: Int?
    for k in combo.lowercased().split(separator: "+").map({ $0.trimmingCharacters(in: .whitespaces) }) {
        switch k { case "cmd", "win", "command": flags.insert(.maskCommand); case "ctrl", "control": flags.insert(.maskControl); case "alt", "option": flags.insert(.maskAlternate); case "shift": flags.insert(.maskShift); default: code = KEYS[k == "return" ? "enter" : k == "escape" ? "esc" : k] }
    }
    guard let code else { throw Oops("모르는 키입니다: \(combo)") }
    for d in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: d); e?.flags = flags; e?.post(tap: .cghidEventTap); pause(0.03) }
}
/// 글쇠로 쓰기. 한글 입력기가 끼어들지 않게 잠깐 영문으로 바꾼다. 줄은 Shift+Enter로 바꾼다. 대화 칸에서 Enter는 보내기라, 여쭙지도 않은 말이 첫 줄에서 나가 버린다
func keys(_ text: String) throws {
    if locked() { throw Oops(LOCKED) }; try mine(); let at = frontPid()
    var was: TISInputSource?
    DispatchQueue.main.sync { was = TISCopyCurrentKeyboardInputSource()?.takeRetainedValue(); if let a = TISCopyCurrentASCIICapableKeyboardLayoutInputSource()?.takeRetainedValue() { TISSelectInputSource(a) } }
    defer { pause(0.15); DispatchQueue.main.sync { if let was { TISSelectInputSource(was) } } }
    pause(0.1)
    for (i, l) in text.components(separatedBy: "\n").enumerated() {
        if i > 0 { try press("shift+enter") }
        let u = Array(l.utf16); var n = 0
        while n < u.count { if frontPid() != at { throw Oops("쓰는 사이에 다른 창이 떠서 멈췄습니다. 화면을 다시 읽으세요.") }; var end = min(n + 18, u.count); if end < u.count, UTF16.isLeadSurrogate(u[end - 1]) { end -= 1 }; let part = Array(u[n..<end]); for d in [true, false] { let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: d); e?.flags = []; e?.keyboardSetUnicodeString(stringLength: part.count, unicodeString: part); e?.post(tap: .cghidEventTap) }; pause(0.03); n = end }
    }
}
/// 인터넷 화면 넘기기. 마우스 바퀴로는 브라우저마다 넘어가는 만큼이 달라 글을 건너뛰거나 아예 안 넘어간다.
/// 그래서 화면 바로 밖에 있는 글을 보이게 해 달라고 부탁하고, 끝에 보이던 글이 아직 보이는지 확인한다. 마우스도 건드리지 않는다
func page(_ s: Screen, _ up: Bool) throws -> Bool {
    guard let (web, view) = s.web, view.height > 80, view.width > 80, let w = try Node(s.win), w.box == s.box else { return false }
    struct Leaf { let e: AXUIElement, box: CGRect, cut: Bool }
    let H = view.height, sign: CGFloat = up ? -1 : 1, reach = up ? CGRect(x: view.minX, y: view.minY - H * 1.6, width: view.width, height: H * 2.6) : CGRect(x: view.minX, y: view.minY, width: view.width, height: H * 2.6)
    var l: [Leaf] = [], cuts = 0; let stop = Date().addingTimeInterval(1.6), back = up ? 1 : -1 // back: 이미 지나온 쪽
    func dig(_ e: AXUIElement, _ depth: Int) throws {
        guard depth < 90, l.count < 500, cuts < 40, Date() < stop, let n = try Node(e), !IGNORE.contains(n.role) else { return }
        let r = n.box, big = r.width > 1 && r.height > 1, leaf = n.role == "AXStaticText" || CONTROL[n.role] != nil || n.kids.isEmpty && !n.name.isEmpty, o = big ? 0 : off(r, view)
        if o == back, gone(n, view) { return }
        if o == -back, leaf { l.append(Leaf(e: e, box: r, cut: true)); cuts += 1; return } // 크롬과 엣지: 얼마나 떨어져 있는지는 모르고 차례만 안다
        if big, r.intersection(reach).isNull { return }
        if big, leaf { if r.height < H * 0.9 { l.append(Leaf(e: e, box: r, cut: false)) }; return }
        let k = n.kids; for x in up ? k.reversed() : k { if k.count > 12, let b = rect(x), off(b, view) == back { continue }; try dig(x, depth + 1) }
    }
    try dig(web, 0)
    let shown = l.filter { !$0.cut && $0.box.minY >= view.minY - 1 && $0.box.maxY <= view.maxY + 1 }, out = l.filter { up ? $0.box.maxY <= view.minY + 1 : $0.box.minY >= view.maxY - 1 }
    guard !out.isEmpty, let last = up ? shown.min(by: { $0.box.minY < $1.box.minY }) : shown.max(by: { $0.box.maxY < $1.box.maxY }) else { return false }
    // 끝에 보이던 글이 남을 만큼만 넘긴다
    let limit = min(H * 0.8, (up ? view.maxY - last.box.maxY : last.box.minY - view.minY) - 8); if limit < 20 { return false }
    /// 그 글을 보이게 하면 얼마나 넘어갈지. 가운데로 데려오는 브라우저가 있고, 끝에 걸치게만 하는 브라우저가 있다
    func mid(_ x: Leaf) -> CGFloat { sign * (x.box.midY - view.midY) }
    func rim(_ x: Leaf) -> CGFloat { up ? view.minY - x.box.minY : x.box.maxY - view.maxY }
    var moved: CGFloat = 0
    func ask(_ x: Leaf) -> Bool {
        guard act(x.e, "AXScrollToVisible") else { return false }
        let end = Date().addingTimeInterval(2); var was = moved
        while Date() < end { pause(0.12); guard let n = try? Node(last.e) else { return false }; let m = sign * (last.box.minY - n.box.minY); if abs(m - moved) > 2, abs(m - was) < 1 { moved = m; return true }; was = m }
        return false
    }
    let cut = out.filter { $0.cut }, room = up ? view.maxY - last.box.maxY : last.box.minY - view.minY
    if !cut.isEmpty {
        // 보이는 글의 촘촘함으로 어림해, 가운데로 데려와도 끝에 보이던 글이 남을 만한 것을 고른다
        let k = max(0, Int((min(H * 0.75, limit) / H - 0.5) * CGFloat(shown.count))); guard ask(cut[min(k, cut.count - 1)]) else { return false }
        if let n = try Node(last.e), off(n.box, view) != 0 || moved > room + 2 { _ = act(last.e, "AXScrollToVisible"); pause(0.4) }
        return true
    }
    guard ask(out.filter { mid($0) <= limit }.max(by: { mid($0) < mid($1) }) ?? out.min(by: { mid($0) < mid($1) })!) else { return false }
    if moved < limit * 0.6, let x = out.filter({ rim($0) > moved + 4 && rim($0) <= limit }).max(by: { rim($0) < rim($1) }) { _ = ask(x) }
    if moved > room + 2 { _ = act(last.e, "AXScrollToVisible"); pause(0.4) } // 너무 많이 넘어갔으면 끝에 보이던 글로 되돌아온다
    return true
}
func scroll(_ dir: String, _ on: Int?) throws -> Screen {
    guard let s = cur else { throw Oops(CHANGED) }
    var area: Node?
    if let on { area = try node(on).1 } else { for i in s.items where i["role"] as? String == "목록" { if let e = s.nodes[i["id"] as! Int], let n = try Node(e), n.box.width * n.box.height > (area?.box.width ?? 0) * (area?.box.height ?? 0) { area = n } } }
    let up = dir == "up" || dir == "left", side = dir == "left" || dir == "right"
    if !side, let v = s.web?.view, area.map({ let r = $0.box.intersection(v); return r.width * r.height > v.width * v.height * 0.8 }) ?? true, try page(s, up) { return try after() }
    if let a = area {
        let name = side ? (up ? "AXScrollLeftByPage" : "AXScrollRightByPage") : (up ? "AXScrollUpByPage" : "AXScrollDownByPage")
        if actions(a.e).contains(name), act(a.e, name) { return try after() }
        if let b = a.one(side ? "AXHorizontalScrollBar" : "AXVerticalScrollBar"), let v = (get(b, "AXValue") as? NSNumber)?.doubleValue {
            // 막대의 크기로 한 쪽이 얼마인지 안다
            let bar = try Node(b), thumb = try bar?.kids.compactMap { try Node($0) }.first { $0.role == "AXValueIndicator" }, k = thumb.map { side ? $0.box.width / max(1, bar!.box.width - $0.box.width) : $0.box.height / max(1, bar!.box.height - $0.box.height) } ?? inner(a, side)
            if set(b, "AXValue", max(0, min(1, v + (up ? -k : k) * 0.9)) as NSNumber) { return try after() }
        }
    }
    let r = (area?.box ?? s.box).intersection(s.box); if locked() { throw Oops(LOCKED) }
    guard bring(s.pid, s.win) else { throw Oops("그 창을 앞으로 가져오지 못했습니다.") }
    // 바퀴는 마우스가 놓인 곳의 화면을 넘긴다. 마우스를 옮긴 것을 프로그램이 알게 하고, 바퀴 신호에도 그 자리를 적는다
    let was = CGEvent(source: nil)?.location, p = CGPoint(x: r.midX, y: r.midY), step = Int32((side ? r.width : r.height) * 0.8 / 4) * (up ? 1 : -1)
    CGWarpMouseCursorPosition(p); CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap); pause(0.08)
    for _ in 0..<4 { let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2, wheel1: side ? 0 : step, wheel2: side ? step : 0, wheel3: 0); e?.location = p; e?.post(tap: .cghidEventTap); pause(0.03) }
    pause(0.35); if let was { CGWarpMouseCursorPosition(was) }
    var now = try after(); if side { return now }
    // 크롬은 화면을 넘기고도 자리를 늦게 고쳐 적는다. 그대로라고 믿고 한 번 더 넘기면 그 사이의 글을 빼먹는다
    let end = Date().addingTimeInterval(2.5); while now.places == s.places, Date() < end { pause(0.3); now = try look() }
    if now.places != s.places { return now }
    // 바퀴가 안 듣는 화면. 글을 쓰는 칸에 계시지 않으면 키로 넘긴다
    if let e = child(AXUIElementCreateApplication(s.pid), "AXFocusedUIElement"), ["AXTextField", "AXTextArea", "AXComboBox"].contains(get(e, "AXRole") as? String ?? "") { return now }
    guard frontPid() == s.pid else { return now }; try press(up ? "pageup" : "pagedown"); pause(0.3); return try after()
}
/// 막대가 제 크기를 알려 주지 않으면, 속에 든 것의 크기로 한 쪽이 얼마인지 안다
func inner(_ a: Node, _ side: Bool) -> Double {
    let own = side ? a.box.width : a.box.height, all = a.kids.prefix(12).compactMap { try? Node($0) }.map { side ? $0.box.width : $0.box.height }.max() ?? 0
    return all > own * 1.02 && own > 1 ? min(1, own / (all - own)) : 0.2
}
func within(_ a: AXUIElement, _ up: AXUIElement) -> Bool { var x: AXUIElement? = a; for _ in 0..<40 { guard let y = x else { return false }; if CFEqual(y, up) { return true }; x = child(y, "AXParent") }; return false }
/// 키보드의 자리가 그 항목에 있는지. 초점을 잃고도 제게 있다고 하는 프로그램이 있어, 프로그램이 알려 주는 지금 자리와 맞대 본다. 알 수 없으면 nil
func spot(_ pid: pid_t, _ e: AXUIElement) -> Bool? {
    guard let f = child(AXUIElementCreateApplication(pid), "AXFocusedUIElement") else { return nil }
    return within(f, e) ? true : within(e, f) ? nil : false
}
/// 키보드의 자리만 그 항목으로 옮긴다. 누르지 않는다. 거기서 무슨 키로 누르는지도 알려 준다
func aim(_ id: Int) throws -> Obj {
    let no = Oops("그 자리로 옮기지 못했습니다."); if cur?.spots[id] != nil { throw no }
    let (s, n) = try node(id), kind = s.role(id); if n.num("AXEnabled") == 0 { throw no }
    let key: Any = ["입력칸", "글", "제목", "목록"].contains(kind) ? NSNull() : ["링크", "항목", "메뉴", "선택지"].contains(kind) ? "enter" : "space"
    guard bring(s.pid, s.win) else { throw Oops("그 프로그램을 앞으로 가져오지 못했습니다.") }; try mine()
    if s.web != nil { _ = act(n.e, "AXScrollToVisible") }
    func held() -> Bool { spot(s.pid, n.e) ?? (get(n.e, "AXFocused") as? Bool == true) }
    for _ in 0..<3 { set(n.e, "AXFocused", true as CFBoolean); pause(0.15); try mine(); if held(), frontPid() == s.pid { return ["ok": true, "key": key] } } // 잠깐 갔다가 빼앗기는 화면이 있어 조금 뒤에 다시 본다
    throw no
}
func see() throws -> Screen { let s = try look(); try s.see(shot(s)); return s }

/// 프로그램의 우리말 이름. 컴퓨터가 영어로 되어 있어도 "메모"라고 부르면 Notes를 찾을 수 있게, 프로그램 안에 든 이름표를 읽는다
func ours(_ path: String) -> String? {
    let r = "\(path)/Contents/Resources", d = NSDictionary(contentsOfFile: "\(r)/InfoPlist.loctable")?["ko"] as? NSDictionary ?? NSDictionary(contentsOfFile: "\(r)/ko.lproj/InfoPlist.strings")
    return ((d?["CFBundleDisplayName"] ?? d?["CFBundleName"]) as? String).flatMap { $0.isEmpty ? nil : $0 }
}

// ── 부탁 하나를 해낸다 ──
func run(_ q: Obj) throws -> Any {
    func show(_ s: Screen) throws -> Obj { try mine(); cur = s; return s.json }
    let id = q["id_"] as? Int ?? q["on"] as? Int
    switch q["do"] as? String ?? "" {
    case "ready": return ["on": AXIsProcessTrusted(), "see": CGPreflightScreenCaptureAccess(), "ocr": korean()]
    case "ask":
        if q["what"] as? String == "see" { CGRequestScreenCaptureAccess(); NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")!) }
        else { AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary); NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!) }
        return NSNull()
    case "skip": skip = Set((q["pids"] as? [Int] ?? []).map { pid_t($0) }); return true
    case "front":
        guard let t = try target() else { return none() }
        let s = try Screen(t.pid, t.win); var o = s.json; o["items"] = nil; o["more"] = nil; return o
    case "windows":
        if locked() { throw Oops(LOCKED) }
        let front = try target().map { number($0.win) } ?? 0
        return shown().filter { $0.layer == 0 && $0.box.width > 60 && $0.box.height > 40 && app($0.pid)?.activationPolicy == .regular }.compactMap { w -> Obj? in guard let e = window(w.pid, w.wid) else { return nil }; let a = app(w.pid); return ["wid": Int(w.wid), "title": a?.localizedName ?? "", "app": a?.bundleIdentifier ?? "", "window": clean(get(e, "AXTitle") as? String), "front": w.wid == front] }
    case "go":
        guard let w = shown().first(where: { Int($0.wid) == q["wid"] as? Int }), let e = window(w.pid, w.wid) else { throw Oops("그 창이 없습니다.") }
        guard bring(w.pid, e) else { throw Oops("그 창을 앞으로 가져오지 못했습니다.") }
        lastApp = w.pid; return q["quiet"] as? Bool == true ? true : try show(after())
    case "apps":
        let f = FileManager.default; var l: [Obj] = []
        func add(_ d: String, _ x: String) { let n = String(x.dropLast(4)).precomposedStringWithCanonicalMapping; l.append(["name": ours("\(d)/\(x)")?.precomposedStringWithCanonicalMapping ?? n, "file": n, "path": "\(d)/\(x)"]) } // 맥의 파일 이름은 한글 자모가 풀려 있다
        for d in ["/Applications", "/System/Applications", "/System/Applications/Utilities", NSHomeDirectory() + "/Applications", "/System/Library/CoreServices/Applications"] {
            for x in (try? f.contentsOfDirectory(atPath: d)) ?? [] {
                if x.hasSuffix(".app") { add(d, x) } else if !x.hasPrefix("."), !x.contains("."), d.hasSuffix("/Applications"), x != "Utilities" || d == "/Applications" { for y in (try? f.contentsOfDirectory(atPath: "\(d)/\(x)")) ?? [] where y.hasSuffix(".app") { add("\(d)/\(x)", y) } }
            }
        }
        add("/System/Library/CoreServices", "Finder.app"); return l
    case "look": return try show(look())
    case "tap": return try show(tap(id ?? 0))
    case "aim": return try aim(id ?? 0)
    case "type": return try show(type(id ?? 0, q["text"] as? String ?? "", q["enter"] as? Bool ?? false))
    case "key":
        guard let t = try target() else { throw Oops("글쇠를 받을 창이 없습니다.") }
        guard bring(t.pid, t.win) else { throw Oops("그 창을 앞으로 가져오지 못했습니다.") }
        try press(q["keys"] as? String ?? ""); return try show(after())
    case "scroll": return try show(scroll(q["dir"] as? String ?? "down", id))
    case "see": return try show(see())
    case "picture":
        let s = try look(); cur = s; var o = s.json; o["items"] = nil; o["more"] = nil
        if try s.hasSecret() { o["password"] = true; return o }
        let img = try shot(s); o["lines"] = try letters(img).map { ["t": $0.0, "x": $0.1.minX, "y": $0.1.minY, "w": $0.1.width, "h": $0.1.height] as Obj }; o["image"] = try jpeg(img); return o
    case "photo":
        let s = try look(); cur = s; var o = s.json; o["items"] = nil; o["more"] = nil
        if try s.hasSecret() { o["password"] = true; return o }
        let img = try shot(s), k = Double(img.width) / Double(max(1, s.box.width)), best = q["whole"] as? Bool == true ? nil : try s.biggest()
        o["whole"] = best == nil; o["image"] = try jpeg(img, best.map { CGRect(x: ($0.minX - s.box.minX) * k, y: ($0.minY - s.box.minY) * k, width: $0.width * k, height: $0.height * k) }); return o
    case "point":
        guard let s = cur, let x = (q["x"] as? NSNumber)?.doubleValue, let y = (q["y"] as? NSNumber)?.doubleValue else { throw Oops(CHANGED) }
        try click(CGPoint(x: s.box.minX + s.box.width * max(0, min(99.5, x)) / 100, y: s.box.minY + s.box.height * max(0, min(99.5, y)) / 100), s); pause(0.4); return try show(see())
    case "raise": guard let p = q["pid"] as? Int else { return false }; return bring(pid_t(p), window(pid_t(p)))
    default: throw Oops("모르는 부탁입니다.")
    }
}

// ── 주고받기 ──
setvbuf(stdout, nil, _IONBF, 0)
AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 1.5)
let args = CommandLine.arguments
if let i = args.firstIndex(of: "--skip"), i + 1 < args.count { skip = Set(args[i + 1].split(separator: ",").compactMap { pid_t($0) }) }
if let i = args.firstIndex(of: "--only"), i + 1 < args.count { only = pid_t(args[i + 1]) ?? 0 }
let out = NSLock()
/// 답을 글로 옮기지 못하면 그렇다고라도 말한다. 아무 답도 없으면 말로가 끝까지 기다린다
func reply(_ o: Obj) { let o = JSONSerialization.isValidJSONObject(o) ? o : ["id": o["id"] ?? NSNull(), "ok": false, "why": "화면을 글로 옮기지 못했습니다."]; guard var d = try? JSONSerialization.data(withJSONObject: o) else { return }; d.append(10); out.lock(); FileHandle.standardOutput.write(d); out.unlock() }
Thread.detachNewThread {
    while let l = readLine() {
        guard var q = (try? JSONSerialization.jsonObject(with: Data(l.utf8))) as? Obj else { continue }
        let n = q["id"] ?? NSNull(); q["id_"] = q["item"] // 부탁 번호와 항목 번호는 다르다
        let done = DispatchSemaphore(value: 0); var a: Obj = ["id": n, "ok": false, "why": SILENT]; turn += 1; let t = turn
        Thread.detachNewThread {
            Thread.current.threadDictionary["turn"] = t; stuck = false; var r: Obj
            do { r = ["id": n, "ok": true, "v": try run(q)] } catch let e as Busy { let b = app(e.pid); r = ["id": n, "ok": true, "v": ["title": b?.localizedName ?? "", "app": b?.bundleIdentifier ?? "", "window": "", "items": [Obj](), "more": false, "busy": true] as Obj] } catch let e as Oops { r = ["id": n, "ok": false, "why": e.why] } catch is None { r = ["id": n, "ok": true, "v": none()] } catch { r = ["id": n, "ok": false, "why": "화면을 읽지 못했습니다."] }
            a = r; done.signal()
        }
        _ = done.wait(timeout: .now() + 8); reply(a)
    }
    exit(0)
}
NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { n in
    if let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, !skip.contains(a.processIdentifier), a.activationPolicy == .regular { lastApp = a.processIdentifier }
}
if let a = NSWorkspace.shared.frontmostApplication, !skip.contains(a.processIdentifier), a.activationPolicy == .regular { lastApp = a.processIdentifier }
NSApplication.shared.setActivationPolicy(.prohibited)
NSApplication.shared.run()
