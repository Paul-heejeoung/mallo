package app.mallo;

import android.annotation.TargetApi;
import android.app.KeyguardManager;
import android.app.assist.AssistStructure;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.service.voice.VoiceInteractionSession;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.function.Consumer;

/**
 * 측면 버튼으로 부르면 쓰시던 앱 위에 뜨는 말로. 접근성이나 알림 권한이 없어도 된다.
 * 부르시는 순간 시스템이 그때의 화면을 한 번 넘겨주고(Catch), 그 화면은 휴대폰 안에서만 읽는다.
 */
@TargetApi(31)
final class Peek extends VoiceInteractionSession {
    private static final String AGAIN = "app.mallo.again"; // 말로가 화면을 다시 받으려고 스스로 부른 것
    private final Core core = App.core();
    private FrameLayout stage;
    private Panel panel;
    private Catch got;
    private JSONObject held;         // 판을 그리기 전에 온 말
    private boolean drawn;
    boolean leaving;                 // 부탁하신 다른 화면을 열어 드리느라 닫는다. 하던 말은 마저 한다
    boolean locked;                  // 비밀번호로 잠긴 휴대폰에서 불렸다. 듣지도 읽지도 않는다
    private Consumer<Catch> asking;  // 다시 받은 화면을 기다리는 쪽
    private final Runnable draw = this::draw, late = () -> give(got);
    private final Rect seat = new Rect(); private int tries; // 판이 마지막으로 있던 자리, 판이 찍혀 다시 받은 횟수

    Peek(Context c) { super(c); }

    /** 말로 화면이 앞에 있거나 접근성이 켜져 있으면 이 창은 쓰지 않는다. 그쪽은 화면을 읽고 누를 수도 있다 */
    private boolean elsewhere() { return core.visible || Hands.self != null; }
    /** 비밀번호나 지문으로 잠겨 있는지. 이때는 누가 부르시는지 알 수 없다. 쓸어서 푸는 잠금은 누구나 풀 수 있으니 막지 않는다 */
    private boolean shut() { return core.app.getSystemService(KeyguardManager.class).isDeviceLocked(); }
    private static final String LOCKED = "휴대폰이 잠겨 있어요. 잠금을 푸시면 바로 들을게요.";
    private long until; private final Runnable opened = this::opened;
    /** 잠금을 푸시면 다시 부르지 않으셔도 이어서 듣는다. 1분이 지나면 판을 닫는다 */
    private void opened() {
        core.main.removeCallbacks(opened); if (!locked || core.peek != this) return;
        if (!shut()) show(new Bundle(), SHOW_WITH_ASSIST | SHOW_WITH_SCREENSHOT); else if (SystemClock.uptimeMillis() > until) hide(); else core.main.postDelayed(opened, 500);
    }
    private static boolean again(Bundle b) { return b != null && b.getBoolean(AGAIN); }

    @Override public void onPrepareShow(Bundle b, int flags) { super.onPrepareShow(b, flags); if (!again(b)) setUiEnabled(shut() || !elsewhere()); }

    @Override public View onCreateContentView() {
        stage = new FrameLayout(getContext());
        panel = new Panel(getContext(), stage, this::hide);
        return stage;
    }
    /** 창이 화면 전체라, 위의 상태 표시줄과 아래 줄만큼 스스로 비킨다. 화면을 돌리면 다시 잰다 */
    private void fit() {
        if (stage == null) return; android.graphics.Insets i = core.app.getSystemService(WindowManager.class).getCurrentWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        stage.setPadding(i.left, i.top, i.right, i.bottom);
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); fit(); core.main.postDelayed(this::fit, 400); }
    /** 판 밖은 아래 앱을 그대로 만질 수 있다 */
    @Override public void onComputeInsets(Insets in) {
        in.contentInsets.setEmpty(); in.touchableInsets = Insets.TOUCHABLE_INSETS_REGION; in.touchableRegion.setEmpty();
        Rect r = new Rect(); if (panel != null && panel.spot(r)) in.touchableRegion.set(r);
    }

    @Override public void onShow(Bundle b, int flags) {
        super.onShow(b, flags);
        boolean up = core.peek == this;
        if (again(b)) { if (!up) { hide(); return; } catchNew(b, flags); return; }
        locked = shut(); if (!locked && elsewhere()) { hide(); core.listenNow(); return; }
        core.peek = this; if (!locked) catchNew(b, flags); else { got = null; if (up) core.stopAll(); }
        Window w = getWindow().getWindow(); if (locked) w.addFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE); else w.clearFlags(WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE); // 잠금 번호를 자판이나 점자 단말기로 넣으실 때 말로의 창이 가로채지 않게
        if (up && !locked) got.mine = drawn; // 떠 있는데 또 부르셨다. 다시 말씀하시려는 것이고, 그림에는 이미 말로의 판이 찍혀 있다
        else {
            getWindow().setTitle(core.app.getString(R.string.app_name)); // 화면 낭독기가 읽는 창 이름
            w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND | WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION); w.addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(0); w.setNavigationBarColor(0); w.setNavigationBarContrastEnforced(false); w.setStatusBarContrastEnforced(false); fit(); // 아래 앱의 위아래 줄을 흐리게 덮지 않는다
            drawn = false; held = null; core.main.postDelayed(draw, 850); // 그림이 오지 않아도 오래 기다리지 않는다
        }
        core.buttons(); if (!locked) { core.listenNow(); return; }
        until = SystemClock.uptimeMillis() + 60000; core.main.postDelayed(opened, 500); draw(); still();
    }
    /** 잠겨 있다고 말한다. 화면 낭독기가 있으면 판의 글로 초점을 옮겨 읽게 한다 */
    void still() { panel(new JSONObject()); if (!core.reader.on()) core.tell("window.mallo.speaker.say(" + JSONObject.quote(LOCKED) + ",{remember:false})"); }
    @SuppressWarnings("deprecation") private void catchNew(Bundle b, int flags) {
        java.util.List<ComponentName> top = null; try { top = b.getParcelableArrayList("android.service.voice.FOREGROUND_ACTIVITIES"); } catch (Exception e) { /* 안 알려 주는 판도 있다 */ }
        got = new Catch(core, top); got.lock = core.app.getSystemService(KeyguardManager.class).isKeyguardLocked(); int no = getUserDisabledShowContext();
        got.off = (no & SHOW_WITH_ASSIST) != 0 || Asst.reading(core.app) < 1;
        got.textIn = (flags & SHOW_WITH_ASSIST) == 0; got.shotIn = (flags & SHOW_WITH_SCREENSHOT) == 0;
    }
    @Override public void onHandleAssist(AssistState s) {
        AssistStructure t = s.getAssistStructure(); Catch c = got; Core.log("peek text " + s.getIndex() + "/" + s.getCount() + " " + (t != null)); if (c == null) return;
        c.text(t, s.isFocused()); if (t == null || s.getIndex() >= s.getCount() - 1) c.textIn = true; came();
    }
    @Override public void onHandleScreenshot(Bitmap b) { Core.log("peek shot " + (b != null)); boolean late = drawn; draw(); Catch c = got; if (c == null) return; c.shot(b);
        if (late && !c.mine) { if (panel != null) panel.spot(seat); if (c.shows(seat)) { if (asking != null && tries++ < 2) { Core.log("peek shot again"); core.main.postDelayed(this::again, 260); return; } c.mine = asking == null; c.rub(seat); } } // 판을 감추기 전에 찍혔다
        came();
    }

    /** 판은 화면 그림을 받은 뒤에 그린다. 먼저 그리면 말로의 판이 그림에 찍힌다 */
    private void draw() {
        core.main.removeCallbacks(draw); if (drawn || core.peek != this) return; drawn = true;
        try { panel.show(held != null ? held : new JSONObject().put("text", "말로를 여는 중이에요.").put("state", "idle"), core); } catch (Exception e) { Core.log("peek " + e); } held = null;
    }
    void panel(JSONObject o) {
        if (locked) try { o = new JSONObject().put("text", LOCKED).put("state", "locked").put("focus", !o.has("text") || o.optBoolean("focus")); } catch (Exception e) { return; }
        if (drawn) { panel.show(o, core); return; }
        try { if (held != null && held.optBoolean("focus")) o.put("focus", true); } catch (Exception e) { /* 초점 표시만 잃는다 */ } held = o;
    }

    // ── 화면을 달라고 할 때 ──
    private void came() { if (asking != null && got.textIn && got.shotIn) give(got); }
    private void give(Catch c) { core.main.removeCallbacks(late); Consumer<Catch> a = asking; asking = null; if (panel != null) panel.away(false); if (a != null) a.accept(c); }
    /** fresh 면 지금 화면을 새로 받는다. 부르신 지 얼마 안 됐고 아직 읽어 드리지 않았으면 그때 받은 것이 지금 화면이다. stood 는 톡백이 있던 자리를 물으신 것으로, 다시 받으면 톡백이 말로의 판에 와 있어 부르신 때의 것을 쓴다 */
    private void screen(boolean fresh, boolean stood, Consumer<Catch> then) {
        if (core.peek != this) { then.accept(null); return; }
        if (asking != null) give(null);
        Catch c = got; asking = then; tries = 0; core.main.postDelayed(late, 4000);
        if (c != null && (stood || !c.mine && (!fresh || !c.used && c.age() < 20000))) { came(); return; }
        panel.spot(seat); panel.away(true); boolean[] went = {false}; // 판이 그림에 찍히지 않게 비킨다. 판을 감춘 화면이 정말 그려진 뒤에 부른다
        Runnable go = () -> { if (!went[0]) { went[0] = true; again(); } }; stage.getViewTreeObserver().registerFrameCommitCallback(() -> core.main.postDelayed(go, 90)); stage.invalidate(); core.main.postDelayed(go, 600);
    }
    private void again() { if (asking == null) return; if (core.peek != this) { give(null); return; } core.main.removeCallbacks(late); core.main.postDelayed(late, 4000); Bundle b = new Bundle(); b.putBoolean(AGAIN, true); show(b, SHOW_WITH_ASSIST | SHOW_WITH_SCREENSHOT); }
    void call(String name, JSONArray a, Core.Reply re) {
        if (locked) { re.fail("휴대폰이 잠겨 있습니다."); return; }
        Catch was = got; boolean stood = name.equals("focused");
        screen(name.equals("look") || got != null && got.age() > 60000, stood, c -> {
            if (c == null) { re.fail("화면을 받지 못했습니다."); return; }
            Catch use = c != was && c.empty() && was != null && !was.empty() && was.age() < 60000 ? was : c; // 새로 받지 못했으면 부르셨을 때의 화면으로
            if (!stood) use.used = true;
            core.pool.execute(() -> { try { re.ok(switch (name) { case "look" -> use.look(); case "see" -> use.see(core.eyes()); case "picture" -> use.picture(core.eyes()); case "photo" -> use.photo(a.optBoolean(0)); case "focused" -> use.focused(core.eyes()); default -> throw new Exception("없는 기능"); }); } catch (Exception e) { re.fail(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()); } });
        });
    }

    /** 닫기, 뒤로, 홈, 화면 잠금. 받은 화면을 지우고, 듣던 것과 읽던 것을 멈춘다. 맡기신 일은 계속한다 */
    @Override public void onHide() {
        super.onHide(); if (core.peek != this) return;
        core.peek = null; locked = false; core.main.removeCallbacks(draw); core.main.removeCallbacks(opened); give(null); if (panel != null) panel.hide(); got = null; held = null;
        if (!core.visible && !leaving) core.js("window.__malloAway&&window.__malloAway()"); leaving = false; core.buttons();
    }
    @Override public void onDestroy() { if (core.peek == this) onHide(); super.onDestroy(); }
}
