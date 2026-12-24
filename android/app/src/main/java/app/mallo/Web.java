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
import org.json.JSONTokener;

/** 말로 전용 인터넷 창. 두뇌의 다리는 여기에 절대 붙이지 않는다. */
final class Web {
    private final Core core;
    private final MutableContextWrapper wrap;
    private WebView w;
    private LinearLayout frame;
    private boolean loading, shown;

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
            @Override public void onPageStarted(WebView v, String u, Bitmap b) { loading = true; }
            @Override public void onPageFinished(WebView v, String u) { loading = false; }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) { c.invoke(o, false, false); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) { c.onReceiveValue(null); return true; }
            @Override public boolean onJsAlert(WebView v, String u, String m, JsResult r) { if (shown) return false; r.confirm(); return true; }
            @Override public boolean onJsConfirm(WebView v, String u, String m, JsResult r) { if (shown) return false; r.cancel(); return true; }
            @Override public boolean onJsPrompt(WebView v, String u, String m, String d, JsPromptResult r) { if (shown) return false; r.cancel(); return true; }
            @Override public boolean onJsBeforeUnload(WebView v, String u, String m, JsResult r) { r.confirm(); return true; }
        });
        size();
        return w;
    }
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
            case "run": v.evaluateJavascript(a.getString(0), r -> { try { Object o = new JSONTokener(r).nextValue(); re.ok(o instanceof String ? o : null); } catch (Exception e) { re.ok(null); } }); break;
            case "loading": re.ok(loading); break;
            case "back": if (v.canGoBack()) { loading = true; v.goBack(); } re.ok(null); break;
            case "show": shown = true; apply(); if (!core.visible) core.bringFront(); re.ok(null); break;
            case "hide": if (shown) { shown = false; apply(); } re.ok(null); break;
            default: re.fail("없는 기능");
        }
    }
}
