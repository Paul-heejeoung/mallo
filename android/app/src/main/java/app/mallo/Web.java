package app.mallo;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.MutableContextWrapper;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.util.ArrayList;
import java.util.List;

/** 말로 전용 인터넷 창. 두뇌의 다리는 여기에 절대 붙이지 않는다. */
final class Web {
    private final Core core;
    private final MutableContextWrapper wrap;
    private WebView w;
    private LinearLayout frame;
    private boolean loading, shown;
    private final List<JSONObject> said = new ArrayList<>(); // 홈페이지가 띄운 창의 글
    private final List<String> yes = new ArrayList<>(); // 여쭌 뒤 확인으로 답해도 된다고 하신 글
    private final Runnable shut = () -> { if (w != null) w.getSettings().setJavaScriptCanOpenWindowsAutomatically(false); };

    Web(Core c) { core = c; wrap = new MutableContextWrapper(c.app); }

    @SuppressLint("SetJavaScriptEnabled")
    WebView view() {
        if (w != null) return w;
        w = new WebView(wrap) { @Override protected void onWindowVisibilityChanged(int v) { super.onWindowVisibilityChanged(View.VISIBLE); } };
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(false); s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !ok(r.getUrl()); } // 다른 앱을 여는 주소는 막는다
            @Override public void onPageStarted(WebView v, String u, Bitmap b) { loading = true; if (!"about:blank".equals(u)) shut.run(); } // 새 쪽이 저절로 띄우는 창은 보던 쪽을 덮으므로 막는다
            @Override public void onPageFinished(WebView v, String u) { loading = false; }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) { c.invoke(o, false, false); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) { c.onReceiveValue(null); return true; }
            @Override public boolean onJsAlert(WebView v, String u, String m, JsResult r) { return told(v, "alert", u, m, r); }
            @Override public boolean onJsConfirm(WebView v, String u, String m, JsResult r) { return told(v, "confirm", u, m, r); }
            @Override public boolean onJsPrompt(WebView v, String u, String m, String d, JsPromptResult r) { return told(v, "prompt", u, m, r); }
            @Override public boolean onJsBeforeUnload(WebView v, String u, String m, JsResult r) { r.confirm(); return true; }
        });
        size();
        return w;
    }
    /** 홈페이지의 알림창과 확인창. 숨어 있을 때는 글을 적어 두고 취소로 답한다. 여쭌 뒤 네라고 하신 바로 그 글에만 한 번 확인으로 답한다. 직접 하시는 중이면 휴대폰의 창이 떠서 직접 답하신다 */
    private boolean told(WebView v, String type, String u, String m, JsResult r) {
        boolean alert = "alert".equals(type); if (!shown && !ours(v.getUrl(), u)) { r.cancel(); return true; } // 다른 회사의 화면(광고)이 띄우는 창
        String t = m == null ? "" : m.length() > 500 ? m.substring(0, 500) : m; boolean ok = alert || !shown && "confirm".equals(type) && yes.remove(t);
        if ((alert || !shown) && said.size() < 20) try { said.add(new JSONObject().put("type", type).put("text", t).put("ok", ok)); } catch (JSONException e) { /* 글과 참거짓뿐이라 나지 않는다 */ }
        if (shown) return false; if (ok) r.confirm(); else r.cancel(); return true;
    }
    private static boolean ours(String top, String u) { String a = top == null ? null : Uri.parse(top).getHost(), b = u == null ? null : Uri.parse(u).getHost(); return a == null || b == null || a.equals(b); }
    /** 말로가 눌러서 여는 새 창(본인 인증, 신청서)은 이 창에서 이어 연다. 누른 뒤 15초 동안만이다 */
    private void press(WebView v) { v.getSettings().setJavaScriptCanOpenWindowsAutomatically(true); core.main.removeCallbacks(shut); core.main.postDelayed(shut, 15000); }
    private static boolean ok(Uri u) { return "https".equals(u.getScheme()) || "http".equals(u.getScheme()); }
    /** 화면에 붙어 있지 않아도 페이지가 제 크기로 펼쳐지게 한다 */
    private void size() {
        float d = core.app.getResources().getDisplayMetrics().density; int x = Math.round(400 * d), y = Math.round(860 * d);
        w.measure(View.MeasureSpec.makeMeasureSpec(x, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(y, View.MeasureSpec.EXACTLY)); w.layout(0, 0, x, y);
    }
    void useContext(Context c) { wrap.setBaseContext(c); size(); }

    View frame(Activity a) {
        wrap.setBaseContext(a);
        frame = new LinearLayout(a); frame.setOrientation(LinearLayout.VERTICAL); frame.setBackgroundColor(Color.BLACK);
        Button b = new Button(a); b.setText(R.string.web_back); b.setTextSize(20); b.setAllCaps(false); b.setTextColor(0xff171a2c); b.setBackgroundColor(0xffffc92e); b.setMinHeight(Math.round(64 * a.getResources().getDisplayMetrics().density));
        b.setOnClickListener(v -> core.js("window.mallo.hear('다 했어요')"));
        frame.addView(b, new LinearLayout.LayoutParams(-1, -2)); frame.addView(w, new LinearLayout.LayoutParams(-1, 0, 1));
        return frame;
    }
    /** 숨어 있을 때는 두뇌 화면 뒤에 깔리고, 톡백에도 보이지 않는다 */
    void apply() {
        if (frame == null) return;
        frame.setTranslationX(shown ? 0 : 100000); // 페이지는 계속 펼쳐져 있어야 하므로 감추지 않고 화면 밖에 둔다
        MainActivity.makeUnfocusable(frame, !shown); w.setFocusable(shown);
        frame.setDescendantFocusability(shown ? LinearLayout.FOCUS_AFTER_DESCENDANTS : LinearLayout.FOCUS_BLOCK_DESCENDANTS);
        View brain = core.brainView();
        MainActivity.makeUnfocusable(brain, shown);
        brain.setVisibility(shown ? View.INVISIBLE : View.VISIBLE);
        if (shown) w.requestFocus(); else brain.requestFocus();
    }
    boolean backIfShown() { if (!shown) return false; if (w.canGoBack()) w.goBack(); return true; }

    void call(String name, JSONArray a, Core.Reply re) throws Exception {
        WebView v = view();
        switch (name) {
            case "load": { Uri u = Uri.parse(a.getString(0)); if (!ok(u)) { re.fail("주소가 아닙니다"); return; } loading = true; v.loadUrl(u.toString()); re.ok(null); break; }
            case "run": if (a.optBoolean(1)) press(v); v.evaluateJavascript(a.getString(0), r -> { try { Object o = new JSONTokener(r).nextValue(); re.ok(o instanceof String ? o : null); } catch (Exception e) { re.ok(null); } }); break;
            case "said": { JSONArray l = new JSONArray(said); said.clear(); re.ok(l); break; }
            case "answer": { yes.clear(); JSONArray l = a.optJSONArray(0); for (int i = 0; l != null && i < Math.min(5, l.length()); i++) yes.add(l.getString(i)); re.ok(null); break; }
            case "loading": re.ok(loading); break;
            case "back": if (v.canGoBack()) { loading = true; v.goBack(); } re.ok(null); break;
            case "show": shown = true; apply(); if (!core.visible) core.bringFront(); re.ok(null); break;
            case "hide": if (shown) { shown = false; apply(); } re.ok(null); break;
            default: re.fail("없는 기능");
        }
    }
}
