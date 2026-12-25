package app.mallo;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/** 다른 앱을 쓰는 동안 위쪽에 떠서 말로의 말을 보여 주는 판. 톡백은 이 글로 와서 읽고, 옆으로 넘기면 대답 버튼이 나온다. */
final class Panel {
    final Context c; // 이 판을 띄운 접근성 서비스
    private final WindowManager wm;
    private final LinearLayout box;
    private final TextView msg;
    private final LinearLayout picks, tools, more;
    private final FrameLayout stage; // 측면 버튼으로 불린 창. 없으면 접근성 덧창으로 띄운다
    private final Runnable leave;
    private long since;
    private boolean up, away;
    private String shown = "";

    Panel(Context c) { this(c, null, null); }
    /** 창은 따로 있고 그 안에 판만 그린다. leave 는 그 창을 닫는 일 */
    Panel(Context c, FrameLayout stage, Runnable leave) {
        this.stage = stage; this.leave = leave; this.c = c; wm = c.getSystemService(WindowManager.class);
        box = new LinearLayout(c); box.setOrientation(LinearLayout.VERTICAL); int p = dp(14); box.setPadding(p, p, p, p);
        GradientDrawable g = new GradientDrawable(); g.setColor(0xff1d2140); g.setCornerRadius(dp(22)); g.setStroke(dp(2), 0xffffc92e); box.setBackground(g);
        if (Build.VERSION.SDK_INT >= 28) box.setAccessibilityPaneTitle(null);
        msg = new TextView(c); msg.setTextColor(Color.WHITE); msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19); msg.setMaxLines(6); msg.setEllipsize(TextUtils.TruncateAt.END); msg.setLineSpacing(0, 1.15f); msg.setPadding(dp(4), 0, dp(4), dp(8));
        msg.setFocusable(true); msg.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        if (Build.VERSION.SDK_INT >= 33) { msg.setTextLocale(java.util.Locale.KOREAN); msg.setLineBreakWordStyle(android.graphics.text.LineBreakConfig.LINE_BREAK_WORD_STYLE_PHRASE); } // 낱말 가운데에서 줄이 바뀌지 않게
        picks = new LinearLayout(c); picks.setOrientation(LinearLayout.VERTICAL);
        tools = new LinearLayout(c); tools.setOrientation(LinearLayout.HORIZONTAL);
        more = new LinearLayout(c); more.setOrientation(LinearLayout.HORIZONTAL);
        box.addView(msg, -1, -2); box.addView(picks, -1, -2); box.addView(tools, -1, -2); box.addView(more, -1, -2);
        if (BuildConfig.DEBUG && stage != null) msg.setAccessibilityDelegate(trace);
    }
    /** 시험판에서만: 화면 낭독기의 초점이 온 글을 적는다 */
    private final View.AccessibilityDelegate trace = new View.AccessibilityDelegate() {
        @Override public boolean performAccessibilityAction(View v, int a, Bundle b) { boolean ok = super.performAccessibilityAction(v, a, b); if (a == AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS) Core.log("focus peek | " + ((TextView) v).getText()); return ok; }
    };
    private int dp(float v) { return Math.round(v * c.getResources().getDisplayMetrics().density); }

    private Button button(String t, int back, int ink, Runnable r) {
        Button b = new Button(c); b.setText(t); b.setAllCaps(false); b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18); b.setTextColor(ink); b.setTypeface(null, android.graphics.Typeface.BOLD); b.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable(); g.setColor(back); g.setCornerRadius(dp(14)); if (back == 0xff1d2140) g.setStroke(dp(2), 0xffcdd0e4); b.setBackground(g); b.setMinHeight(dp(54)); b.setMinimumHeight(dp(54));
        b.setOnClickListener(v -> r.run()); if (BuildConfig.DEBUG && stage != null) b.setAccessibilityDelegate(trace); return b;
    }
    private void put(LinearLayout to, Button b, boolean row) {
        LinearLayout.LayoutParams l = row ? new LinearLayout.LayoutParams(0, -2, 1) : new LinearLayout.LayoutParams(-1, -2);
        l.setMargins(dp(3), dp(4), dp(3), dp(2)); to.addView(b, l);
    }

    /** {text, state, choices, focus} */
    void show(JSONObject o, Core core) {
        String text = o.optString("text"), state = o.optString("state"); JSONArray ch = o.optJSONArray("choices");
        boolean working = state.equals("working"), listening = state.equals("listening"), lock = state.equals("locked"); // 잠긴 휴대폰에서는 닫기만 둔다
        // 일하는 중에 바뀌는 글은 조용히 이어서 읽고, 대답과 질문은 초점을 옮겨 읽는다
        msg.setAccessibilityLiveRegion(working ? View.ACCESSIBILITY_LIVE_REGION_POLITE : View.ACCESSIBILITY_LIVE_REGION_NONE);
        if (!text.contentEquals(msg.getText())) msg.setText(text);
        String key = state + ch;
        if (!key.equals(shown)) {
            shown = key; picks.removeAllViews(); tools.removeAllViews(); more.removeAllViews();
            int n = ch == null ? 0 : ch.length(); boolean row = n > 0 && n <= 3; if (row) for (int i = 0; i < n; i++) row &= ch.optString(i).length() <= 6;
            picks.setOrientation(row ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
            for (int i = 0; i < n; i++) { String t = ch.optString(i); put(picks, button(t, 0xffffffff, 0xff171a2c, () -> core.js("window.mallo.hear(" + JSONObject.quote(t) + ")")), row); }
            if (!listening && !lock) put(tools, button("말하기", 0xffffc92e, 0xff171a2c, core::press), true);
            LinearLayout end = stage == null ? tools : more; // 이 창에는 화면 읽기가 하나 더 있어 두 줄로 나눈다
            if (stage != null && !lock && !working && !state.equals("waiting") && n == 0) put(tools, button("화면 읽기", listening ? 0xffffc92e : 0xffffffff, 0xff171a2c, () -> core.js("window.mallo.hear('화면 읽어 줘')")), true);
            if (!lock) put(end, button("글로 입력", 0xff1d2140, Color.WHITE, () -> { core.bringFront(); core.js("window.__malloWrite&&window.__malloWrite()"); }), true);
            boolean busy = working || listening || state.equals("waiting");
            put(end, button(busy ? "멈추기" : "닫기", 0xff1d2140, Color.WHITE, () -> { if (busy) core.stopAll(); if (leave != null) leave.run(); else hide(); core.buttons(); }), true);
        }
        if (!up && stage != null) { FrameLayout.LayoutParams l = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP); l.setMargins(dp(6), dp(6), dp(6), 0); stage.addView(box, l); up = true; since = SystemClock.uptimeMillis(); }
        if (!up) {
            WindowManager.LayoutParams l = new WindowManager.LayoutParams(-1, -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL, PixelFormat.TRANSLUCENT);
            l.gravity = Gravity.TOP; l.y = dp(6); l.horizontalMargin = 0; l.setTitle("말로");
            try { wm.addView(box, l); up = true; } catch (Exception e) { Core.log("panel " + e.getClass().getSimpleName()); return; }
        }
        box.setVisibility(away ? View.INVISIBLE : View.VISIBLE);
        if (o.optBoolean("focus")) focus();
    }
    private void focus() {
        // 새 창이 뜨면 화면 낭독기가 0.55초 뒤에 스스로 첫 초점을 놓는다. 그보다 먼저 옮기면 빼앗긴다
        long wait = stage == null ? 250 : Math.max(250, since + 700 - SystemClock.uptimeMillis());
        msg.postDelayed(() -> { if (!up) return; msg.performAccessibilityAction(AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS, (Bundle) null); msg.performAccessibilityAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, (Bundle) null); }, wait);
    }
    void hide() { if (!up) return; up = false; shown = ""; if (stage == null) try { wm.removeView(box); } catch (Exception e) { /* 이미 없음 */ } if (box.getParent() instanceof ViewGroup) ((ViewGroup) box.getParent()).removeView(box); }
    /** 화면을 찍거나 손가락으로 누르는 동안 비켜 준다 */
    void away(boolean a) { away = a; if (up) box.setVisibility(a ? View.INVISIBLE : View.VISIBLE); }
    boolean up() { return up; }
    /** 창 안에서 판이 차지한 자리. 그 밖은 아래 앱을 그대로 만질 수 있다 */
    boolean spot(android.graphics.Rect r) { if (!up || away || box.getWidth() == 0) return false; int[] at = new int[2]; box.getLocationInWindow(at); r.set(at[0], at[1], at[0] + box.getWidth(), at[1] + box.getHeight()); return true; }
    /** 이 자리를 가리고 있는지 */
    boolean covers(android.graphics.Rect r) { if (!up || away) return false; int[] at = new int[2]; box.getLocationOnScreen(at); return r.intersects(at[0], at[1], at[0] + box.getWidth(), at[1] + box.getHeight()); }
}
