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

    static void touched() { last = SystemClock.uptimeMillis(); }

    @Override protected void onServiceConnected() {
        self = this;
        getAccessibilityButtonController().registerAccessibilityButtonCallback(new AccessibilityButtonController.AccessibilityButtonCallback() {
            @Override public void onClicked(AccessibilityButtonController c) { App.core().listenNow(); }
        });
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) { touched(); }
    @Override public void onInterrupt() { }
    @Override public boolean onUnbind(android.content.Intent i) { self = null; return super.onUnbind(i); }
    @Override public void onDestroy() { self = null; super.onDestroy(); }

    /** 0.5초 동안 조용해질 때까지, 길어도 5초 */
    private void settle(long atLeast) {
        long t0 = SystemClock.uptimeMillis();
        SystemClock.sleep(atLeast);
        while (SystemClock.uptimeMillis() - last < 500 && SystemClock.uptimeMillis() - t0 < 5000) SystemClock.sleep(80);
    }

    private AccessibilityNodeInfo root() {
        AccessibilityNodeInfo r = getRootInActiveWindow();
        if (r != null) return r;
        for (AccessibilityWindowInfo w : getWindows()) if (w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION && w.getRoot() != null) return w.getRoot();
        return null;
    }

    synchronized Object look() throws Exception {
        settle(0);
        JSONObject o = null;
        for (int i = 0; i < 5; i++) { AccessibilityNodeInfo r = root(); if (r != null) { o = read(r); if (o.getJSONArray("items").length() > 0) break; } SystemClock.sleep(500); }
        if (o == null) throw new Exception("화면을 읽지 못했습니다.");
        return o;
    }

    private JSONObject read(AccessibilityNodeInfo r) throws Exception {
        nodes.clear(); nodes.add(null);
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
            String role = role(n), label = label(n, 0, true);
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
    private JSONObject add(JSONArray items, AccessibilityNodeInfo n, String role, String label) throws Exception {
        JSONObject o = new JSONObject().put("id", nodes.size()).put("role", role).put("label", label); nodes.add(n); items.put(o); return o;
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
        return "단추";
    }

    private AccessibilityNodeInfo get(int id) throws Exception {
        AccessibilityNodeInfo n = id > 0 && id < nodes.size() ? nodes.get(id) : null;
        if (n == null || !n.refresh()) throw new Exception("화면이 바뀌었습니다. 화면을 다시 읽으세요.");
        return n;
    }
    synchronized Object tap(int id) throws Exception {
        AccessibilityNodeInfo n = get(id);
        if (!n.isEnabled()) throw new Exception("지금은 누를 수 없는 단추입니다.");
        AccessibilityNodeInfo c = n; for (int i = 0; c != null && !c.isClickable() && i < 6; i++) c = c.getParent();
        touched();
        if (c == null || !c.performAction(AccessibilityNodeInfo.ACTION_CLICK)) { Rect r = new Rect(); n.getBoundsInScreen(r); if (r.isEmpty()) throw new Exception("누르지 못했습니다."); stroke(r.centerX(), r.centerY(), r.centerX(), r.centerY(), 60); }
        settle(350);
        return look();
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
        touched(); settle(300);
        return look();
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
        touched(); settle(400);
        return look();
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
    synchronized Object back() throws Exception { performGlobalAction(GLOBAL_ACTION_BACK); touched(); settle(400); return look(); }

    private void stroke(int x1, int y1, int x2, int y2, long ms) {
        Path p = new Path(); p.moveTo(x1, y1); if (x1 != x2 || y1 != y2) p.lineTo(x2, y2);
        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), null, null);
        SystemClock.sleep(ms + 100);
    }
}
