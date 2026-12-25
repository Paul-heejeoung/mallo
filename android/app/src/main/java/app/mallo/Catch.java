package app.mallo;

import android.annotation.TargetApi;
import android.app.assist.AssistStructure;
import android.app.assist.AssistStructure.ViewNode;
import android.app.assist.AssistStructure.WindowNode;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.os.SystemClock;
import android.text.InputType;
import android.util.Pair;
import android.view.View;
import android.view.WindowManager;

import com.google.mlkit.vision.text.Text;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 측면 버튼으로 부르셨을 때 시스템이 넘겨준 화면 한 장: 앞에 있던 앱이 알려 준 글과 화면 그림.
 * 메모리에만 두고 파일로 적지 않으며, 말로를 닫으면 지운다. 읽은 모양은 접근성으로 읽은 것(Hands)과 같다.
 */
@TargetApi(31)
final class Catch {
    final long at = SystemClock.uptimeMillis();
    boolean textIn, shotIn; // 다 왔다. 주지 않는다는 답을 받아도 참이다
    boolean used;           // 이미 읽어 드렸다. 다음에는 새로 받는다
    boolean mine;           // 말로의 판이 함께 찍혔다. 그림은 쓰지 않는다
    boolean off;            // 휴대폰 설정에서 화면 읽기가 꺼져 있다
    boolean lock;           // 쓸어서 푸는 잠금 화면이다. 시스템은 그 뒤에 있던 앱의 이름을 준다
    private final Core core;
    private AssistStructure text;
    private Bitmap shot;
    private String front = ""; // 앞에 있던 앱의 묶음 이름

    Catch(Core c, List<ComponentName> top) { core = c; if (top != null && !top.isEmpty()) front = top.get(0).getPackageName(); }

    /** 화면을 둘로 나눠 쓰시면 쓰시던 쪽 하나만 본다 */
    void text(AssistStructure s, boolean focused) { if (s != null && (text == null || focused)) text = s; }
    void shot(Bitmap b) { shotIn = true; if (b != null) shot = b.copy(Bitmap.Config.ARGB_8888, true); }
    /** 말로의 판이 그림에 찍혔는지. 판의 노란 테두리로 안다 */
    boolean shows(Rect r) {
        if (shot == null || r.isEmpty()) return false; int hit = 0, all = 0;
        for (int i = 3; i < 8; i++) for (int x : new int[]{r.left + 2, r.right - 3}) { int y = r.top + r.height() * i / 10; if (x < 0 || y < 0 || x >= shot.getWidth() || y >= shot.getHeight()) continue; int p = shot.getPixel(x, y); all++; if (Math.abs(Color.red(p) - 0xff) + Math.abs(Color.green(p) - 0xc9) + Math.abs(Color.blue(p) - 0x2e) < 40) hit++; }
        return hit > all / 2;
    }
    /** 판이 찍힌 자리를 지운다. 말로가 한 말을 그 앱의 글로 읽지 않게 */
    void rub(Rect r) { if (shot != null) new Canvas(shot).drawRect(r, new Paint()); }
    boolean empty() { return text == null && shot == null; }
    long age() { return SystemClock.uptimeMillis() - at; }

    /** 읽은 것 하나와 화면에서의 자리. 자리를 알려 주지 않는 앱도 있어 null 일 수 있다 */
    private static final class One { final JSONObject o; Rect r; One(JSONObject o, Rect r) { this.o = o; this.r = r; } }
    private int count; private boolean more, blocked, secret; private Rect screen;
    private final Rect best = new Rect(), wins = new Rect(); // 가장 아래에 보이는 큰 그림, 글을 읽은 창들의 자리
    private ViewNode stood, around; private Rect spot; private boolean soft; // 톡백이 머물던 것과 그 묶음. 웹은 알려 주지 않는다

    // ── 앱이 알려 준 글 (화면 스레드 밖에서 부른다) ──
    private List<One> read() throws Exception {
        List<One> all = new ArrayList<>(); count = 0; more = blocked = secret = false; best.setEmpty(); wins.setEmpty(); stood = around = null; spot = null;
        screen = new Rect(core.app.getSystemService(WindowManager.class).getMaximumWindowMetrics().getBounds());
        for (int i = 0; lock && text != null && i < text.getWindowNodeCount(); i++) { ViewNode r = text.getWindowNodeAt(i).getRootViewNode(); if (r != null && r.getVisibility() == View.VISIBLE) lock = false; } // 걸려 온 전화나 알람은 잠금 화면 위에 뜬다. 뒤에 가려진 앱은 창이 감춰져 있다
        if (text == null || lock) return all;
        List<WindowNode> w = new ArrayList<>(); for (int i = 0; i < text.getWindowNodeCount(); i++) if (text.getWindowNodeAt(i).getRootViewNode() != null) w.add(0, text.getWindowNodeAt(i));
        w.sort((a, b) -> Long.compare((long) a.getWidth() * a.getHeight(), (long) b.getWidth() * b.getHeight())); // 띄운 차례로 오는데, 위에 뜬 창은 바탕 창보다 작거나 나중에 떴다
        for (int i = 0; i < w.size(); i++) {
            WindowNode n = w.get(i); Rect in = new Rect(n.getLeft(), n.getTop(), n.getLeft() + n.getWidth(), n.getTop() + n.getHeight()); if (!in.intersect(screen)) continue;
            List<One> l = walk(n.getRootViewNode(), n.getLeft(), n.getTop(), in, 0, false, false); all.addAll(l); wins.union(in);
            boolean taps = false; for (One x : l) taps |= x.o.has("tap");
            if (taps || l.size() > 1) break; // 대화 상자가 떠 있으면 그 뒤의 것은 지금 쓸 수 없다. 짧은 도움말만 떠 있으면 아래도 읽는다
        }
        return all;
    }
    private JSONObject out(List<One> all) throws Exception {
        JSONArray items = new JSONArray(); int id = 0; float dot = core.app.getResources().getDisplayMetrics().density;
        for (int i = all.size() - 1; i > 0; i--) if (names(all.get(i - 1), all.get(i))) { all.get(i).o.put("label", all.get(i - 1).o.optString("label")); all.remove(i - 1); }
        for (One x : all) { x.o.put("id", ++id); if (x.r != null) x.o.put("x", part(x.r.centerX() - screen.left, screen.width())).put("y", part(x.r.centerY() - screen.top, screen.height())); if (x.r != null && x.r.width() > screen.width() * 7 / 10) x.o.put("wide", true); if (x.r != null && x.r.width() <= 56 * dot && x.r.height() <= 56 * dot) x.o.put("small", true); items.put(x.o); }
        return name(new JSONObject()).put("items", items).put("more", more).put("blocked", blocked && all.isEmpty()).put("off", off && empty()).put("none", empty());
    }
    /** 바로 앞이나 위의 짧은 글이 이 칸의 이름인지. 이름이 칸 밖에 글로만 적혀 있을 때가 많다 */
    private boolean names(One t, One box) {
        String l = t.o.optString("label"), b = box.o.optString("label"); if (!box.o.optString("role").equals("입력칸") || !t.o.optString("role").equals("글") || l.length() > 30 || !b.isEmpty() && !b.equals(l) && !(box.o.has("password") && b.equals("비밀번호")) || t.r == null || box.r == null) return false;
        boolean row = Math.min(t.r.bottom, box.r.bottom) - Math.max(t.r.top, box.r.top) > Math.min(t.r.height(), box.r.height()) / 2 && t.r.left < box.r.left && box.r.left - t.r.right < screen.width() / 8;
        return row || t.r.bottom <= box.r.top + 4 && box.r.top - t.r.bottom < screen.height() / 30 && Math.abs(t.r.left - box.r.left) < screen.width() / 12;
    }
    private static int part(int v, int of) { return Math.max(0, Math.min(100, v * 100 / Math.max(1, of))); }
    private JSONObject name(JSONObject o) throws Exception {
        if (lock) return o.put("title", "잠금 화면").put("app", "com.android.systemui");
        ComponentName c = text == null ? null : text.getActivityComponent(); String p = c != null ? c.getPackageName() : front == null ? "" : front, t = null; PackageManager m = core.app.getPackageManager();
        if (c != null) for (ResolveInfo h : m.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)) if (p.equals(h.activityInfo.packageName) && (c.getClassName().equals(h.activityInfo.name) || c.getClassName().equals(h.activityInfo.targetActivity))) { t = "홈 화면"; o.put("home", true); }
        for (String[] k : SYSTEM) if (t == null && (k[0].startsWith(".") ? p.endsWith(k[0]) : p.equals(k[0]))) t = k[1];
        if (t == null) try { t = m.getApplicationLabel(m.getApplicationInfo(p, 0)).toString(); } catch (Exception e) { t = "이름을 모르는 앱"; } // 묶음 이름(com.무엇)을 읽어 드리면 무슨 말인지 아실 수 없다
        return o.put("title", t).put("app", p);
    }
    /** 휴대폰이 띄우는 화면. 앱 이름이 '권한 관리자'나 'Android 시스템'이라 무슨 화면인지 알기 어렵다 */
    private static final String[][] SYSTEM = {{".permissioncontroller", "휴대폰 설정"}, {"android", "앱을 고르는 화면"}, {".intentresolver", "앱을 고르는 화면"}, {".packageinstaller", "앱 설치 화면"}, {".incallui", "전화"}};
    synchronized JSONObject look() throws Exception { return out(read()); }
    /** 부르시기 직전에 톡백이 있던 것. 이름이 없으면 그 그림 속의 글자와 곁의 글도 함께 준다. 모양은 접근성 판(Hands.focused)과 같다 */
    synchronized JSONObject focused(Eyes eyes) throws Exception {
        read(); ViewNode n = stood; if (n == null) return null;
        String c = kind(n, soft), tag = tag(n); boolean act = act(n, c, tag, soft), pass = password(n, s(n.getText())); String l = act || pass ? label(n, 0, soft) : own(n);
        JSONObject o = new JSONObject().put("role", act || pass ? role(n, c, tag) : "글").put("label", l); if (spot != null) o.put("x", part(spot.centerX() - screen.left, screen.width())).put("y", part(spot.centerY() - screen.top, screen.height()));
        if (!n.isEnabled()) o.put("disabled", true); if (pass) return o.put("password", true); if (!l.isEmpty()) return o;
        if (n.getIdEntry() != null) o.put("hint", n.getIdEntry());
        JSONArray near = new JSONArray(), in = new JSONArray(); for (int i = 0; around != null && i < around.getChildCount() && near.length() < 4; i++) { ViewNode k = around.getChildAt(i); String t = k == null || k == n || !shown(k) ? "" : label(k, 0, soft); if (!t.isEmpty()) near.put(t); }
        if (spot != null && !mine) try { for (Text.Line t : eyes.lines(picture())) { Rect q = t.getBoundingBox(); if (q != null && spot.contains(q.centerX(), q.centerY()) && !s(t.getText()).isEmpty()) in.put(s(t.getText())); } } catch (Exception e) { Core.log("focused " + e.getMessage()); }
        return o.put("near", near).put("inside", in);
    }

    // ── 그림 ──
    /** 이름표나 자리가 없는 화면: 그림에서 글자를 읽어 보탠다. 이미 이름으로 읽은 자리의 글자는 되풀이하지 않는다 */
    synchronized JSONObject see(Eyes eyes) throws Exception {
        List<One> all = read(), was = new ArrayList<>(all); Bitmap b = picture(); List<Text.Line> left = new ArrayList<>(); long whole = (long) b.getWidth() * b.getHeight();
        int bar = core.app.getResources().getDimensionPixelSize(core.app.getResources().getIdentifier("status_bar_height", "dimen", "android"));
        for (Text.Line l : eyes.lines(b)) {
            Rect q = l.getBoundingBox(); String t = key(l.getText()); if (q == null || t.isEmpty() || q.bottom <= bar || !wins.isEmpty() && !wins.contains(q.centerX(), q.centerY())) continue; // 대화 상자가 떠 있으면 그 뒤의 글자는 빼고 읽는다
            boolean dup = false; for (One x : was) if (x.r != null && !x.o.optString("label").isEmpty()) dup |= x.r.contains(q.centerX(), q.centerY()) && (area(x.r) < whole / 3 || t.length() > 3 && key(x.o.optString("label")).contains(t)); // 큰 묶음은 그 이름에 든 글일 때만 같은 말이다
            if (!dup) for (One x : was) if (x.r == null && first(x.o.optString("label")).equals(t)) { x.r = q; x.o.put("spot", true); dup = true; break; } // 이름은 있는데 자리가 없던 것이다
            if (!dup) left.add(l);
        }
        for (int i = left.size() - 1; i >= 0; i--) { // 이름표가 없는 작은 버튼의 그림 속 글자는 그 버튼의 이름이다
            Rect q = left.get(i).getBoundingBox(); One in = null; for (One x : was) if (x.r != null && x.o.has("tap") && !x.o.has("password") && !x.o.optString("role").equals("입력칸") && (x.o.optString("label").isEmpty() || x.o.has("drawn")) && (long) x.r.width() * x.r.height() < whole / 10 && x.r.contains(q.centerX(), q.centerY()) && (in == null || in.r.contains(x.r))) in = x;
            if (in != null) { String had = in.o.optString("label"), t = s(left.get(i).getText()) + (had.isEmpty() ? "" : " " + had); if (t.length() <= 24) { left.remove(i); in.o.put("label", t).put("drawn", true); } }
        }
        for (Text.Line l : left) {
            String t = key(l.getText()); boolean dup = false; for (One x : was) if (x.r == null || x.o.has("spot")) dup |= key(x.o.optString("label")).contains(t);
            if (!dup) all.add(new One(new JSONObject().put("role", "이미지 글자").put("label", cut(s(l.getText()))).put("tap", true), l.getBoundingBox()));
        }
        boolean got = all.size() > was.size(); for (One x : was) { x.o.remove("spot"); got |= x.o.has("drawn"); } return out(all).put("seen", got).put("looked", true); // 그림에서 보탠 것이 없으면 글자를 찍어 읽었다고 하지 않는다
    }
    private static String key(String t) { return t.replaceAll("[\\s,.·:()\\[\\]'\"“”‘’-]+", "").toLowerCase(Locale.ROOT); }
    private static String first(String label) { int i = label.indexOf(", "); return key(i < 0 ? label : label.substring(0, i)); }
    private Bitmap picture() throws Exception {
        if (blocked || shot != null && dark(shot)) throw new Exception("이 앱이 화면 찍기를 막아 두었습니다.");
        if (shot == null) throw new Exception("화면 그림을 받지 못했습니다."); return shot;
    }
    /** 막아 둔 화면은 새까맣게 온다. 맨 위의 시계와 맨 아래 줄은 휴대폰 것이라 빼고 본다 */
    private static boolean dark(Bitmap b) {
        for (int y = 3; y < 22; y++) for (int x = 1; x < 24; x++) if ((b.getPixel(b.getWidth() * x / 24, b.getHeight() * y / 24) & 0xffffff) != 0) return false;
        return true;
    }
    /** AI에게 보일 화면 그림과, 가려야 할 글자의 자리. 보낼지와 무엇을 가릴지는 두뇌가 정한다 */
    synchronized JSONObject picture(Eyes eyes) throws Exception {
        read(); JSONObject o = name(new JSONObject()); if (secret) return o.put("password", true);
        Bitmap b = picture(); JSONArray lines = new JSONArray(); double w = b.getWidth(), h = b.getHeight();
        for (Text.Line l : eyes.lines(b)) { Rect q = l.getBoundingBox(); if (q != null) lines.put(new JSONObject().put("t", l.getText()).put("x", q.left / w).put("y", q.top / h).put("w", q.width() / w).put("h", q.height() / h)); }
        return o.put("lines", lines).put("image", Shot.jpeg(b));
    }
    /** 화면에 보이는 사진 하나, 없으면 화면 전체 */
    synchronized JSONObject photo(boolean whole) throws Exception {
        read(); JSONObject o = name(new JSONObject()); if (secret) return o.put("password", true);
        Bitmap b = picture(); Rect r = new Rect(best); boolean one = !whole && !r.isEmpty() && r.intersect(0, 0, b.getWidth(), b.getHeight());
        return o.put("whole", !one).put("image", Shot.jpeg(one ? Bitmap.createBitmap(b, r.left, r.top, r.width(), r.height()) : b));
    }

    // ── 마디 하나씩 ──
    private static final String HOLDS = "(?i).*(scroll|recycler|listview|gridview|pager|webview).*"; // 밖으로 나간 것을 잘라 내는 묶음
    private static final String BOX = ".*(CheckBox|RadioButton|Switch|ToggleButton|CheckedTextView|CompoundButton)";
    /** px, py 는 부모의 왼쪽 위. only 면 글은 이미 이름에 합쳤으니 따로 누를 수 있는 것만 더한다. loose 면 자리를 알려 주지 않는 묶음의 안이다 */
    private List<One> walk(ViewNode n, int px, int py, Rect clip, int depth, boolean only, boolean loose) throws Exception {
        List<One> out = new ArrayList<>(); if (n == null || depth > 80 || count > 260) return out;
        if (n.isAssistBlocked()) { blocked = true; return out; }
        String tag = tag(n), t = s(n.getText()); if (!shown(n) || tag.equals("::marker")) return out;
        if (only && loose && n.getChildCount() == 0 && own(n).isEmpty() && String.valueOf(n.getClassName()).matches(BOX)) return out; // 컴포즈가 종류만 적어 둔 빈 마디. 바깥 것이 이미 체크 상자로 읽혔다(kind)
        boolean web = n.getHtmlInfo() != null, flat = n.getWidth() <= 0 && n.getHeight() <= 0; loose |= loose(n); String c = kind(n, loose);
        Rect r = new Rect(px + n.getLeft(), py + n.getTop(), px + n.getLeft() + n.getWidth(), py + n.getTop() + n.getHeight()), in = new Rect(r);
        boolean on = in.intersect(clip) && in.width() > 3 && in.height() > 3, here = on || flat && loose, did = false, pass = password(n, t); // 웹은 화면 밖의 글을 가장자리의 한 줄로 알려 준다
        if (!here && !flat && r.top >= clip.bottom - 3 && r.right > clip.left && r.left < clip.right && !own(n).isEmpty()) more = true;
        if (pass) secret |= here; if (here && n.isAccessibilityFocused()) { stood = n; spot = flat ? null : new Rect(in); soft = loose; }
        if (on && n.getChildCount() == 0 && c.contains("Image") && in.width() >= screen.width() / 5 && in.height() >= screen.height() * 8 / 100 && area(in) < area(screen) * 85 / 100 && in.bottom >= best.bottom) best.set(in);
        boolean wall = c.endsWith("WebView") || on && n.getChildCount() > 0 && area(in) > area(screen) * 6 / 10; // 화면을 거의 덮는 묶음은 누를 수 있다고 해도 버튼이 아니다
        if (here && !wall && act(n, c, tag, loose)) {
            boolean edit = edit(n, c, tag); String label = pass || edit ? named(n, pass) : label(n, 0, loose); did = true;
            JSONObject o = new JSONObject().put("role", role(n, c, tag)).put("label", label).put("tap", true); add(out, o, flat ? null : in);
            if (label.isEmpty() && n.getIdEntry() != null) o.put("hint", n.getIdEntry());
            if (pass) o.put("password", true); else if (edit && !t.isEmpty() && !t.equals(label) && (!web || typed(n, t, 0))) o.put("value", t.length() > 200 ? t.substring(0, 200) : t);
            if (!web && (c.matches(BOX) || loose && n.isCheckable())) o.put("checked", n.isChecked()); else if (n.isSelected() || !web && n.isChecked()) o.put("checked", true); // 웹은 지금 켜져 있는지를 알려 주지 않는다
            if (!n.isEnabled() || has(n, "disabled")) o.put("disabled", true);
        } else if (here && !only && !pass) {
            String para = web ? para(n) : null, own = para != null ? para : own(n);
            if (!own.isEmpty() && !wall) { add(out, new JSONObject().put("role", "글").put("label", own.length() > 500 ? own.substring(0, 500) : own), flat ? null : in); did = !s(n.getContentDescription()).isEmpty(); } // 묶음에 설명이 붙어 있으면 그 안의 글은 같은 말의 되풀이다
            if (para != null) return out;
        }
        Rect next = clip; if (!flat && c.matches(HOLDS)) { next = new Rect(clip); if (!next.intersect(r)) return out; }
        List<List<One>> kids = new ArrayList<>();
        for (int i = 0; i < n.getChildCount(); i++) { if (n.getChildAt(i) != null && n.getChildAt(i).isAccessibilityFocused()) around = n; List<One> k = walk(n.getChildAt(i), r.left - n.getScrollX(), r.top - n.getScrollY(), next, depth + 1, only || did, loose); if (!k.isEmpty()) kids.add(k); }
        if (did && out.get(0).o.optString("role").equals("버튼")) { // 버튼을 담은 묶음도 누를 수 있다고 적혀 오곤 한다. 이름이 없으면 톡백도 서지 않는 자리이고, 물음과 대답 버튼들을 담은 창은 버튼이 아니라 글이다
            int taps = 0; for (List<One> k : kids) for (One x : k) if (x.o.has("tap")) taps++; String l = out.get(0).o.optString("label");
            if (taps > 0 && l.isEmpty()) out.remove(0); else if (taps > 1 && l.endsWith("?")) out.get(0).o.put("role", "글").remove("tap");
        }
        if (!web && !loose) order(kids);
        for (List<One> k : kids) out.addAll(k); return out;
    }
    private void add(List<One> l, JSONObject o, Rect r) { count++; l.add(new One(o, r)); }
    private static long area(Rect r) { return (long) r.width() * r.height(); }

    /** 위에서 아래로, 같은 줄은 왼쪽부터. 시스템은 그리는 차례로 넘겨주어 제목이 맨 뒤에 오기도 한다 */
    private static void order(List<List<One>> l) {
        List<Rect> at = new ArrayList<>(); for (List<One> k : l) { Rect u = null; for (One x : k) if (x.r != null) { if (u == null) u = new Rect(x.r); else u.union(x.r); } at.add(u); }
        for (int i = 1; i < l.size(); i++) for (int j = i; j > 0 && before(at.get(j), at.get(j - 1)); j--) { l.add(j - 1, l.remove(j)); at.add(j - 1, at.remove(j)); }
    }
    private static boolean before(Rect a, Rect b) {
        if (a == null || b == null) return false; if (a.bottom <= b.top) return true; if (b.bottom <= a.top) return false;
        boolean row = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height(), b.height()) / 2; // 반 넘게 겹치면 같은 줄이다
        return row && a.right <= b.left || !(row && b.right <= a.left) && a.top < b.top;
    }

    private static boolean shown(ViewNode n) { return n.getVisibility() == View.VISIBLE && n.getAlpha() > 0f && !n.isAssistBlocked(); }
    /** 자리를 알려 주지 않는 묶음(컴포즈)의 맨 위. 크기가 없는 마디가 제 번호 없이 하나 오고, 그 아래는 1부터 센 번호가 붙어 온다 */
    private static boolean loose(ViewNode n) {
        if (n.getWidth() > 0 && n.getHeight() > 0 && n.getChildCount() == 1) { ViewNode k = n.getChildAt(0); if (k != null && k.getId() == View.NO_ID && k.getHtmlInfo() == null && k.getWidth() == 0 && k.getHeight() == 0) for (int i = 0; i < k.getChildCount(); i++) { ViewNode g = k.getChildAt(i); if (g != null && g.getId() > 0 && g.getId() < 0x1000000 && g.getIdEntry() == null && g.getWidth() == 0) return true; } }
        return false;
    }
    /** 무엇인지. 컴포즈는 종류를 안쪽의 빈 마디에 따로 적어 준다 */
    private static String kind(ViewNode n, boolean loose) {
        String c = String.valueOf(n.getClassName()); if (loose && c.endsWith(".View")) for (int i = 0; i < n.getChildCount(); i++) { ViewNode k = n.getChildAt(i); if (k != null && k.getChildCount() == 0 && own(k).isEmpty() && String.valueOf(k.getClassName()).startsWith("android.widget.")) return String.valueOf(k.getClassName()); }
        return c;
    }

    static String s(CharSequence c) { return c == null ? "" : c.toString().replaceAll("[\\s\\u200b\\ufffc]+", " ").trim(); }
    private static String cut(String t) { return t.length() > 180 ? t.substring(0, 180) : t; }
    private static String own(ViewNode n) { String d = s(n.getContentDescription()); return d.isEmpty() ? s(n.getText()) : d; }
    private static String tag(ViewNode n) { return n.getHtmlInfo() == null || n.getHtmlInfo().getTag() == null ? "" : n.getHtmlInfo().getTag().toLowerCase(Locale.ROOT); }
    /** 웹이 적어 준 것. value 에는 비밀번호의 원문이 그대로 올 수 있어 어디에서도 읽지 않는다 */
    private static String attr(ViewNode n, String k) {
        if (n.getHtmlInfo() != null && n.getHtmlInfo().getAttributes() != null) for (Pair<String, String> p : n.getHtmlInfo().getAttributes()) if (k.equals(p.first)) return p.second == null ? "" : p.second.trim();
        return null;
    }
    private static boolean has(ViewNode n, String k) { return attr(n, k) != null; }
    private static String low(ViewNode n, String k) { String v = attr(n, k); return v == null ? "" : v.toLowerCase(Locale.ROOT); }
    /** 비밀번호 칸. 글은 앱이 빼고 주거나 점으로 주지만, 그래도 읽지 않는다 */
    private static boolean password(ViewNode n, String t) {
        int v = n.getInputType() & InputType.TYPE_MASK_VARIATION, k = n.getInputType() & InputType.TYPE_MASK_CLASS;
        if (k == InputType.TYPE_CLASS_TEXT && (v == InputType.TYPE_TEXT_VARIATION_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD) || k == InputType.TYPE_CLASS_NUMBER && v == InputType.TYPE_NUMBER_VARIATION_PASSWORD) return true;
        if (n.getAutofillHints() != null) for (String h : n.getAutofillHints()) if (h != null && h.toLowerCase(Locale.ROOT).contains("password")) return true;
        return low(n, "type").equals("password") || low(n, "autocomplete").contains("password") || t.matches("[•●∙⦁]{2,}");
    }
    private static boolean edit(ViewNode n, String c, String tag) { return c.endsWith("EditText") || c.endsWith("AutoCompleteTextView") || tag.equals("textarea") || tag.equals("input") && !low(n, "type").matches("button|submit|reset|image|checkbox|radio|hidden|file|range|color"); }
    /** 누를 수 있는 것. 웹은 그런 표시를 주지 않아 종류로 안다 */
    private static boolean act(ViewNode n, String c, String tag, boolean loose) {
        if (n.getHtmlInfo() != null) return edit(n, c, tag) || tag.matches("a|button|input|select|textarea|summary") && !low(n, "type").equals("hidden") || low(n, "role").matches("button|link|tab|menuitem|option|switch|checkbox|radio") || has(n, "onclick");
        return n.isClickable() || c.matches(BOX) || edit(n, c, tag) || loose && n.isCheckable() || n.isLongClickable() && n.isFocusable();
    }
    private static String role(ViewNode n, String c, String tag) {
        String t = low(n, "type"), r = low(n, "role");
        if (edit(n, c, tag)) return "입력칸";
        if (c.endsWith("Switch") || c.endsWith("ToggleButton") || r.equals("switch")) return "스위치";
        if (c.endsWith("RadioButton") || t.equals("radio")) return "라디오";
        if (c.matches(BOX) || t.equals("checkbox")) return "체크";
        if (tag.equals("a") || r.equals("link")) return "링크";
        return r.equals("tab") || c.contains("Tab") && !c.contains("Table") ? "탭" : "버튼";
    }
    /** 웹의 칸에 정말 적혀 있는 글인지. 빈 칸이면 그 자리에 칸 이름을 주는데, 적힌 글은 칸 안에 글로 한 번 더 온다 */
    private static boolean typed(ViewNode n, String t, int depth) { for (int i = 0; i < n.getChildCount() && depth < 5; i++) { ViewNode k = n.getChildAt(i); if (k != null && (t.contains(s(k.getText())) && !s(k.getText()).isEmpty() || typed(k, t, depth + 1))) return true; } return false; }
    /** 칸의 이름 */
    private static String named(ViewNode n, boolean pass) {
        String d = s(n.getContentDescription()); for (String k : new String[]{"aria-label", "placeholder", "title"}) if (d.isEmpty() && has(n, k)) d = s(attr(n, k));
        if (d.isEmpty()) d = n.getHtmlInfo() == null ? s(n.getHint()) : pass || typed(n, s(n.getText()), 0) ? "" : s(n.getText()); return !d.isEmpty() ? cut(d) : pass ? "비밀번호" : "";
    }
    private static String label(ViewNode n, int depth, boolean loose) {
        String c = kind(n, loose), tag = tag(n), t = s(n.getText()); boolean pass = password(n, t);
        if (pass || edit(n, c, tag)) return named(n, pass);
        String own = own(n); if (!own.isEmpty()) return cut(own);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n.getChildCount() && depth < 8 && b.length() < 160; i++) { ViewNode k = n.getChildAt(i); if (k == null || !shown(k) || k.isClickable()) continue; String x = label(k, depth + 1, loose); if (!x.isEmpty()) b.append(b.length() > 0 ? ", " : "").append(x); } // 따로 누를 수 있는 것은 제 이름으로 따로 나온다
        return cut(b.toString());
    }
    /** 웹의 한 문단. 굵은 글씨 따위로 토막 난 글을 한 번에 읽는다. 안에 링크나 칸이 있거나 문단이 더 들어 있으면 null */
    private static String para(ViewNode n) {
        if (n.getChildCount() < 2 || low(n, "display").startsWith("inline") || low(n, "display").isEmpty()) return null;
        StringBuilder b = new StringBuilder(); return line(n, b, 0) && !s(b).isEmpty() ? s(b) : null;
    }
    private static boolean line(ViewNode n, StringBuilder b, int depth) {
        for (int i = 0; i < n.getChildCount(); i++) {
            ViewNode k = n.getChildAt(i); if (k == null || !shown(k)) continue; String tag = tag(k), d = low(k, "display"); if (tag.equals("::marker")) continue;
            if (act(k, String.valueOf(k.getClassName()), tag, false) || depth > 6 || !d.isEmpty() && !d.startsWith("inline")) return false;
            if (tag.equals("br")) b.append(' '); else if (k.getChildCount() == 0) b.append(k.getText() == null ? "" : k.getText()); else if (!line(k, b, depth + 1)) return false;
        }
        return true;
    }
}
