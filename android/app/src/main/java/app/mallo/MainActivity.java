package app.mallo;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private FrameLayout root;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(0x10, 0x10, 0x10));
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        setContentView(root);
        App.core().attach(this, root);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        if (b == null) handle(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); handle(i); }

    private void handle(Intent i) {
        String a = i == null ? null : i.getAction();
        if (Alarm.OPEN.equals(a)) { org.json.JSONObject o = Alarm.shown(this, i.getIntExtra("n", -1)); i.setAction(Intent.ACTION_MAIN); if (o != null) App.core().alarm(o.toString()); return; }
        if (Intent.ACTION_SEND.equals(a)) { if (Shared.is(i)) Shared.take(App.core(), i); i.setAction(Intent.ACTION_MAIN); return; }
        if (Intent.ACTION_ASSIST.equals(a) || Intent.ACTION_VOICE_COMMAND.equals(a)) App.core().listenNow();
    }

    /** 뒤로 가기: 웹 창이 떠 있으면 웹에서 뒤로, 아니면 끄지 않고 뒤로 물러난다 */
    private void goBack() { App.core().back(() -> moveTaskToBack(true)); }

    @SuppressWarnings("deprecation") @Override public void onBackPressed() { goBack(); }

    @Override protected void onStart() { super.onStart(); App.core().front(true); }
    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); App.core().faced(on); }
    @Override protected void onStop() { App.core().front(false); App.core().shut(); super.onStop(); }
    @Override protected void onDestroy() { App.core().detach(this); super.onDestroy(); }

    @SuppressWarnings("deprecation") @Override protected void onActivityResult(int code, int result, Intent i) { super.onActivityResult(code, result, i); App.core().outside.result(code, result == RESULT_OK ? i : null); }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) { App.core().permissionResult(code); }

    static void makeUnfocusable(View v, boolean hide) {
        v.setImportantForAccessibility(hide ? View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS : View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        v.setFocusable(!hide);
    }
}
