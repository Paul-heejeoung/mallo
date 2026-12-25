package app.mallo;

import android.accessibilityservice.AccessibilityButtonController;
import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction;
import android.view.accessibility.AccessibilityWindowInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** 다른 앱의 화면을 읽고 누르는 손. 두뇌가 부를 때만 화면을 본다. */
public class Hands extends AccessibilityService {
    static volatile Hands self;
    private static volatile long last;      // 화면이 마지막으로 바뀐 때
    private final List<AccessibilityNodeInfo> nodes = new ArrayList<>();
    private int screenH;
    private final java.util.Map<Integer, Rect> spots = new java.util.HashMap<>(); // 이름표가 없어 그림에서 읽은 글자의 자리
    private static Panel panel;

    static void panel(Core c, JSONObject o) { Hands h = self; if (h == null) return; if (panel == null || panel.c != h) { if (panel != null) panel.hide(); panel = new Panel(h); } panel.show(o, c); } // 접근성이 꺼졌다 켜지면 예전 판은 더 띄울 수 없다
    static void panelHide() { if (panel != null) panel.hide(); }
    static boolean panelUp() { return panel != null && panel.up(); }
    /** 말로의 판이 화면을 가리지 않게 잠깐 비킨다 */
    private void aside(boolean a) { App.core().main.post(() -> { if (panel != null) panel.away(a); }); if (panel != null && panel.up()) SystemClock.sleep(120); }

    static void touched() { last = SystemClock.uptimeMillis(); }
    private Mark mark;                    // 찾은 버튼에 두른 테두리나, 이름표 없는 자리에 얹은 버튼
    private AccessibilityEvent stood;     // 톡백이 마지막으로 머문 다른 앱의 자리. "이 버튼 뭐야"에 답하려고 자리만 기억하고 글은 물으실 때 읽는다
    private static final java.util.ArrayDeque<String> recent = new java.util.ArrayDeque<>(); private static long left; // 최근에 앞에 나온 앱들. 말로를 열고 물으셨을 때, 쓰시던 앱으로 돌아가려고 이름만 기억한다
    /** 말로를 여시기 바로 앞에 쓰시던 앱. 홈 화면, 알림창, 키보드는 앱으로 치지 않고, 십오 분이 지났으면 그 앱 이야기가 아니다 */
    private String before() {
        if (SystemClock.uptimeMillis() - left > 900000) return null; android.content.pm.PackageManager pm = getPackageManager();
        android.content.pm.ResolveInfo h = pm.resolveActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME), 0); String home = h == null ? "" : h.activityInfo.packageName; java.util.List<String> l; synchronized (recent) { l = new java.util.ArrayList<>(recent); }
        for (String p : l) if (!p.equals(home) && pm.getLaunchIntentForPackage(p) != null) return p; return null;
    }
    /** 쓰시던 앱으로 돌아간다. 아이콘으로 다시 열면 앱에 따라 첫 화면으로 되돌아가 버리므로, 최근 앱 버튼을 두 번 누르는 것과 같은 길로 간다 */
    Object leave() throws Exception {
        String to = before(); if (to == null) return false; Core.log("leave " + to);
        performGlobalAction(GLOBAL_ACTION_RECENTS); SystemClock.sleep(700); performGlobalAction(GLOBAL_ACTION_RECENTS);
        for (int i = 0; i < 25; i++) { SystemClock.sleep(120); AccessibilityNodeInfo r = getRootInActiveWindow(); if (r != null && to.contentEquals(String.valueOf(r.getPackageName())) && !App.core().visible) { SystemClock.sleep(300); return true; } }
        App.core().bringFront(); SystemClock.sleep(600); return false;
    }
    private void unmark() { ringed = null; Mark m = mark; if (m != null) App.core().main.post(m::hide); }
    private volatile AccessibilityNodeInfo ringed; private volatile boolean did; // 말로가 아직 말하는 동안 벌써 누르셨으면, 말이 끝난 뒤 테두리를 다시 두르지 않는다
    /** 테두리를 두른 버튼이 사라지거나 자리를 옮기면 테두리도 치운다. 광고를 닫으셨는데 남아 있으면 그 뒤의 엉뚱한 것을 가리킨다. 웹 화면은 알림을 보낸 뒤에야 목록을 고칠 때가 있어서, 떠 있는 동안 0.6초마다 본다 */
    private void ringed(AccessibilityNodeInfo n, Rect r) { ringed = n; if (n != null) App.core().main.postDelayed(() -> still(n, new Rect(r)), 600); }
    private void still(AccessibilityNodeInfo n, Rect was) {
        Mark m = mark; if (ringed != n || m == null || !m.up()) return;
        new Thread(() -> {
            Rect r = new Rect(); boolean there = n.refresh() && n.isVisibleToUser(); if (there) n.getBoundsInScreen(r); if (ringed != n) return;
            if (!there || Math.abs(r.centerX() - was.centerX()) + Math.abs(r.centerY() - was.centerY()) > 24 * getResources().getDisplayMetrics().density) { did = true; unmark(); } else App.core().main.postDelayed(() -> still(n, was), 600);
        }).start();
    }

    @Override protected void onServiceConnected() {
        self = this; Core.log("hands on");
        getAccessibilityButtonController().registerAccessibilityButtonCallback(new AccessibilityButtonController.AccessibilityButtonCallback() {
            @Override public void onClicked(AccessibilityButtonController c) { App.core().listenNow(); }
        });
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e.getEventType() == AccessibilityEvent.TYPE_VIEW_CLICKED) { AccessibilityNodeInfo n = ringed; if (n != null && n.equals(e.getSource())) { did = true; unmark(); } return; } // 그 버튼을 누르셨으면 가리킬 일이 끝났다. 투명하게만 숨기는 광고는 목록에 그대로 남아 있어서 사라진 것을 알 수 없다
        if (e.getEventType() == AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED && e.getPackageName() != null && !getPackageName().contentEquals(e.getPackageName()) && !"com.android.systemui".contentEquals(e.getPackageName())) stood = AccessibilityEvent.obtain(e); // 말로를 부르는 접근성 버튼은 알림창 쪽 것이라 뺀다
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && e.getPackageName() != null && !getPackageName().contentEquals(e.getPackageName())) { String p = e.getPackageName().toString(); left = SystemClock.uptimeMillis(); synchronized (recent) { recent.remove(p); recent.addFirst(p); while (recent.size() > 8) recent.removeLast(); } }
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && e.getPackageName() != null && !getPackageName().contentEquals(e.getPackageName()) || e.getEventType() == AccessibilityEvent.TYPE_VIEW_SCROLLED) { Mark m = mark; if (m != null && m.old()) m.hide(); }
        if (BuildConfig.DEBUG && e.getEventType() == AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED) { App.core().main.postDelayed(() -> { AccessibilityNodeInfo r = getRootInActiveWindow(), n = r == null ? null : r.findFocus(AccessibilityNodeInfo.FOCUS_ACCESSIBILITY); Core.log("focus " + e.getPackageName() + " | " + (n == null ? "?" + e.getText() + (e.getText().isEmpty() ? e.getClassName() + " " + e.getContentDescription() : "") : n.getClassName() + " " + (n.getText() != null ? n.getText() : n.getContentDescription() + " 아래 " + n.getChildCount() + (n.getChildCount() > 0 && n.getChild(0) != null ? n.getChild(0).getText() : "")))); }, 150); return; } // 시험판에서만 온다
        touched();
    }
    @Override public void onInterrupt() { }
    /** 새로 붙은 뒤에 예전 것이 늦게 떠나도, 새것을 지우지 않는다 */
    @Override public boolean onUnbind(android.content.Intent i) { Core.log("hands off " + (self == this)); if (self == this) { panelHide(); panel = null; self = null; } return super.onUnbind(i); }
    @Override public void onDestroy() { if (self == this) self = null; super.onDestroy(); }

    /** 0.5초 동안 조용해질 때까지, 길어도 5초 */
    private void settle(long atLeast) { settle(atLeast, 500, 5000); }
    /** 누르거나 쓴 뒤: 잠깐만 조용해도 보고, 광고처럼 계속 움직이는 화면을 오래 기다리지 않는다 */
    private void settle(long atLeast, long quiet, long most) {
        long t0 = SystemClock.uptimeMillis();
        SystemClock.sleep(atLeast);
        while (SystemClock.uptimeMillis() - last < quiet && SystemClock.uptimeMillis() - t0 < most) SystemClock.sleep(50);
    }
    /** 행동한 뒤의 화면. 아직 덜 떴으면(거의 비었으면) 조금 더 기다린다 */
    private Object after() throws Exception {
        settle(250, 350, 2200);
        AccessibilityNodeInfo r = root(); JSONObject o = r == null ? null : read(r);
        return o != null && o.getJSONArray("items").length() > 3 ? o : look();
    }

    private AccessibilityNodeInfo root() {
        AccessibilityNodeInfo r = getRootInActiveWindow();
        // 톡백이 말로의 판을 읽고 있으면 판이 지금 창으로 나온다. 그 아래의 앱을 본다
        if (r != null && (r.getWindow() == null || r.getWindow().getType() != AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY)) return r;
        for (AccessibilityWindowInfo w : getWindows()) if (w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION && w.getRoot() != null) return w.getRoot();
        return null;
    }

    synchronized Object look() throws Exception {
        unmark(); did = false; settle(0);
        JSONObject o = null;
        for (int i = 0; i < 5; i++) { AccessibilityNodeInfo r = root(); if (r != null) { o = read(r); if (o.getJSONArray("items").length() > 0) break; } SystemClock.sleep(500); }
        if (o == null) throw new Exception("화면을 읽지 못했습니다.");
        return o;
    }

    private JSONObject read(AccessibilityNodeInfo r) throws Exception {
        nodes.clear(); nodes.add(null); spots.clear();
        screenH = getResources().getDisplayMetrics().heightPixels;
        JSONArray items = new JSONArray(); boolean[] more = {false};
        walk(r, items, more, 0, new HashSet<>());
        String pkg = String.valueOf(r.getPackageName()), title = pkg;
        try { title = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString(); } catch (Exception e) { /* 이름을 못 찾으면 묶음 이름 */ }
        return new JSONObject().put("title", title).put("app", pkg).put("items", items).put("more", more[0]).put("self", pkg.equals(getPackageName()));
    }

    private static String s(CharSequence c) { return c == null ? "" : c.toString().replaceAll("[\\s\\u200b\\ufffc]+", " ").trim(); }
    private static boolean act(AccessibilityNodeInfo n) { return n.isClickable() || n.isCheckable() || n.isEditable() || n.isLongClickable() && n.isFocusable(); }

    private void walk(AccessibilityNodeInfo n, JSONArray items, boolean[] more, int depth, Set<Integer> taken) throws Exception {
        if (n == null || !n.isVisibleToUser() || depth > 60 || items.length() > 260) return;
        if (n.isScrollable()) {
            boolean fwd = n.getActionList().contains(AccessibilityAction.ACTION_SCROLL_FORWARD);
            more[0] |= fwd; add(items, n, "목록", "").put("disabled", false);
        }
        if (act(n)) {
            String role = role(n), label = label(n, 0, true); AccessibilityNodeInfo box = n.isCheckable() || n.isEditable() ? null : box(n);
            if (box != null) { // 줄을 누르면 그 줄의 스위치가 바뀐다. 톡백처럼 하나로 읽는다: "비행기 모드, 꺼짐"
                JSONObject o = add(items, n, role(box), label).put("tap", true).put("checked", box.isChecked()); if (!n.isEnabled()) o.put("disabled", true); return;
            }
            if (label.isEmpty() && n.isCheckable()) label = row(n);
            JSONObject o = add(items, n, role, label).put("tap", true);
            if (label.isEmpty() && n.getViewIdResourceName() != null) o.put("hint", n.getViewIdResourceName().replaceAll(".*[/:]", ""));
            if (n.isPassword()) o.put("password", true);
            else if (n.isEditable()) { String v = s(n.getText()); if (!n.isShowingHintText() && !v.isEmpty() && !v.equals(label)) o.put("value", v.length() > 200 ? v.substring(0, 200) : v); }
            if (n.isCheckable()) o.put("checked", n.isChecked()); else if (n.isSelected()) o.put("checked", true);
            if (!n.isEnabled()) o.put("disabled", true);
            for (int i = 0; i < n.getChildCount(); i++) onlyActions(n.getChild(i), items, more, depth + 1, taken);
            return;
        }
        String own = n.isPassword() ? "" : text(n);
        if (!own.isEmpty()) add(items, n, "글", own.length() > 500 ? own.substring(0, 500) : own);
        // 묶음에 설명이 붙어 있으면 그 안의 글은 같은 말의 되풀이다
        boolean group = !own.isEmpty() && n.getContentDescription() != null;
        for (int i = 0; i < n.getChildCount(); i++) if (group) onlyActions(n.getChild(i), items, more, depth + 1, taken); else walk(n.getChild(i), items, more, depth + 1, taken);
    }
    /** 이미 합쳐 읽은 묶음 안에서는 따로 누를 수 있는 것만 더한다 */
    private void onlyActions(AccessibilityNodeInfo n, JSONArray items, boolean[] more, int depth, Set<Integer> taken) throws Exception {
        if (n == null || !n.isVisibleToUser() || depth > 60) return;
        if (act(n) || n.isScrollable()) { walk(n, items, more, depth, taken); return; }
        for (int i = 0; i < n.getChildCount(); i++) onlyActions(n.getChild(i), items, more, depth + 1, taken);
    }
    private android.util.DisplayMetrics size; private long sized;
    private android.util.DisplayMetrics size() { if (size == null || SystemClock.uptimeMillis() - sized > 1000) { size = new android.util.DisplayMetrics(); getSystemService(android.view.WindowManager.class).getDefaultDisplay().getRealMetrics(size); sized = SystemClock.uptimeMillis(); } return size; }
    private JSONObject add(JSONArray items, AccessibilityNodeInfo n, String role, String label) throws Exception {
        JSONObject o = new JSONObject().put("id", nodes.size()).put("role", role).put("label", label); nodes.add(n); items.put(o);
        android.util.DisplayMetrics d = size(); Rect q = new Rect(); n.getBoundsInScreen(q); if (!q.isEmpty()) { o.put("x", Math.max(0, Math.min(100, q.centerX() * 100 / d.widthPixels))).put("y", Math.max(0, Math.min(100, q.centerY() * 100 / d.heightPixels))); if (q.width() > d.widthPixels * 7 / 10) o.put("wide", true); if (q.width() <= 56 * d.density && q.height() <= 56 * d.density) o.put("small", true); } return o;
    }
    private static String text(AccessibilityNodeInfo n) { String d = s(n.getContentDescription()); return d.isEmpty() ? s(n.getText()) : d; }
    private static String label(AccessibilityNodeInfo n, int depth, boolean top) {
        if (n == null || depth > 8) return "";
        if (n.isPassword() || n.isEditable()) {
            String d = s(n.getContentDescription()); if (d.isEmpty()) d = s(n.getHintText());
            if (d.isEmpty() && n.getLabeledBy() != null) d = s(n.getLabeledBy().getText());
            if (d.isEmpty() && n.isPassword()) d = "비밀번호";
            return d;
        }
        String own = text(n); if (!own.isEmpty()) return cut(own);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n.getChildCount() && b.length() < 160; i++) {
            AccessibilityNodeInfo c = n.getChild(i);
            if (c == null || !c.isVisibleToUser() || c.isClickable() && c.isEnabled() && !top) continue;
            if (c.isClickable()) continue; // 따로 누를 수 있는 것은 제 이름으로 따로 나온다
            String t = label(c, depth + 1, false); if (!t.isEmpty()) b.append(b.length() > 0 ? ", " : "").append(t);
        }
        return cut(b.toString());
    }
    /** 누를 수 있는 줄 안에 든 단 하나의 스위치나 체크 상자. 그것만 따로 누를 수 있으면 줄과는 다른 일을 하는 것이라 묶지 않는다 */
    private static AccessibilityNodeInfo box(AccessibilityNodeInfo row) {
        List<AccessibilityNodeInfo> l = new ArrayList<>(); inside(row, l, 0); AccessibilityNodeInfo b = l.size() == 1 ? l.get(0) : null;
        return b != null && b.isCheckable() && !b.isClickable() && !b.isEditable() ? b : null;
    }
    private static void inside(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> l, int depth) { for (int i = 0; i < n.getChildCount() && depth < 8 && l.size() < 2; i++) { AccessibilityNodeInfo c = n.getChild(i); if (c == null || !c.isVisibleToUser()) continue; if (act(c)) l.add(c); else inside(c, l, depth + 1); } }
    /** 이름 없는 스위치는 같은 줄에 적힌 제목이 그 이름이다 */
    private String row(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo p = n.getParent(); Rect q = new Rect();
        for (int i = 0; i < 4 && p != null; i++, p = p.getParent()) { p.getBoundsInScreen(q); if (q.height() > 200 * size().density) return ""; String t = label(p, 0, true); if (!t.isEmpty()) { int c = t.indexOf(", "); return c > 0 ? t.substring(0, c) : t; } }
        return "";
    }
    private static String cut(String t) { return t.length() > 180 ? t.substring(0, 180) : t; }
    private static String role(AccessibilityNodeInfo n) {
        String c = String.valueOf(n.getClassName()); String x = n.getExtras() == null ? "" : String.valueOf(n.getExtras().getCharSequence("AccessibilityNodeInfo.chromeRole"));
        String d = n.getExtras() == null ? "" : String.valueOf(n.getExtras().getCharSequence("AccessibilityNodeInfo.roleDescription"));
        if (n.isEditable() || c.endsWith("EditText")) return "입력칸";
        if (c.endsWith("Switch") || c.endsWith("ToggleButton") || x.equals("switch")) return "스위치";
        if (c.endsWith("RadioButton")) return "라디오";
        if (c.endsWith("CheckBox") || n.isCheckable()) return "체크";
        if (x.equals("link") || d.equals("링크") || d.equalsIgnoreCase("link")) return "링크";
        if (c.contains("Tab") || x.equals("tab") || d.equals("탭") || d.equalsIgnoreCase("tab")) return "탭";
        return "버튼";
    }

    private AccessibilityNodeInfo get(int id) throws Exception {
        AccessibilityNodeInfo n = id > 0 && id < nodes.size() ? nodes.get(id) : null;
        if (n == null || !n.refresh()) throw new Exception("화면이 바뀌었습니다. 화면을 다시 읽으세요.");
        return n;
    }
    synchronized Object tap(int id) throws Exception {
        if (spots.containsKey(id)) { Rect q = spots.get(id); press(q.centerX(), q.centerY()); settle(500); return see(App.core().eyes()); }
        AccessibilityNodeInfo n = get(id);
        if (!n.isEnabled()) throw new Exception("지금은 누를 수 없는 버튼입니다.");
        AccessibilityNodeInfo c = n; for (int i = 0; c != null && !c.isClickable() && i < 6; i++) c = c.getParent();
        touched();
        if (c == null || !c.performAction(AccessibilityNodeInfo.ACTION_CLICK)) { Rect r = new Rect(); n.getBoundsInScreen(r); if (r.isEmpty()) throw new Exception("누르지 못했습니다."); press(r.centerX(), r.centerY()); }
        return after();
    }
    synchronized Object type(int id, String text, boolean enter) throws Exception {
        AccessibilityNodeInfo n = get(id);
        if (n.isPassword()) throw new Exception("비밀번호 칸에는 쓰지 않습니다.");
        n.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
        Bundle b = new Bundle(); b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        if (!n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)) {
            // 누르면 입력칸이 새로 열리는 검색 상자가 많다
            if (!n.isEditable()) throw new Exception("쓸 수 있는 칸이 아닙니다. 먼저 눌러 보세요.");
            throw new Exception("쓰지 못했습니다.");
        }
        if (enter && android.os.Build.VERSION.SDK_INT >= 30) n.performAction(AccessibilityAction.ACTION_IME_ENTER.getId());
        touched(); return after();
    }
    synchronized Object scroll(String dir, int id) throws Exception {
        AccessibilityNodeInfo n = null; boolean side = dir.equals("left") || dir.equals("right");
        if (id > 0) n = get(id);
        else { long best = 0; for (AccessibilityNodeInfo x : nodes) if (x != null && x.isScrollable() && x.refresh()) { Rect r = new Rect(); x.getBoundsInScreen(r); long a = (long) r.width() * r.height(); if (a > best) { best = a; n = x; } } }
        boolean ok = false;
        if (n != null && !side) ok = n.performAction(dir.equals("down") ? AccessibilityNodeInfo.ACTION_SCROLL_FORWARD : AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD);
        if (n != null && side) ok = n.performAction((dir.equals("right") ? AccessibilityAction.ACTION_SCROLL_RIGHT : AccessibilityAction.ACTION_SCROLL_LEFT).getId());
        if (!ok) {
            Rect r = new Rect(); if (n != null) n.getBoundsInScreen(r); if (r.isEmpty()) r.set(0, screenH / 5, getResources().getDisplayMetrics().widthPixels, screenH * 4 / 5);
            int x = r.centerX(), y = r.centerY(), w = r.width() * 3 / 10, h = r.height() * 3 / 10;
            switch (dir) { case "down" -> stroke(x, y + h, x, y - h, 350); case "up" -> stroke(x, y - h, x, y + h, 350); case "right" -> stroke(x + w, y, x - w, y, 350); default -> stroke(x - w, y, x + w, y, 350); }
        }
        touched(); return after();
    }
    /** 화면에 보이는 사진 하나, 없으면 화면 전체. 저장하지 않고 두뇌에 넘긴다. 보낼지는 두뇌가 사람에게 묻는다. */
    synchronized Object photo(boolean whole) throws Exception {
        if (android.os.Build.VERSION.SDK_INT < 30) throw new Exception("안드로이드 11보다 낮아 화면을 볼 수 없습니다.");
        settle(0);
        AccessibilityNodeInfo r = root(); if (r == null) throw new Exception("화면을 읽지 못했습니다.");
        JSONObject o = read(r);
        if (o.getBoolean("self")) return new JSONObject().put("self", true);
        JSONObject out = new JSONObject().put("title", o.getString("title")).put("app", o.getString("app"));
        android.util.DisplayMetrics d = new android.util.DisplayMetrics(); getSystemService(android.view.WindowManager.class).getDefaultDisplay().getRealMetrics(d);
        boolean[] secret = {false}; Rect best = new Rect(); picture(r, d.widthPixels, d.heightPixels, best, secret, 0);
        if (secret[0]) return out.put("password", true);
        android.graphics.Bitmap b = Shot.take(this);
        if (whole) best.setEmpty();
        if (!best.isEmpty() && best.intersect(0, 0, b.getWidth(), b.getHeight())) b = android.graphics.Bitmap.createBitmap(b, best.left, best.top, best.width(), best.height()); else whole = true;
        if (Shot.blank(b)) throw new Exception("이 앱이 화면 찍기를 막아 두었습니다.");
        return out.put("whole", whole).put("image", Shot.jpeg(b));
    }
    /** 가장 아래에 보이는 큰 그림. 화면을 거의 덮는 것은 바탕 그림일 수 있어 화면 전체로 친다 */
    private static void picture(AccessibilityNodeInfo n, int w, int h, Rect best, boolean[] secret, int depth) {
        if (n == null || !n.isVisibleToUser() || depth > 60) return;
        if (n.isPassword()) secret[0] = true;
        String c = String.valueOf(n.getClassName()), t = text(n);
        if (n.getChildCount() == 0 && (c.contains("Image") || t.matches("(?i)(사진|이미지|그림|photo|image).{0,12}"))) {
            Rect q = new Rect(); n.getBoundsInScreen(q);
            if (q.width() >= w / 5 && q.height() >= h * 8 / 100 && (long) q.width() * q.height() < (long) w * h * 85 / 100 && q.bottom >= best.bottom) best.set(q);
        }
        for (int i = 0; i < n.getChildCount(); i++) picture(n.getChild(i), w, h, best, secret, depth + 1);
    }
    // ── 이름표가 없는 화면: 찍어서 이 휴대폰 안에서 글자를 읽고, 그 자리를 누른다 ──
    private android.graphics.Bitmap shot() throws Exception {
        if (android.os.Build.VERSION.SDK_INT < 30) throw new Exception("안드로이드 11보다 낮아 화면을 볼 수 없습니다.");
        if (mark != null && mark.up()) { unmark(); SystemClock.sleep(80); } aside(true);
        try { android.graphics.Bitmap b = Shot.take(this); if (Shot.blank(b)) throw new Exception("이 앱이 화면 찍기를 막아 두었습니다."); return b; } finally { aside(false); }
    }
    synchronized Object see(Eyes eyes) throws Exception {
        settle(0);
        AccessibilityNodeInfo r = root(); JSONObject o = r == null ? new JSONObject().put("title", "").put("app", "").put("items", new JSONArray()).put("more", false) : read(r);
        if (o.optBoolean("self")) return o;
        android.graphics.Bitmap b = shot(); JSONArray items = o.getJSONArray("items");
        List<Rect> known = new ArrayList<>(); // 이미 이름으로 읽은 자리의 글자는 되풀이하지 않는다
        for (int i = 0; i < items.length(); i++) { JSONObject x = items.getJSONObject(i); if (x.optString("label").isEmpty() || x.optString("role").equals("목록")) continue; Rect q = new Rect(); nodes.get(x.getInt("id")).getBoundsInScreen(q); known.add(q); }
        int bar = getResources().getDimensionPixelSize(getResources().getIdentifier("status_bar_height", "dimen", "android"));
        for (com.google.mlkit.vision.text.Text.Line l : eyes.lines(b)) {
            Rect q = l.getBoundingBox(); String t = s(l.getText()); if (q == null || t.isEmpty() || q.bottom <= bar) continue;
            boolean dup = false; for (Rect k : known) dup |= k.contains(q.centerX(), q.centerY()) && (long) k.width() * k.height() < (long) b.getWidth() * b.getHeight() / 3;
            if (dup) continue;
            int id = nodes.size(); nodes.add(null); spots.put(id, q);
            items.put(new JSONObject().put("id", id).put("role", "이미지 글자").put("label", cut(t)).put("tap", true).put("x", q.centerX() * 100 / b.getWidth()).put("y", q.centerY() * 100 / b.getHeight()));
        }
        return o.put("seen", true);
    }
    /** AI에게 보일 화면 그림과, 가려야 할 글자의 자리. 보낼지와 무엇을 가릴지는 두뇌가 정한다 */
    synchronized Object picture() throws Exception {
        settle(0);
        AccessibilityNodeInfo r = root(); if (r == null) throw new Exception("화면을 읽지 못했습니다.");
        boolean[] secret = {false}; picture(r, 1, 1, new Rect(), secret, 0);
        String pkg = String.valueOf(r.getPackageName()), title = pkg; try { title = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString(); } catch (Exception e) { /* 묶음 이름 */ }
        JSONObject out = new JSONObject().put("title", title).put("app", pkg); if (pkg.equals(getPackageName())) return out.put("self", true);
        if (secret[0]) return out.put("password", true);
        android.graphics.Bitmap b = shot(); JSONArray lines = new JSONArray(); double w = b.getWidth(), h = b.getHeight();
        for (com.google.mlkit.vision.text.Text.Line l : App.core().eyes().lines(b)) { Rect q = l.getBoundingBox(); if (q != null) lines.put(new JSONObject().put("t", l.getText()).put("x", q.left / w).put("y", q.top / h).put("w", q.width() / w).put("h", q.height() / h)); }
        return out.put("lines", lines).put("image", Shot.jpeg(b));
    }
    /** 그림에서 본 자리를 누른다. 0에서 100까지 */
    synchronized Object point(double x, double y, Eyes eyes) throws Exception {
        android.util.DisplayMetrics d = new android.util.DisplayMetrics(); getSystemService(android.view.WindowManager.class).getDefaultDisplay().getRealMetrics(d);
        press((int) (d.widthPixels * Math.max(0, Math.min(99.5, x)) / 100), (int) (d.heightPixels * Math.max(0, Math.min(99.5, y)) / 100)); settle(500); return see(eyes);
    }
    /** 손가락으로 누르듯 누른다. 톡백이 켜져 있으면 그 자리만 비켜 달라고 하고, 옛 안드로이드에서는 먼저 대고 두 번 탭한다 */
    private void press(int x, int y) {
        aside(true); touched();
        try {
            if (!App.core().reader.on()) { stroke(x, y, x, y, 60); return; }
            if (android.os.Build.VERSION.SDK_INT >= 30) { // 누를 자리만 잠깐, 톡백을 거치지 않고 앱에 바로 닿게 한다
                android.graphics.Region hole = new android.graphics.Region(x - 24, y - 24, x + 24, y + 24);
                setTouchExplorationPassthroughRegion(android.view.Display.DEFAULT_DISPLAY, hole); SystemClock.sleep(120);
                try { stroke(x, y, x, y, 60); SystemClock.sleep(260); } finally { setTouchExplorationPassthroughRegion(android.view.Display.DEFAULT_DISPLAY, new android.graphics.Region()); }
                return;
            }
            stroke(x, y, x, y, 60); SystemClock.sleep(450);
            Path a = new Path(); a.moveTo(x, y); Path b = new Path(); b.moveTo(x, y);
            dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(a, 0, 50)).addStroke(new GestureDescription.StrokeDescription(b, 150, 50)).build(), null, null);
            SystemClock.sleep(500);
        } finally { aside(false); }
    }
    /**
     * 그 버튼에 갖다 대기만 한다. 누르는 것은 사람이 한다.
     * 톡백을 쓰시면 톡백의 초점을 그 버튼으로 옮기고, 이름표가 없어 그림에서 찾은 자리면 읽히고 눌리는 버튼을 하나 얹어 거기로 옮긴다. 톡백이 없으면 테두리를 둘러 보여 드린다
     * @param stay 다 하실 때까지 기다리는 중이라 판을 남긴다. 판이 그 버튼을 가리면 치운다
     */
    /** 테두리만 먼저 두른다. 말로가 말하는 동안, 함께 보시는 분은 자리를 아신다. 톡백의 초점은 건드리지 않는다 */
    synchronized Object mark(int id) throws Exception {
        Rect r = new Rect(); AccessibilityNodeInfo n = spots.containsKey(id) ? null : get(id); if (n == null) r.set(spots.get(id)); else n.getBoundsInScreen(r); if (mark == null) mark = new Mark(this); Mark m = mark; if (r.isEmpty()) return false;
        did = false; App.core().main.post(() -> m.frame(r)); ringed(n, r); return true;
    }
    synchronized Object aim(int id, String label, boolean stay) throws Exception {
        boolean talk = App.core().reader.on(); Rect r = new Rect(); android.os.Handler ui = App.core().main; if (mark == null) mark = new Mark(this); Mark m = mark;
        ringed = null; if (did && !talk) { did = false; ui.post(() -> clear(r, stay)); return new JSONObject().put("ok", true); }
        if (spots.containsKey(id)) {
            r.set(spots.get(id)); int x = r.centerX(), y = r.centerY();
            if (talk) ui.post(() -> { clear(r, stay); m.stand(r, label, () -> new Thread(() -> press(x, y)).start()); }); else ui.post(() -> { clear(r, stay); m.frame(r); });
            SystemClock.sleep(talk ? 900 : 100); return new JSONObject().put("ok", !talk || m.held()).put("stand", talk);
        }
        AccessibilityNodeInfo n = get(id); n.performAction(AccessibilityAction.ACTION_SHOW_ON_SCREEN.getId()); SystemClock.sleep(150); n = get(id); n.getBoundsInScreen(r);
        if (!talk) { ui.post(() -> { clear(r, stay); m.frame(r); }); ringed(n, r); return new JSONObject().put("ok", !r.isEmpty()); }
        ui.post(m::hide);
        // 말로의 판이 사라지면 톡백이 스스로 첫 자리를 다시 고른다. 그 뒤에 옮기고, 빼앗겼으면 한 번 더 옮긴다
        ui.post(() -> clear(r, stay)); boolean ok = false;
        for (int i = 0; i < 8; i++) {
            SystemClock.sleep(i == 0 ? 120 : 180); if (!n.refresh()) break;
            if (n.isAccessibilityFocused()) { if (ok) break; ok = true; continue; }
            ok = n.performAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS);
            if (!ok && i > 2) { AccessibilityNodeInfo p = n.getParent(); if (p != null && p.isClickable()) n = p; }
        }
        ok = n.refresh() && n.isAccessibilityFocused(); Core.log("aim " + ok + " " + label);
        return new JSONObject().put("ok", ok);
    }
    private static void clear(Rect r, boolean stay) { if (!stay || panel != null && panel.covers(r)) panelHide(); }
    /** 톡백이 방금까지 머물던 자리. 이름이 없으면 그 그림 속의 글자와 곁의 글도 함께 */
    synchronized Object focused(Eyes eyes) throws Exception {
        AccessibilityNodeInfo n = stood == null ? null : stood.getSource(); if (n == null || !n.refresh() || !n.isVisibleToUser()) return null;
        nodes.clear(); nodes.add(null); spots.clear(); String name = act(n) ? label(n, 0, true) : text(n);
        JSONObject o = add(new JSONArray(), n, act(n) ? role(n) : "글", name); if (name.isEmpty() && n.getViewIdResourceName() != null) o.put("hint", n.getViewIdResourceName().replaceAll(".*[/:]", ""));
        if (!n.isEnabled()) o.put("disabled", true); if (n.isPassword()) return o.put("password", true);
        if (!name.isEmpty()) return o;
        JSONArray near = new JSONArray(); AccessibilityNodeInfo p = n.getParent(); for (int i = 0; p != null && i < p.getChildCount() && near.length() < 4; i++) { AccessibilityNodeInfo c = p.getChild(i); if (c == null || c.equals(n) || !c.isVisibleToUser()) continue; String t = label(c, 0, true); if (!t.isEmpty()) near.put(t); } o.put("near", near);
        if (android.os.Build.VERSION.SDK_INT >= 30) try {
            Rect r = new Rect(); n.getBoundsInScreen(r); android.graphics.Bitmap b = shot(); JSONArray in = new JSONArray(); if (r.intersect(0, 0, b.getWidth(), b.getHeight())) for (com.google.mlkit.vision.text.Text.Line l : eyes.lines(b)) { Rect q = l.getBoundingBox(); if (q != null && r.contains(q.centerX(), q.centerY()) && !s(l.getText()).isEmpty()) in.put(s(l.getText())); } o.put("inside", in);
        } catch (Exception e) { Core.log("focused " + e.getMessage()); }
        return o;
    }
    synchronized Object back() throws Exception { performGlobalAction(GLOBAL_ACTION_BACK); touched(); return after(); }

    private void stroke(int x1, int y1, int x2, int y2, long ms) {
        Path p = new Path(); p.moveTo(x1, y1); if (x1 != x2 || y1 != y2) p.lineTo(x2, y2);
        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), null, null);
        SystemClock.sleep(ms + 100);
    }
}
