// 보이스오버 시험의 손과 귀. 진짜 키를 누르고, 앞에 있는 프로그램을 보고, 보이스오버가 내놓은 말을 계속 받아 적는다.
// 한 줄에 하나씩 JSON으로 주고받는다. 깃허브의 맥에서만 켠다(ready.sh가 만든다).
import AppKit
import ApplicationServices
import CoreAudio
typealias Obj = [String: Any]

let gate = NSLock()
func now() -> Int { Int((Date().timeIntervalSince1970 * 1000).rounded()) }
func put(_ o: Obj) { guard var d = try? JSONSerialization.data(withJSONObject: o) else { return }; d.append(10); gate.lock(); FileHandle.standardOutput.write(d); gate.unlock() }
struct Oops: Error { let why: String; init(_ w: String) { why = w } }

// ── 귀: 보이스오버에게 마지막으로 내놓은 말을 묻는다 (tell application "VoiceOver" to content of last phrase) ──
func four(_ s: String) -> FourCharCode { s.utf8.reduce(0) { ($0 << 8) + FourCharCode($1) } }
func part(_ code: String, _ of: NSAppleEventDescriptor) -> NSAppleEventDescriptor {
    let r = NSAppleEventDescriptor.record()
    r.setDescriptor(NSAppleEventDescriptor(typeCode: four("prop")), forKeyword: four("want")); r.setDescriptor(NSAppleEventDescriptor(enumCode: four("prop")), forKeyword: four("form"))
    r.setDescriptor(NSAppleEventDescriptor(typeCode: four(code)), forKeyword: four("seld")); r.setDescriptor(of, forKeyword: four("from"))
    return r.coerce(toDescriptorType: four("obj ")) ?? r
}
var byPid = false // 보이스오버를 이름 대신 번호(pid)로 부를지
func ask(_ what: NSAppleEventDescriptor) -> (String?, Int) {
    let to = byPid ? pids("com.apple.VoiceOver").last.map { NSAppleEventDescriptor(processIdentifier: $0) } : nil
    let e = NSAppleEventDescriptor(eventClass: four("core"), eventID: four("getd"), targetDescriptor: to ?? NSAppleEventDescriptor(bundleIdentifier: "com.apple.VoiceOver"), returnID: AEReturnID(kAutoGenerateReturnID), transactionID: AETransactionID(kAnyTransactionID))
    e.setParam(what, forKeyword: four("----"))
    do {
        let r = try e.sendEvent(options: [.waitForReply, .neverInteract], timeout: 2)
        if let n = r.paramDescriptor(forKeyword: four("errn"))?.int32Value, n != 0 { return (nil, Int(n)) }
        return (r.paramDescriptor(forKeyword: four("----"))?.stringValue ?? "", 0)
    } catch { return (nil, (error as NSError).code) }
}
let LAST = part("lptx", part("lapr", .null())), CURSOR = part("votx", part("vocu", .null()))
var hearing = false
func listen() {
    var was: String? = nil, bad = 0
    while true {
        usleep(20_000); guard hearing else { continue }
        let t = now(), (s, code) = ask(LAST)
        if let s { bad = 0; if s != was { was = s; put(["k": "말", "t": t, "text": s]) } } else if code != bad { bad = code; put(["k": "귀", "t": t, "code": code]) }
    }
}
/// 애플스크립트 한 줄을 돌린다. 큰 줄기에서만 돌 수 있다
func script(_ s: String) throws -> String {
    var r = "", e: NSDictionary?
    DispatchQueue.main.sync { r = NSAppleScript(source: s)?.executeAndReturnError(&e).stringValue ?? "" }
    if let e { throw Oops("\(e[NSAppleScript.errorNumber] ?? "") \(e[NSAppleScript.errorMessage] ?? "")") }; return r
}

// ── 손: 사람이 누르는 것처럼 글쇠를 하나씩 누르고 뗀다 ──
let src = CGEventSource(stateID: .hidSystemState)
let MODS: [String: (CGKeyCode, CGEventFlags)] = ["ctrl": (59, .maskControl), "alt": (58, .maskAlternate), "shift": (56, .maskShift), "cmd": (55, .maskCommand)]
let KEYS: [String: CGKeyCode] = ["a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "9": 25, "7": 26, "8": 28, "0": 29, "o": 31, "u": 32, "i": 34, "p": 35, "enter": 36, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46, "tab": 48, "space": 49, "back": 51, "esc": 53, "f1": 122, "f2": 120, "f3": 99, "f4": 118, "f5": 96, "f6": 97, "f7": 98, "f8": 100, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "left": 123, "right": 124, "down": 125, "up": 126, "`": 50, ".": 47, "/": 44, "ctrl": 59, "alt": 58, "shift": 56, "cmd": 55]
func post(_ code: CGKeyCode, _ down: Bool, _ flags: CGEventFlags, mod: Bool = false) {
    guard let e = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down) else { return }
    if mod { e.type = .flagsChanged }; e.flags = flags; e.post(tap: .cghidEventTap)
}
func press(_ s: String, hold: UInt32 = 40_000) throws {
    let p = s.split(separator: "+").map(String.init); var flags: CGEventFlags = [], on: [String] = []
    guard let last = p.last, let code = KEYS[last] else { throw Oops("모르는 글쇠: \(s)") }
    for m in p.dropLast() { guard let (k, f) = MODS[m] else { throw Oops("모르는 글쇠: \(s)") }; flags.insert(f); post(k, true, flags, mod: true); on.append(m); usleep(25_000) }
    if let (k, f) = MODS[last] { flags.insert(f); post(k, true, flags, mod: true); usleep(hold); flags.remove(f); post(k, false, flags, mod: true) } else {
        let extra: CGEventFlags = (123...126).contains(code) ? [.maskNumericPad, .maskSecondaryFn] : (96...122).contains(code) ? [.maskSecondaryFn] : []
        post(code, true, flags.union(extra)); usleep(hold); post(code, false, flags.union(extra))
    }
    for m in on.reversed() { usleep(15_000); flags.remove(MODS[m]!.1); post(MODS[m]!.0, false, flags, mod: true) }
}
/// 글을 한 글자씩 넣는다. 한글은 다 만든 글자를 그대로 넣는다(입력기는 거치지 않는다)
func type(_ s: String, gap: UInt32) {
    for c in s { let u = Array(String(c).utf16); for down in [true, false] { guard let e = CGEvent(keyboardEventSource: src, virtualKey: c == " " ? 49 : 0, keyDown: down) else { return }; e.flags = []; e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); e.post(tap: .cghidEventTap); usleep(12_000) }; usleep(gap) }
}

// ── 눈: 앞에 있는 프로그램, 창, 초점, 커서 자리 ──
func get(_ e: AXUIElement, _ k: String) -> AnyObject? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func child(_ e: AXUIElement, _ k: String) -> AXUIElement? { guard let v = get(e, k), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! AXUIElement) }
func words(_ v: AnyObject?) -> String { let s = (v as? String) ?? (v as? NSNumber)?.stringValue ?? ""; return String(s.prefix(160)) }
func frontPid() -> pid_t {
    if let a = child(AXUIElementCreateSystemWide(), "AXFocusedApplication") { var p: pid_t = 0; AXUIElementGetPid(a, &p); if p > 0 { return p } }
    return NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0
}
func look(_ pid: pid_t) -> Obj {
    let r = NSRunningApplication(processIdentifier: pid), a = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(a, 1)
    var o: Obj = ["pid": Int(pid), "app": r?.localizedName ?? "", "bundle": r?.bundleIdentifier ?? ""]
    if let w = child(a, "AXFocusedWindow") { o["window"] = words(get(w, "AXTitle")) }
    if let f = child(a, "AXFocusedUIElement") {
        let kids = get(f, "AXChildren") as? [AXUIElement] ?? []; o["parts"] = ["title": words(get(f, "AXTitle")), "description": words(get(f, "AXDescription")), "value": words(get(f, "AXValue")), "kids": kids.prefix(4).map { "\(words(get($0, "AXRole"))) \(words(get($0, "AXValue")))" }]
        o["role"] = words(get(f, "AXRole")); o["name"] = [words(get(f, "AXTitle")), words(get(f, "AXDescription"))].first { !$0.isEmpty } ?? ""; o["value"] = words(get(f, "AXValue"))
        if let v = get(f, "AXSelectedTextRange"), CFGetTypeID(v) == AXValueGetTypeID() { var c = CFRange(); AXValueGetValue(v as! AXValue, .cfRange, &c); o["caret"] = [c.location, c.length] }
    }
    return o
}
func bring(_ pid: pid_t) -> Bool { // 맥 말로의 손(desktop/hands/mac)이 원래 창으로 돌아갈 때와 같은 방법
    for i in 0..<12 { if frontPid() == pid { return true }; if i % 4 == 0 { AXUIElementSetAttributeValue(AXUIElementCreateApplication(pid), "AXFrontmost" as CFString, true as CFBoolean); NSRunningApplication(processIdentifier: pid)?.activate(options: [.activateIgnoringOtherApps]) }; usleep(100_000) }
    return frontPid() == pid
}
func pids(_ bundle: String) -> [pid_t] { NSRunningApplication.runningApplications(withBundleIdentifier: bundle).map(\.processIdentifier) }

// ── 알리는 이: 뒤에 있는 프로그램이 보이스오버에게 "이 말을 해 달라"고 알림을 보낸다 (announcementRequested) ──
var pane: NSWindow?
func announce(_ q: Obj) {
    let level: NSAccessibilityPriorityLevel = q["priority"] as? String == "low" ? .low : q["priority"] as? String == "medium" ? .medium : .high
    var from: Any = NSApp as Any
    if q["from"] as? String == "window" {
        if pane == nil { pane = NSPanel(contentRect: NSRect(x: 40, y: 40, width: 200, height: 60), styleMask: [.nonactivatingPanel, .borderless], backing: .buffered, defer: false); pane?.title = "말로"; pane?.isReleasedWhenClosed = false; pane?.level = .floating }
        pane?.orderFrontRegardless(); from = pane as Any
    }
    NSAccessibility.post(element: from, notification: .announcementRequested, userInfo: [.announcement: q["text"] as? String ?? "", .priority: level.rawValue])
}

// ── 소리 길: 기본 장치를 바꾸고, 스피커로 나간 소리를 받아 적는다 (블랙홀은 나간 소리를 그대로 들려준다) ──
let SYS = AudioObjectID(kAudioObjectSystemObject)
func at(_ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress { AudioObjectPropertyAddress(mSelector: s, mScope: scope, mElement: kAudioObjectPropertyElementMain) }
func devices() -> [(AudioDeviceID, String)] {
    var a = at(kAudioHardwarePropertyDevices), n: UInt32 = 0; guard AudioObjectGetPropertyDataSize(SYS, &a, 0, nil, &n) == noErr else { return [] }
    var ids = [AudioDeviceID](repeating: 0, count: Int(n) / MemoryLayout<AudioDeviceID>.size); guard AudioObjectGetPropertyData(SYS, &a, 0, nil, &n, &ids) == noErr else { return [] }
    return ids.map { id in
        var a = at(kAudioObjectPropertyName), s: Unmanaged<CFString>?, n = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        return (id, AudioObjectGetPropertyData(id, &a, 0, nil, &n, &s) == noErr ? (s?.takeRetainedValue() as String?) ?? "" : "")
    }
}
let ROLES: [(String, AudioObjectPropertySelector)] = [("소리", kAudioHardwarePropertyDefaultOutputDevice), ("알림음", kAudioHardwarePropertyDefaultSystemOutputDevice), ("마이크", kAudioHardwarePropertyDefaultInputDevice)]
func sounds() -> String {
    let l = devices(); let on = ROLES.map { r -> String in var a = at(r.1), v = AudioDeviceID(0), n = UInt32(4); AudioObjectGetPropertyData(SYS, &a, 0, nil, &n, &v); return "\(r.0)=\(l.first { $0.0 == v }?.1 ?? "없음")" }
    return "장치: \(l.map(\.1).joined(separator: ", ")) · 지금: \(on.joined(separator: ", "))"
}
/// 마이크로 쓸 수 있는지 (들어오는 줄기가 있는지)
func hears(_ d: AudioDeviceID, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeInput) -> Bool { var a = at(kAudioDevicePropertyStreams, scope), n: UInt32 = 0; return AudioObjectGetPropertyDataSize(d, &a, 0, nil, &n) == noErr && n > 0 }
/// 마이크 자리만 바꾼다. name이 비면 블랙홀이 아닌 조용한 마이크로 (보이스오버의 말이 말로의 마이크로 들어가지 않게)
func mic(_ name: String) -> Bool {
    guard var d = devices().first(where: { hears($0.0) && (name.isEmpty ? !$0.1.contains("BlackHole") : $0.1.contains(name)) })?.0 else { return false }
    var a = at(kAudioHardwarePropertyDefaultInputDevice); return AudioObjectSetPropertyData(SYS, &a, 0, nil, 4, &d) == noErr
}
/// 소리가 나가는 자리만 바꾼다. name이 비면 마이크를 겸하지 않는 장치로 (보통 맥의 스피커처럼)
func out(_ name: String) -> Bool {
    guard let d = devices().first(where: { hears($0.0, kAudioObjectPropertyScopeOutput) && (name.isEmpty ? !hears($0.0) : $0.1.contains(name)) })?.0 else { return false }
    return ROLES.prefix(2).allSatisfy { var a = at($0.1), v = d; return AudioObjectSetPropertyData(SYS, &a, 0, nil, 4, &v) == noErr }
}
func route(_ name: String) -> Bool {
    guard let d = devices().first(where: { $0.1.contains(name) })?.0 else { return false }; var ok = true
    for (_, s) in ROLES { var a = at(s), v = d; ok = AudioObjectSetPropertyData(SYS, &a, 0, nil, 4, &v) == noErr && ok }
    for scope in [kAudioObjectPropertyScopeOutput, kAudioObjectPropertyScopeInput] {
        var a = at(kAudioDevicePropertyVolumeScalar, scope), v: Float32 = 1; AudioObjectSetPropertyData(d, &a, 0, nil, 4, &v)
        var m = at(kAudioDevicePropertyMute, scope), z: UInt32 = 0; AudioObjectSetPropertyData(d, &m, 0, nil, 4, &z)
    }
    return ok
}
/// 그 장치에서 들리는 소리를 16kHz 한 줄기(부호 있는 16비트)로 바꿔 계속 내보낸다
func record(_ name: String) -> Never {
    guard let d = devices().first(where: { $0.1.contains(name) })?.0 else { fputs("소리 장치가 없음. \(sounds())\n", stderr); exit(2) }
    var a = at(kAudioDevicePropertyNominalSampleRate), rate = 48000.0, n = UInt32(8); AudioObjectSetPropertyData(d, &a, 0, nil, 8, &rate); usleep(300_000); AudioObjectGetPropertyData(d, &a, 0, nil, &n, &rate)
    let step = rate / 16000; var sum = 0.0, count = 0.0, pos = 0.0, proc: AudioDeviceIOProcID?
    let e = AudioDeviceCreateIOProcIDWithBlock(&proc, d, DispatchQueue(label: "ear", qos: .userInteractive)) { _, input, _, _, _ in
        guard let b = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input)).first, let m = b.mData else { return }
        let ch = max(1, Int(b.mNumberChannels)), p = m.assumingMemoryBound(to: Float32.self), frames = Int(b.mDataByteSize) / 4 / ch; var o = [Int16](); o.reserveCapacity(frames / 2 + 2)
        for i in 0..<frames {
            var v: Float32 = 0; for c in 0..<ch { v += p[i * ch + c] }
            sum += Double(v) / Double(ch); count += 1; pos += 1; if pos >= step { pos -= step; o.append(Int16(max(-1, min(1, sum / count)) * 32767)); sum = 0; count = 0 }
        }
        o.withUnsafeBytes { b in var i = 0; while i < b.count { let w = write(1, b.baseAddress! + i, b.count - i); if w <= 0 { exit(0) }; i += w } }
    }
    guard e == noErr, let proc else { fputs("녹음을 준비하지 못함 \(e)\n", stderr); exit(3) }
    let r = AudioDeviceStart(d, proc); guard r == noErr else { fputs("녹음을 시작하지 못함 \(r)\n", stderr); exit(4) }
    dispatchMain()
}

func run(_ q: Obj) throws -> Any {
    switch q["do"] as? String ?? "" {
    case "env":
        let s = NSScreen.main?.frame.size ?? .zero
        return ["ax": AXIsProcessTrusted(), "screen": "\(Int(s.width))x\(Int(s.height))", "lang": Locale.preferredLanguages.prefix(2).joined(separator: ","), "apps": NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }.map { "\($0.localizedName ?? "") \($0.bundleIdentifier ?? "")" }]
    case "hear": hearing = q["on"] as? Bool ?? true; return true
    case "by": byPid = q["pid"] as? Bool ?? false; return true
    case "last": let (s, c) = ask(LAST); if let s { return s }; throw Oops("대답 없음 \(c)")
    case "cursor": let (s, c) = ask(CURSOR); if let s { return s }; throw Oops("대답 없음 \(c)")
    case "script": let t = now(), r = try script(q["text"] as? String ?? ""); return ["r": r, "ms": now() - t]
    case "key": let n = q["times"] as? Int ?? 1; for i in 0..<n { if i > 0 { usleep(120_000) }; try press(q["key"] as? String ?? "", hold: UInt32((q["hold"] as? Int ?? 40) * 1000)) }; return true
    case "text": type(q["text"] as? String ?? "", gap: UInt32((q["gap"] as? Int ?? 30) * 1000)); return true
    case "front": return look(frontPid())
    case "look": guard let p = pids(q["bundle"] as? String ?? "").last else { throw Oops("켜져 있지 않음") }; return look(p)
    case "raise": guard let p = (q["pid"] as? Int).map({ pid_t($0) }) ?? pids(q["bundle"] as? String ?? "").last else { throw Oops("켜져 있지 않음") }; return bring(p)
    case "windows":
        let l = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [Obj] ?? []
        return l.filter { ($0["kCGWindowLayer"] as? Int ?? 0) < 1000 }.map { "\($0["kCGWindowOwnerName"] ?? "") | \($0["kCGWindowName"] ?? "") | 층 \($0["kCGWindowLayer"] ?? "") | \(($0["kCGWindowBounds"] as? Obj).map { "\($0["Width"] ?? 0)x\($0["Height"] ?? 0)" } ?? "")" }
    case "announce": DispatchQueue.main.sync { announce(q) }; return true
    case "hide": DispatchQueue.main.sync { pane?.orderOut(nil) }; return true
    default: throw Oops("모르는 부탁")
    }
}

setvbuf(stdout, nil, _IONBF, 0)
let args = CommandLine.arguments
if args.contains("--sounds") { print(sounds()); exit(0) }
if let i = args.firstIndex(of: "--route"), i + 1 < args.count { let ok = route(args[i + 1]); usleep(300_000); print(sounds()); exit(ok ? 0 : 1) }
if let i = args.firstIndex(of: "--mic") { let ok = mic(i + 1 < args.count ? args[i + 1] : ""); usleep(300_000); print(sounds()); exit(ok ? 0 : 1) }
if let i = args.firstIndex(of: "--out") { let ok = out(i + 1 < args.count ? args[i + 1] : ""); usleep(300_000); print(sounds()); exit(ok ? 0 : 1) }
if let i = args.firstIndex(of: "--record"), i + 1 < args.count { record(args[i + 1]) }
Thread.detachNewThread { listen() }
Thread.detachNewThread {
    while let l = readLine() {
        guard let q = (try? JSONSerialization.jsonObject(with: Data(l.utf8))) as? Obj else { continue }; let id = q["id"] ?? NSNull()
        do { put(["id": id, "ok": try run(q)]) } catch let e as Oops { put(["id": id, "error": e.why]) } catch { put(["id": id, "error": "\(error)"]) }
    }
    exit(0)
}
NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { n in
    if let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication { put(["k": "앞", "t": now(), "app": a.localizedName ?? "", "bundle": a.bundleIdentifier ?? ""]) }
}
NSApplication.shared.setActivationPolicy(args.contains("--accessory") ? .accessory : .prohibited)
put(["ready": true, "ax": AXIsProcessTrusted()])
NSApplication.shared.run()
