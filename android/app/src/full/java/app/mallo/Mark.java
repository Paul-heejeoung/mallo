package app.mallo;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * 찾은 버튼의 표시. 톡백 없이 보시는 분께는 버튼에 굵은 테두리를 두르고,
 * 톡백을 쓰시는데 앱이 이름표를 달아 두지 않은 자리에는 이름을 읽어 주는 버튼을 하나 얹는다. 누르는 것은 늘 사람이 한다.
 */
final class Mark {
    private static final long STAY = 15000;
    private final Hands h;
    private final WindowManager wm;
    private View v;
    private long at;
    /** 톡백이 머물러 있는 동안에는 치우지 않는다. 치우면 초점이 다른 버튼으로 튀어, 두 번 탭이 엉뚱한 것을 누른다. 그래도 2분을 넘기지는 않는다 */
    private final Runnable end = this::over;
    private void over() { if (held() && SystemClock.uptimeMillis() - at < 120000) App.core().main.postDelayed(end, 3000); else hide(); }

    Mark(Hands h) { this.h = h; wm = h.getSystemService(WindowManager.class); }
    private int dp(float n) { return Math.round(n * h.getResources().getDisplayMetrics().density); }
    boolean up() { return v != null; }
    /** 띄우자마자 오는 화면 바뀜 알림에는 치우지 않는다 */
    boolean old() { return v != null && SystemClock.uptimeMillis() - at > 1200; }
    boolean held() { View x = v; return x != null && x.isAccessibilityFocused(); }

    /** 보시는 분께: 만져지지 않는 테두리. 뒤의 버튼은 그대로 눌린다 */
    void frame(Rect r) {
        hide(); int m = dp(7); Paint dark = line(dp(9), 0xff10131f), light = line(dp(5), 0xffffc92e);
        View x = new View(h) { @Override protected void onDraw(Canvas c) { float p = dp(5); for (Paint q : new Paint[]{dark, light}) c.drawRoundRect(p, p, getWidth() - p, getHeight() - p, dp(12), dp(12), q); } };
        x.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        // 다른 앱의 화면을 만지시면(어디인지는 알 수 없고, 말로의 판이면 자리가 함께 온다) 그 버튼을 누르셨을 수 있으니 곧 치운다. 빗맞으셨을 수도 있어 4초는 둔다
        x.setOnTouchListener((w, e) -> { if (e.getActionMasked() == android.view.MotionEvent.ACTION_OUTSIDE && e.getRawX() == 0 && e.getRawY() == 0) { App.core().main.removeCallbacks(end); App.core().main.postDelayed(end, 4000); } return false; });
        add(x, new Rect(r.left - m, r.top - m, r.right + m, r.bottom + m), WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH);
    }
    /** 톡백을 쓰시는 분께: 이름표 없는 자리 위에 얹는 버튼. 두 번 탭하시면 비켜서고 그 자리를 누른다 */
    void stand(Rect r, String label, Runnable press) {
        hide(); android.widget.Button b = new android.widget.Button(h); b.setContentDescription(label); b.setText(""); b.setPadding(0, 0, 0, 0); b.setMinWidth(0); b.setMinHeight(0); b.setMinimumWidth(0); b.setMinimumHeight(0); b.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable(); g.setColor(0); g.setCornerRadius(dp(12)); g.setStroke(dp(4), 0xffffc92e); b.setBackground(g);
        b.setOnClickListener(w -> { hide(); App.core().main.postDelayed(press, 500); }); // 두 번 탭한 뒤 0.3초 안에 오는 손길은 톡백이 탭이 이어진 것으로 여겨 앱에 닿지 않는다
        int w = Math.max(r.width(), dp(48)), t = Math.max(r.height(), dp(48)); add(b, new Rect(r.centerX() - w / 2, r.centerY() - t / 2, r.centerX() + w / 2, r.centerY() + t / 2), 0);
        b.postDelayed(() -> b.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, (Bundle) null), 350);
    }
    private static Paint line(int w, int color) { Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(w); p.setColor(color); return p; }
    private void add(View x, Rect r, int more) {
        WindowManager.LayoutParams l = new WindowManager.LayoutParams(r.width(), r.height(), WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | more, PixelFormat.TRANSLUCENT);
        l.gravity = Gravity.TOP | Gravity.LEFT; l.x = r.left; l.y = r.top; l.setTitle("말로 표시"); if (android.os.Build.VERSION.SDK_INT >= 28) l.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        try { wm.addView(x, l); v = x; at = SystemClock.uptimeMillis(); App.core().main.postDelayed(end, STAY); } catch (Exception e) { Core.log("mark " + e.getClass().getSimpleName()); }
    }
    void hide() { App.core().main.removeCallbacks(end); View x = v; v = null; if (x != null) try { wm.removeView(x); } catch (Exception e) { /* 이미 없음 */ } }
}
