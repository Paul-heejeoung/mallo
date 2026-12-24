package app.mallo.fakechat;

import android.content.Context;
import android.graphics.*;
import android.util.Log;
import android.view.*;

/** 이름표가 하나도 없는 화면의 흉내. 집 기기 앱(home)과 본인 인증 앱(pass)처럼, 모든 것을 그림으로만 그린다. */
class Drawn extends View {
    private final boolean pass; private boolean on; private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    Drawn(Context c, boolean pass) { super(c); this.pass = pass; setBackgroundColor(Color.WHITE); }
    private void text(Canvas g, String t, float x, float y, float s, int c) { p.setColor(c); p.setTextSize(s); p.setTypeface(Typeface.DEFAULT_BOLD); g.drawText(t, x, y, p); }
    @Override protected void onDraw(Canvas g) {
        float w = getWidth(), h = getHeight();
        if (pass) { text(g, "본인 인증 요청", 80, h * .2f, 70, Color.BLACK); text(g, "요청한 곳 행복은행", 80, h * .3f, 54, Color.DKGRAY); p.setColor(0xffd0142c); g.drawRect(80, h * .7f, w - 80, h * .78f, p); text(g, "인증하기", w / 2 - 110, h * .75f, 58, Color.WHITE); return; }
        text(g, "우리 집", 80, h * .15f, 72, Color.BLACK);
        p.setColor(on ? 0xffd6e8ff : 0xffeeeeee); g.drawRoundRect(60, h * .22f, w - 60, h * .38f, 40, 40, p);
        text(g, "거실 에어컨", 110, h * .28f, 60, Color.BLACK); text(g, on ? "켜짐 냉방 26도" : "꺼짐", 110, h * .34f, 52, Color.DKGRAY);
        p.setColor(on ? 0xff1a73e8 : 0xff999999); g.drawCircle(w - 170, h * .30f, 60, p); // 글자 없는 전원 단추
        text(g, "공기청정기", 110, h * .48f, 60, Color.BLACK); text(g, "꺼짐", 110, h * .54f, 52, Color.DKGRAY);
    }
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_DOWN) return true;
        if (e.getAction() == MotionEvent.ACTION_UP) { float y = e.getY() / getHeight(); Log.i("fakechat", "TOUCH " + Math.round(e.getX() / getWidth() * 100) + "," + Math.round(y * 100)); if (!pass && y > .22f && y < .38f) { on = !on; Log.i("fakechat", "POWER " + on); invalidate(); } if (pass && y > .7f && y < .78f) Log.i("fakechat", "CERT"); }
        return true;
    }
}
