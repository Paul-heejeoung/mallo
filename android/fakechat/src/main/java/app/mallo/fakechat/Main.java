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
    /** 웹으로 만든 가게 화면. 웹은 누를 수 있다는 표시를 주지 않아 종류로 알아내야 한다 */
    private static final String SHOP = "<!doctype html><html lang=ko><meta name=viewport content='width=device-width'><title>연습 가게</title><style>body{font:18px sans-serif;margin:16px}.bar{position:fixed;left:0;right:0;bottom:0;background:#eee;padding:12px}.no{display:none}.off{position:absolute;left:-9999px}.far{margin-top:2400px}</style>"
            + "<h1>연습 가게</h1><nav><a href='#a'>홈</a> <a href='#b'>장바구니</a> <a href='#c'><img alt='내 정보' width=40 height=40 src='data:image/gif;base64,R0lGODlhAQABAAAAACw='></a></nav><p>오늘만 두부 한 모가 <b>천이백 원</b>이에요.</p><p class=no>숨은 글</p><p class=off>화면 밖 글</p>"
            + "<label>이름 <input name=n placeholder='이름 입력'></label><br><label>주소 <input name=m value='서울시 마포구'></label><br><label>비밀번호 <input type=password value=secret12></label><br><label><input type=checkbox checked> 약관에 동의</label><br><label><input type=radio name=r> 문 앞</label> <label><input type=radio name=r checked> 경비실</label><br><select><option>한 개<option>두 개</select><br>"
            + "<button>담기</button> <button disabled>품절</button> <button aria-label='찜하기'><svg width=24 height=24><circle r=8 cx=12 cy=12 /></svg></button><div role=button tabindex=0>쿠폰 받기</div><div onclick='1'>그냥 누르는 글</div><ul><li>첫째 줄<li>둘째 줄</ul><p class=far>아주 아래 글</p><div class=bar><button style='width:100%;padding:12px'>바로 구매</button></div>";
    private String text, sel, q = ""; private LinearLayout list; private Button ok;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); text = getIntent().getStringExtra("android.intent.extra.TEXT");
        LinearLayout r = new LinearLayout(this); r.setOrientation(LinearLayout.VERTICAL); r.setPadding(40, 140, 40, 140); setContentView(r);
        String show = getIntent().getStringExtra("show"); if (android.os.Build.VERSION.SDK_INT >= 27) setShowWhenLocked(getIntent().getBooleanExtra("over", false)); // 걸려 온 전화나 알람처럼 잠금 화면 위에 뜬다
        if ("home".equals(show) || "pass".equals(show)) { setTitle(show.equals("home") ? "우리집" : "본인확인"); setContentView(new Drawn(this, show.equals("pass"))); return; }
        if ("web".equals(show)) { android.webkit.WebView w = new android.webkit.WebView(this); w.loadDataWithBaseURL("https://shop.example/", SHOP, "text/html", "utf-8", null); setContentView(w); return; }
        if ("page".equals(show)) { // 꾸민 화면을 받아 띄운다. 지어낸 가게 화면에서 말로가 정말 하는 것을 찍을 때 쓴다: --es html "$(base64 < 화면.html)"
            android.webkit.WebView w = new android.webkit.WebView(this); w.getSettings().setJavaScriptEnabled(true); w.setVerticalScrollBarEnabled(false); w.setHorizontalScrollBarEnabled(false); w.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null); // 가상 휴대폰에서 찍을 때 화면이 조각나지 않게
            w.loadDataWithBaseURL("https://shop.example/", new String(android.util.Base64.decode(getIntent().getStringExtra("html"), 0), java.nio.charset.StandardCharsets.UTF_8), "text/html", "utf-8", null); setContentView(w); return;
        }
        if ("mart".equals(show)) { mart(r); return; }
        if ("ask".equals(show)) { // 글 위에 뜬 대화 상자
            TextView n = new TextView(this); n.setText("뒤에 있는 글"); r.addView(n); Button z = new Button(this); z.setText("뒤에 있는 버튼"); r.addView(z);
            new android.app.AlertDialog.Builder(this).setTitle("사진 권한").setMessage("사진에 접근하도록 허용할까요?").setPositiveButton("허용", (d, i) -> { }).setNegativeButton("거부", (d, i) -> { }).show(); return;
        }
        if ("song".equals(show)) { Song.open(this); return; }
        if ("shop".equals(show)) { Shop.open(this); return; }
        if ("ad".equals(show)) { Shop.ad(this); return; }
        if ("dictate".equals(show)) { Dictate.open(this); return; }
        if (show != null) { // 사진이 온 대화방
            TextView n = new TextView(this); n.setText("딸"); r.addView(n);
            if (text != null) { TextView m = new TextView(this); m.setText(text); r.addView(m); return; } // 글이 온 대화방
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
    /** 이름표 없는 버튼 둘(하나는 속 이름으로 짐작되고, 하나는 그림에 글자가 있다), 이름이 같은 버튼 둘, 금액이 적힌 결제 버튼. at 을 주면 톡백의 초점을 그 차례의 버튼에 둔다 */
    private void mart(LinearLayout r) {
        LinearLayout top = new LinearLayout(this); r.addView(top, -1, 200);
        ImageButton a = new ImageButton(this); a.setId(R.id.btn_cart); a.setImageResource(android.R.drawable.ic_menu_add); top.addView(a, 200, -1);
        android.graphics.Bitmap pic = android.graphics.Bitmap.createBitmap(420, 160, android.graphics.Bitmap.Config.ARGB_8888); pic.eraseColor(-1);
        android.graphics.Paint ink = new android.graphics.Paint(); ink.setColor(0xff000000); ink.setTextSize(84); new android.graphics.Canvas(pic).drawText("쿠폰 받기", 30, 108, ink);
        ImageButton c = new ImageButton(this); c.setId(R.id.iv_0147); c.setImageBitmap(pic); top.addView(c, 520, -1);
        for (String g : new String[]{"두부 한 모", "우유 1리터"}) { LinearLayout row = new LinearLayout(this); TextView n = new TextView(this); n.setText(g); n.setTextSize(20); row.addView(n, 600, 200); Button b = new Button(this); b.setText("담기"); b.setOnClickListener(v -> Log.i("fakechat", "PUT " + g)); row.addView(b); r.addView(row); }
        for (String t : new String[]{"총 결제 금액", "13,900원"}) { TextView n = new TextView(this); n.setText(t); n.setTextSize(20); r.addView(n); }
        Button pay = new Button(this); pay.setText("결제하기"); pay.setOnClickListener(v -> Log.i("fakechat", "PAY")); r.addView(pay, -1, -2);
        int at = getIntent().getIntExtra("at", -1); java.util.ArrayList<android.view.View> all = new java.util.ArrayList<>(); r.findViewsWithText(all, "담기", android.view.View.FIND_VIEWS_WITH_TEXT); android.view.View[] l = {a, c, all.get(0), all.get(1), pay};
        if (at >= 0 && at < l.length) r.postDelayed(() -> l[at].performAccessibilityAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null), 1300);
    }
    private void draw() {
        list.removeAllViews();
        for (String[] p : PARTS) { TextView h = new TextView(this); h.setText(p[0]); list.addView(h); for (int i = 1; i < p.length; i++) if (p[i].contains(q)) { String n = p[i]; LinearLayout row = new LinearLayout(this); row.setPadding(0, 24, 0, 24); TextView w = new TextView(this); w.setText(n); row.addView(w); row.setOnClickListener(v -> { sel = n; ok.setEnabled(true); }); list.addView(row); } }
    }
}
