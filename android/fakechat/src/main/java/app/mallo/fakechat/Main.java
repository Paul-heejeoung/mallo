package app.mallo.fakechat;

import android.app.Activity;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.util.Log;
import android.widget.*;

/** 공유할 친구 고르기 화면과 대화방 화면의 흉내. */
public class Main extends Activity {
    private static final String[][] PARTS = {{"친구", "엄마", "엄마 친구", "김철수", "박영희", "박영희"}, {"채팅", "엄마", "가족"}};
    private String text, sel, q = ""; private LinearLayout list; private Button ok;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); text = getIntent().getStringExtra("android.intent.extra.TEXT");
        LinearLayout r = new LinearLayout(this); r.setOrientation(LinearLayout.VERTICAL); r.setPadding(40, 140, 40, 140); setContentView(r);
        String show = getIntent().getStringExtra("show");
        if ("home".equals(show) || "pass".equals(show)) { setTitle(show.equals("home") ? "우리집" : "본인확인"); setContentView(new Drawn(this, show.equals("pass"))); return; }
        if ("shop".equals(show)) { Shop.open(this); return; }
        if ("ad".equals(show)) { Shop.ad(this); return; }
        if (show != null) { // 사진이 온 대화방
            TextView n = new TextView(this); n.setText("딸"); r.addView(n);
            android.graphics.Bitmap pic = android.graphics.Bitmap.createBitmap(600, 400, android.graphics.Bitmap.Config.ARGB_8888); pic.eraseColor(0xff2060c0); new android.graphics.Canvas(pic).drawCircle(300, 200, 120, new android.graphics.Paint() {{ setColor(0xffffcc00); }});
            ImageView v = new ImageView(this); v.setImageBitmap(pic); v.setContentDescription("사진"); r.addView(v, new LinearLayout.LayoutParams(600, 400));
            if (show.equals("secret")) { EditText w = new EditText(this); w.setInputType(129); r.addView(w); }
            if (show.equals("safe")) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            return;
        }
        TextView t = new TextView(this); t.setText(text == null ? "채팅 목록" : "공유할 대상 선택"); r.addView(t); if (text == null) return;
        EditText e = new EditText(this); e.setHint("이름 검색"); e.setVisibility(android.view.View.GONE);
        ImageButton s = new ImageButton(this); s.setContentDescription("검색"); s.setImageResource(android.R.drawable.ic_menu_search); s.setOnClickListener(v -> { s.setVisibility(android.view.View.GONE); e.setVisibility(android.view.View.VISIBLE); }); r.addView(s); r.addView(e);
        e.addTextChangedListener(new TextWatcher() { public void beforeTextChanged(CharSequence c, int x, int y, int z) { } public void onTextChanged(CharSequence c, int x, int y, int z) { } public void afterTextChanged(Editable x) { q = x.toString(); draw(); } });
        list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); r.addView(list);
        ok = new Button(this); ok.setText("확인"); ok.setEnabled(false); r.addView(ok); draw();
        ok.setOnClickListener(v -> { Log.i("fakechat", "SENT " + sel + " = " + text); r.removeAllViews(); for (String l : new String[]{sel, text}) { TextView w = new TextView(this); w.setText(l); r.addView(w); } EditText m = new EditText(this); m.setHint("메시지 입력"); r.addView(m); });
    }
    private void draw() {
        list.removeAllViews();
        for (String[] p : PARTS) { TextView h = new TextView(this); h.setText(p[0]); list.addView(h); for (int i = 1; i < p.length; i++) if (p[i].contains(q)) { String n = p[i]; LinearLayout row = new LinearLayout(this); row.setPadding(0, 24, 0, 24); TextView w = new TextView(this); w.setText(n); row.addView(w); row.setOnClickListener(v -> { sel = n; ok.setEnabled(true); }); list.addView(row); } }
    }
}
