package app.mallo;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** 두뇌(core/ 의 자바스크립트)가 도는 곳과 기기 기능을 잇는 다리. */
final class Core {
    interface Reply { void ok(Object v); void fail(String why); }

    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/app/index.html";

    final Context app;
    final Handler main = new Handler(Looper.getMainLooper());
    final ExecutorService pool = Executors.newCachedThreadPool();
    private final ExecutorService phonePool = Executors.newSingleThreadExecutor();
    private final MutableContextWrapper wrap;
    private final WebView brain;
    private final Voice voice;
    private final Ears ears;
    private final Web web;
    private final Door door;
    private final Eyes eyes;
    private final Secrets secrets;
    final Outside outside;
    final Direct direct;
    final Reader reader;
    private boolean over; // 다른 앱 위에서 부르셨으면, 끝난 뒤에도 그 앱에 그대로 둔다
    private final SharedPreferences store;
    private final Map<Integer, Runnable> asked = new HashMap<>();
    private int askNo = 100;
    private Activity activity;
    private FrameLayout root;
    boolean visible, ready;
    volatile Peek peek; // 측면 버튼으로 불려 다른 앱 위에 떠 있는 창. 떠 있을 때만 있다
    private boolean listenWhenReady; private String alarmWhenReady, runWhenReady;
    private boolean arriving; private JSONObject sharedWhenReady; private Reply readyWait;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    Core(Context c) {
        app = c;
        store = c.getSharedPreferences("mallo", Context.MODE_PRIVATE);
        secrets = new Secrets(c);
        voice = new Voice(this);
        ears = new Ears(this);
        door = new Door(this);
        eyes = new Eyes(this);
        outside = new Outside(this);
        direct = new Direct(this);
        reader = new Reader(this);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        wrap = new MutableContextWrapper(c);
        // 다른 앱이 앞에 있어도 두뇌의 시계가 느려지지 않게 늘 보이는 것으로 알린다
        brain = new WebView(wrap) { @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(View.VISIBLE); } };
        brain.setBackgroundColor(0xff0e1120);
        WebSettings s = brain.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100); // 글자 크기는 앱의 설정에서 바꾼다
        brain.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return asset(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOME.equals(r.getUrl().toString()); }
        });
        brain.addJavascriptInterface(new Object() {
            @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
            @JavascriptInterface public float fontScale() { return app.getResources().getConfiguration().fontScale; }
            @JavascriptInterface public boolean mic() { return has(Manifest.permission.RECORD_AUDIO); }
            @JavascriptInterface public boolean reader() { return reader.on(); }
            @JavascriptInterface public boolean full() { return BuildConfig.FULL; }
            @JavascriptInterface public boolean up() { return peek != null; }
            @JavascriptInterface public void call(int id, String name, String args) { main.post(() -> run(id, name, args)); }
        }, "MalloAndroid");
        web = new Web(this);
        brain.loadUrl(HOME);
    }

    /** 앱 안의 파일만 내준다. 그 밖의 주소는 모두 막는다. */
    private WebResourceResponse asset(Uri u) {
        String p = u.getPath() == null ? "" : u.getPath();
        if (HOST.equals(u.getHost()) && p.startsWith("/app/") && !p.contains("..")) {
            try {
                InputStream in = app.getAssets().open(p.substring(1));
                String t = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : "application/octet-stream";
                return new WebResourceResponse(t, "utf-8", in);
            } catch (Exception e) { /* 아래에서 없음으로 답한다 */ }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    // ── 화면 붙이고 떼기 ──
    void attach(Activity a, FrameLayout r) {
        activity = a; root = r; wrap.setBaseContext(a);
        take(web.view()); take(brain);
        r.addView(web.frame(a), new FrameLayout.LayoutParams(-1, -1));
        r.addView(brain, new FrameLayout.LayoutParams(-1, -1));
        web.apply();
    }
    void detach(Activity a) {
        if (activity != a) return;
        root.removeAllViews(); take(web.view()); wrap.setBaseContext(app); web.useContext(app); activity = null; root = null; visible = false; faced = 0;
    }
    static void take(View v) { if (v.getParent() instanceof ViewGroup) ((ViewGroup) v.getParent()).removeView(v); }
    Eyes eyes() { return eyes; }
    Activity activity() { return activity; }
    View brainView() { return brain; }

    void js(String code) { main.post(() -> brain.evaluateJavascript(code, null)); }
    /** 알림을 누르셨다. 두뇌가 읽거나 일을 시작한다 */
    void alarm(String o) { if (ready) js("window.mallo.alarm(" + o + ")"); else alarmWhenReady = o; }
    /** 공유하신 사진을 받고 있다. 두뇌가 막 켜졌으면 다 받을 때까지 인사를 미룬다 */
    void arriving() { arriving = true; if (ready) js("window.mallo.platform.signal('heard')"); }
    void shared(JSONObject o) { main.post(() -> {
        arriving = false; JSONObject x = new JSONObject(); try { x.put("shared", o); } catch (org.json.JSONException e) { return; }
        if (readyWait != null) { readyWait.ok(x); readyWait = null; } else if (ready) js("window.mallo.arrive(" + x + ")"); else sharedWhenReady = x;
    }); }
    void listenNow() { over = !visible; if (ready) js("window.mallo.listen()"); else listenWhenReady = true; }
    /** 두뇌가 켜지면 하게 한다 */
    void tell(String code) { if (ready) js(code); else runWhenReady = code; }
    /** 이어폰 버튼이나 떠 있는 판의 말하기. 듣는 중에 또 누르면 듣기를 끝낸다 */
    void press() { if (peek != null && peek.locked) { peek.still(); return; } if (ready) { if (!visible && !panelUp()) over = true; js("window.mallo.press()"); } else listenNow(); }
    void front(boolean on) {
        visible = on;
        due = on; if (on) { over = false; Notice.clear(this); Hands.panelHide(); reader.check(); outside.back(); }
        buttons();
    }
    private boolean due; private long faced; // 말로 창이 앞에 선 때. 0이면 다른 창(잠금 화면, 알림창, 권한을 묻는 창)이 앞에 있다
    /** 못 들으신 답으로 톡백을 옮기는 일은 말로 창이 정말 앞에 섰을 때 한다. 잠금 화면이 걷히기 전에 옮기면 톡백은 잠금 화면의 시계에 남는다 */
    void faced(boolean on) { faced = on ? android.os.SystemClock.uptimeMillis() : 0; if (on && due) { due = false; js("window.__malloFront&&window.__malloFront()"); } }
    /** 앞에 선 지 반 초는 지나야 톡백이 이 창을 안다. 화면을 나누어 쓰실 때는 앞에 서지 않아도 보인다 */
    private void hold(long until, Reply re) {
        if (!visible) { re.ok(false); return; }
        long now = android.os.SystemClock.uptimeMillis(); boolean here = faced > 0 && now - faced > 500 || activity != null && activity.isInMultiWindowMode();
        if (!here && now < until) { main.postDelayed(() -> hold(until, re), 60); return; }
        if (!here) due = true; else if (!brain.hasFocus()) brain.requestFocus();
        re.ok(here);
    }
    private boolean working;
    void buttons() { main.post(() -> { if (visible && peek != null) peek.hide(); reader.button(visible || working || panelUp()); }); } // 그 밖에는 음악 앱의 것이다
    /** 다른 앱 위의 판이 떠 있는지. 접근성이 켜져 있으면 덧창에, 아니면 측면 버튼으로 불린 창에 그린다 */
    boolean panelUp() { return Hands.panelUp() || peek != null; }
    private int node; // 마지막으로 초점을 준 글의 번호. 새 글의 번호는 늘 더 크다
    /**
     * 톡백 초점을 말로 화면 속의 글로 옮긴다. 웹 화면은 톡백이 그 안에 있을 때만 스스로 초점을 옮겨 주어서,
     * 톡백이 화면 바깥이나 화면 전체에 머물러 있으면 우리가 그 글을 찾아 직접 옮겨야 한다.
     */
    private void land(String id, long until, Reply re) {
        if (!visible || !reader.on()) { re.ok(false); return; }
        if (!brain.hasFocus()) brain.requestFocus();
        android.view.accessibility.AccessibilityNodeProvider p = brain.getAccessibilityNodeProvider();
        if (p != null) { p.createAccessibilityNodeInfo(View.NO_ID); int n = find(p, id, node, node + 4000); if (n < 0 && android.os.SystemClock.uptimeMillis() > until - 700) n = find(p, id, 0, 60000);
            if (n >= 0) { node = n; boolean ok = p.performAction(n, android.view.accessibility.AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null); log("land " + n + " " + ok); re.ok(true); return; } }
        if (android.os.SystemClock.uptimeMillis() > until) { log("land none"); re.ok(false); return; }
        main.postDelayed(() -> land(id, until, re), 70);
    }
    private static int find(android.view.accessibility.AccessibilityNodeProvider p, String id, int from, int to) {
        for (int i = Math.max(1, from); i < to; i++) { android.view.accessibility.AccessibilityNodeInfo n = p.createAccessibilityNodeInfo(i); if (n != null && id.equals(n.getViewIdResourceName())) return i; }
        return -1;
    }
    boolean talking() { return voice.busy(); }
    void stopAll() { js("window.mallo&&window.mallo.stop()"); }
    void route(JSONObject r) { js("window.__malloRoute&&window.__malloRoute(" + JSONObject.quote(r.toString()) + ")"); }
    /** 뒤로: 웹 창, 말로 안의 다른 화면, 그다음에 물러나기 */
    void back(Runnable leave) { if (web.backIfShown()) return; brain.evaluateJavascript("!!(window.__malloBack&&window.__malloBack())", v -> { if (!"true".equals(v)) leave.run(); }); }
    void bringFront() {
        try { app.startActivity(new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)); }
        catch (Exception e) { log(e.getClass().getSimpleName()); }
        Peek p = peek; if (p != null) main.postDelayed(() -> { if (!visible && peek == p) try { p.panel(new JSONObject().put("text", "말로 화면이 열리지 않았어요. 홈 화면에서 말로를 열어 주세요.").put("state", "idle").put("focus", true)); } catch (Exception e) { /* 판이 닫혔다 */ } }, 1500);
    }
    /** 말로 화면이 앞에 나오면. 끝내 안 나와도 부른 쪽이 멈춰 있지 않게 한다 */
    void whenFront(Runnable then) { whenFront(then, android.os.SystemClock.uptimeMillis() + 2500); }
    private void whenFront(Runnable then, long until) { if (visible || android.os.SystemClock.uptimeMillis() > until) main.postDelayed(then, visible ? 300 : 0); else main.postDelayed(() -> whenFront(then, until), 100); }
    /** 화면을 벗어나면 카메라도 끈다 */
    void shut() { eyes.close(); }
    static void log(String s) { if (BuildConfig.DEBUG) Log.d("mallo", s); }

    // ── 허락 ──
    boolean has(String p) { return app.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    void ask(Runnable then, String... perms) { ask(peek != null && !visible, then, perms); }
    private void ask(boolean bring, Runnable then, String... perms) {
        boolean all = true; for (String p : perms) all &= has(p);
        if (!all && bring) { bringFront(); whenFront(() -> ask(false, then, perms)); return; } // 다른 앱 위에 뜬 창에서는 허용을 물을 수 없다. 말로 화면을 열고 그 자리에서 묻는다
        if (all || activity == null || !visible) { then.run(); return; }
        int n = askNo++; asked.put(n, then); activity.requestPermissions(perms, n);
    }
    /** 휴대폰이 묻는 창을 말로 화면 위에 열고, 닫히면 이어서 한다. 무엇을 고르셨는지는 부른 쪽이 스스로 다시 본다 */
    void popup(Intent i, Runnable then) { if (activity == null || i == null) { then.run(); return; } activity.startActivityForResult(i, 0x3a11); long now = android.os.SystemClock.uptimeMillis(); closed(then, false, now + 2500, now + 180000); }
    private void closed(Runnable then, boolean open, long soon, long until) {
        long now = android.os.SystemClock.uptimeMillis(); boolean here = activity != null && activity.hasWindowFocus(); open |= !here;
        if (now > until || here && (open || now > soon)) then.run(); else { boolean o = open; main.postDelayed(() -> closed(then, o, soon, until), 250); }
    }
    void permissionResult(int code) { Runnable r = asked.remove(code); if (r != null) r.run(); }

    // ── 부르기 ──
    private void run(int id, String name, String argText) {
        Reply re = new Reply() {
            private boolean used;
            private synchronized boolean first() { boolean f = !used; used = true; return f; }
            @Override public void ok(Object v) { if (first()) send(id, true, v); }
            @Override public void fail(String why) { if (first()) send(id, false, why == null ? "문제" : why); }
        };
        try { route(name, new JSONArray(argText), re); } catch (Exception e) { re.fail(String.valueOf(e.getMessage())); }
    }
    private void send(int id, boolean ok, Object v) {
        String json = v == null || v == JSONObject.NULL ? "null" : v instanceof String ? JSONObject.quote((String) v) : v.toString();
        js("window.__malloReply(" + id + "," + ok + "," + JSONObject.quote(json) + ")");
    }
    private interface Job { Object run() throws Exception; }
    private void bg(ExecutorService p, Reply re, Job j) { p.execute(() -> { try { re.ok(j.run()); } catch (Exception e) { re.fail(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()); } }); }
    private static String str(JSONArray a, int i) { return a.isNull(i) ? null : a.optString(i); }

    private void route(String name, JSONArray a, Reply re) throws Exception {
        if (name.startsWith("phone.")) { phone(name.substring(6), a, re); return; }
        if (name.startsWith("peek.")) { peek(name.substring(5), a, re); return; }
        if (name.startsWith("web.")) { web.call(name.substring(4), a, re); return; }
        if (name.startsWith("out.")) { outside.call(name.substring(4), a, re); return; }
        if (name.startsWith("do.")) { direct.call(name.substring(3), a, re); return; }
        if (name.equals("see.open")) { ask(() -> { if (!has(Manifest.permission.CAMERA)) re.fail("카메라를 쓸 수 있는 권한이 없습니다."); else try { eyes.call("open", a, re); } catch (Exception e) { re.fail("카메라를 켜지 못했습니다."); } }, Manifest.permission.CAMERA); return; }
        if (name.startsWith("see.")) { eyes.call(name.substring(4), a, re); return; }
        switch (name) {
            case "ready": ready = true; if (listenWhenReady) { listenWhenReady = false; main.postDelayed(this::listenNow, 600); } if (runWhenReady != null) { String s = runWhenReady; runWhenReady = null; main.postDelayed(() -> js(s), 600); } if (arriving) { readyWait = re; break; } if (sharedWhenReady != null) { re.ok(sharedWhenReady); sharedWhenReady = null; break; } re.ok(alarmWhenReady == null ? null : new JSONObject(alarmWhenReady)); alarmWhenReady = null; break;
            case "alarm.list": Alarm.sync(app, false); re.ok(new JSONObject().put("list", Alarm.list(app)).put("exact", Alarm.exact(app)).put("allowed", app.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled())); break;
            case "alarm.add": { JSONObject o = a.getJSONObject(0); Runnable go = () -> { try { Alarm.add(app, o); re.ok(new JSONObject().put("exact", Alarm.exact(app)).put("allowed", app.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled()).put("ringer", Alarm.ringer(app))); } catch (Exception e) { re.fail(String.valueOf(e.getMessage())); } }; if (Build.VERSION.SDK_INT >= 33) ask(go, Manifest.permission.POST_NOTIFICATIONS); else go.run(); break; }
            case "notice.allowed": re.ok(Notice.allowed(this)); break;
            case "notice.allow": { Runnable go = () -> re.ok(Notice.allowed(this)); if (Build.VERSION.SDK_INT >= 33) ask(go, Manifest.permission.POST_NOTIFICATIONS); else go.run(); break; }
            case "notice": { boolean q = a.getString(0).equals("ask"); main.postDelayed(() -> re.ok(Notice.show(this, q)), 1500); break; } // 일을 마치고 말로가 앞으로 나오는 틈을 기다린다
            case "alarm.rang": re.ok(Alarm.rung(app)); break;
            case "alarm.loud": Alarm.loud(app, a.getBoolean(0)); re.ok(null); break;
            case "alarm.drop": Alarm.drop(app, a.getJSONArray(0)); re.ok(null); break;
            case "alarm.grant": if (Build.VERSION.SDK_INT >= 31) start(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + app.getPackageName()))); re.ok(null); break;
            case "state": { String s = a.getString(0); working = !s.equals("idle"); buttons(); WorkService.state(this, s); re.ok(null); break; }
            case "reader.hush": reader.hush(); re.ok(null); break;
            case "reader.quiet": reader.quiet(a.optLong(0), re); break;
            case "reader.hold": hold(android.os.SystemClock.uptimeMillis() + 2000, re); break;
            case "reader.land": land(a.getString(0), android.os.SystemClock.uptimeMillis() + 1600, re); break;
            case "panel": if (!visible) { if (peek != null) peek.panel(a.getJSONObject(0)); else Hands.panel(this, a.getJSONObject(0)); buttons(); } re.ok(!visible); break;
            case "tts.speak": voice.speak(a.getString(0), (float) a.optDouble(1, 1), (float) a.optDouble(2, 1), a.optString(3, ""), re); break;
            case "tts.voices": voice.voices(re); break;
            case "tts.stop": voice.stop(); re.ok(null); break;
            case "stt.listen": direct.listening(a.optBoolean(0)); voice.stop(); ears.listen(re); break;
            case "stt.stop": ears.stop(); re.ok(null); break;
            case "vibrate": vibrate(a.getJSONArray(0)); re.ok(null); break;
            case "store.get": re.ok(store.getString(a.getString(0), null)); break;
            case "store.set": { SharedPreferences.Editor e = store.edit(); if (a.isNull(1)) e.remove(a.getString(0)); else e.putString(a.getString(0), a.getString(1)); e.commit(); re.ok(null); break; }
            case "secret.get": bg(pool, re, () -> secrets.get(a.getString(0))); break;
            case "secret.set": bg(pool, re, () -> { secrets.set(a.getString(0), str(a, 1)); return null; }); break;
            case "http": bg(pool, re, () -> Http.send(a.getJSONObject(0))); break;
            case "audioRoute": re.ok(voice.route()); break;
            case "clip.read": re.ok(clipRead()); break;
            case "clip.clear": { ClipboardManager c = app.getSystemService(ClipboardManager.class); if (Build.VERSION.SDK_INT >= 28) c.clearPrimaryClip(); else c.setPrimaryClip(ClipData.newPlainText("", "")); re.ok(null); break; }
            case "oauth.prepare": bg(pool, re, door::open); break;
            case "oauth.wait": door.await(re); openOutside(a.getString(0)); break;
            case "oauth.cancel": door.cancel(); re.ok(null); break;
            case "battery": { BatteryManager b = app.getSystemService(BatteryManager.class); re.ok(new JSONObject().put("percent", b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)).put("charging", b.isCharging())); break; }
            case "volume": { AudioManager m = app.getSystemService(AudioManager.class); int d = a.getInt(0) > 0 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER; for (int i = 0; i < 2; i++) for (int s : new int[]{AudioManager.STREAM_MUSIC, AudioManager.STREAM_ACCESSIBILITY}) try { m.adjustStreamVolume(s, d, 0); } catch (Exception e) { /* 바꿀 수 없는 소리는 둔다 */ } re.ok(null); break; }
            case "calendar.list": calendar(re, () -> Dates.list(app, a.getString(0), a.getString(1))); break;
            case "calendar.add": calendar(re, () -> Dates.add(app, a.getJSONObject(0))); break;
            case "share": re.ok(Apps.share(this, a.getString(0), a.getString(1))); break;
            case "msg.ready": re.ok(Letters.self != null); break;
            case "msg.openSettings": Letters.openSettings(this); re.ok(null); break;
            case "msg.list": re.ok(Letters.list()); break;
            case "msg.open": Letters.open(this, a.getString(0), re); break;
            case "msg.reply": Letters.reply(app, a.getString(0), a.getString(1), re); break;
            case "openUrl": openOutside(a.getString(0)); re.ok(null); break;
            case "log": log(a.optString(0)); re.ok(null); break;
            default: re.fail("없는 기능: " + name);
        }
    }
    private void calendar(Reply re, Job j) {
        ask(() -> { if (has(Manifest.permission.READ_CALENDAR) && has(Manifest.permission.WRITE_CALENDAR)) bg(pool, re, j); else re.fail("달력을 볼 수 있는 권한이 없습니다."); }, Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR);
    }

    private void peek(String name, JSONArray a, Reply re) throws Exception {
        switch (name) {
            case "ready": re.ok(Asst.ready(this)); return;
            case "openSettings": re.ok(Asst.settings(this)); return;
            case "allow": Asst.allow(this, re); return;
            case "front": listenWhenReady = false; bringFront(); re.ok(null); return;
            case "hide": if (peek != null) peek.hide(); re.ok(null); return;
        }
        if (peek == null) re.fail("말로가 다른 앱 위에 떠 있지 않습니다."); else peek.call(name, a, re);
    }

    private void phone(String name, JSONArray a, Reply re) throws Exception {
        if (name.equals("ready")) { re.ok(Hands.self != null); return; }
        if (name.equals("openSettings")) { start(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)); re.ok(null); return; }
        if (name.equals("finish")) { boolean go = !visible && !over; if (go) bringFront(); re.ok(go); return; }
        if (name.equals("apps")) { bg(pool, re, () -> Apps.list(app)); return; }
        if (name.equals("open")) { re.ok(Apps.open(this, a.getString(0))); return; }
        if (name.equals("share")) { re.ok(Apps.share(this, a.getString(0), a.getString(1))); return; }
        Hands h = Hands.self;
        if (h == null) { re.fail("접근성에서 말로가 꺼져 있습니다."); return; }
        bg(phonePool, re, () -> switch (name) {
            case "look" -> h.look();
            case "photo" -> h.photo(a.optBoolean(0));
            case "see" -> h.see(eyes);
            case "picture" -> h.picture();
            case "point" -> h.point(a.getDouble(0), a.getDouble(1), eyes);
            case "tap" -> h.tap(a.getInt(0));
            case "type" -> h.type(a.getInt(0), a.getString(1), a.optBoolean(2));
            case "scroll" -> h.scroll(a.getString(0), a.isNull(1) ? -1 : a.getInt(1));
            case "back" -> h.back();
            case "leave" -> { over = true; Object r = h.leave(); if (r == Boolean.FALSE) over = false; yield r; } // 말로를 열고 다른 앱의 버튼을 물으셨으면 그 앱으로 돌아가고, 찾은 뒤에도 거기에 그대로 둔다
            case "aim" -> h.aim(a.getInt(0), a.optString(1), a.optBoolean(2));
            case "mark" -> h.mark(a.getInt(0));
            case "focused" -> h.focused(eyes);
            default -> throw new Exception("없는 기능");
        });
    }

    /** 측면 버튼으로 불린 창에서 다른 화면을 열었으면, 그 화면을 바로 쓰시게 창은 닫는다 */
    void start(Intent i) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); Peek p = peek; (p != null ? app : activity != null ? activity : Hands.self != null ? Hands.self : app).startActivity(i); if (p != null) { p.leaving = true; p.hide(); } }
    private void openOutside(String url) {
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme()) && !"localhost".equals(u.getHost())) throw new IllegalArgumentException("안전하지 않은 주소");
        start(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
    }
    private String clipRead() {
        ClipData d = app.getSystemService(ClipboardManager.class).getPrimaryClip();
        if (d == null || d.getItemCount() == 0) return "";
        String s = String.valueOf(d.getItemAt(0).coerceToText(app));
        return s.length() > 500 ? s.substring(0, 500) : s;
    }
    private void vibrate(JSONArray p) throws Exception {
        long[] t = new long[p.length()]; for (int i = 0; i < t.length; i++) t[i] = p.getLong(i);
        Vibrator v = app.getSystemService(Vibrator.class);
        if (v == null || !v.hasVibrator()) return;
        VibrationEffect e = VibrationEffect.createWaveform(t, -1);
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ACCESSIBILITY));
        else v.vibrate(e, new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY).build());
    }
}
