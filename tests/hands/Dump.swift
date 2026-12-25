// 어떤 프로그램의 화면 구조를 있는 그대로 찍어 본다. 손이 못 읽는 화면을 살펴볼 때만 쓴다: dump <프로세스 번호> <깊이>
import Cocoa
let pid = pid_t(CommandLine.arguments[1])!, deep = Int(CommandLine.arguments.dropFirst(2).first ?? "12") ?? 12, a = AXUIElementCreateApplication(pid)
func g(_ e: AXUIElement, _ k: String) -> AnyObject? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func s(_ e: AXUIElement, _ k: String) -> String { g(e, k).map { " \(k.dropFirst(2))=\(String(String(describing: $0).prefix(50)).replacingOccurrences(of: "\n", with: "/"))" } ?? "" }
var left = 700
func dump(_ e: AXUIElement, _ d: Int) {
    if d > deep || left <= 0 { return }; left -= 1
    var n: CFArray?; AXUIElementCopyActionNames(e, &n); var p = CGPoint.zero, z = CGSize.zero
    if let v = g(e, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &p) }; if let v = g(e, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &z) }
    print(String(repeating: "  ", count: d) + "\(g(e, "AXRole") ?? "?" as AnyObject) \(g(e, "AXSubrole") ?? "" as AnyObject)" + ["AXTitle", "AXDescription", "AXValue", "AXIdentifier", "AXFilename", "AXSelected"].map { s(e, $0) }.joined() + " [\(Int(p.x)),\(Int(p.y)) \(Int(z.width))x\(Int(z.height))] " + ((n as? [String]) ?? []).joined(separator: ","))
    for k in (g(e, "AXChildren") as? [AXUIElement]) ?? [] { dump(k, d + 1) }
}
for w in (g(a, "AXWindows") as? [AXUIElement]) ?? [] { dump(w, 0) }
