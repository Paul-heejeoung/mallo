package app.mallo.fakechat;

import android.app.Activity;
import android.util.Log;
import android.view.View;
import android.widget.*;

/** 주문서 흉내. 톡백이 처음에 이름표 없는 그림으로 가지 않게, 맨 앞에 글을 둔다(가상 폰의 톡백은 그림을 알아보려다 꺼지는 일이 있다). 결제 버튼은 화면 아래에 숨어 있고, 위쪽의 그림 버튼 둘에는 이름표가 없다. 눌리면 기록만 남긴다. */
final class Shop {
    static void open(Activity a) {
        a.setTitle("주문서"); LinearLayout all = new LinearLayout(a); all.setOrientation(LinearLayout.VERTICAL); all.setPadding(30, 140, 30, 140);
        LinearLayout top = new LinearLayout(a); TextView t = new TextView(a); t.setText("주문 내용 확인"); t.setTextSize(24); top.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
        top.addView(icon(a, R.id.iv_a1, android.R.drawable.ic_menu_help, "A1")); top.addView(icon(a, R.id.btn_cart, android.R.drawable.ic_menu_add, "CART")); all.addView(top);
        LinearLayout l = new LinearLayout(a); l.setOrientation(LinearLayout.VERTICAL);
        for (int i = 1; i <= 14; i++) { TextView p = new TextView(a); p.setText("상품 " + i + ", " + i + ",000원"); p.setTextSize(20); p.setPadding(0, 36, 0, 36); l.addView(p); if (i == 3) l.addView(press(a, "쿠폰 적용", "COUPON")); if (i == 9) l.addView(press(a, "배송지 변경", "PLACE")); if (i == 11) l.addView(press(a, "결제수단 변경", "METHOD")); }
        for (String s : new String[]{"총 상품금액", "105,000원", "할인 금액", "-3,000원", "총 결제 금액", "102,000원"}) { TextView p = new TextView(a); p.setText(s); p.setTextSize(20); l.addView(p); }
        l.addView(press(a, "결제하기", "PAY")); TextView e = new TextView(a); e.setText("주문 내용을 확인했어요"); l.addView(e);
        ScrollView s = new ScrollView(a); s.addView(l); all.addView(s, new LinearLayout.LayoutParams(-1, 0, 1)); a.setContentView(all);
    }
    /** 광고 창 흉내: 그림 속 큰 X는 가짜이고, 왼쪽 위의 작은 버튼이 진짜 닫기다. 이름표도 단서도 없다 */
    static void ad(Activity a) {
        a.setTitle("광고"); android.widget.FrameLayout f = new android.widget.FrameLayout(a); TextView t = new TextView(a); t.setText("겨울 특가 안내"); t.setTextSize(28); t.setPadding(60, 420, 60, 60); f.addView(t);
        Button more = press(a, "자세히 보기", "MORE"); android.widget.FrameLayout.LayoutParams m = new android.widget.FrameLayout.LayoutParams(-1, 160); m.topMargin = 1300; f.addView(more, m);
        ImageView x = new ImageView(a); x.setImageResource(android.R.drawable.ic_menu_close_clear_cancel); x.setClickable(true); x.setFocusable(true); x.setOnClickListener(v -> { Log.i("fakechat", "PRESS CLOSE"); t.setText("광고를 닫았어요"); v.setVisibility(View.GONE); });
        android.widget.FrameLayout.LayoutParams p = new android.widget.FrameLayout.LayoutParams(84, 84); p.topMargin = 500; p.leftMargin = 36; f.addView(x, p); a.setContentView(f);
    }
    private static Button press(Activity a, String name, String tag) { Button b = new Button(a); b.setText(name); b.setOnClickListener(v -> { Log.i("fakechat", "PRESS " + tag); b.setText(name + " 눌림"); }); return b; }
    private static View icon(Activity a, int id, int pic, String tag) { ImageButton b = new ImageButton(a); b.setId(id); b.setImageResource(pic); b.setOnClickListener(v -> Log.i("fakechat", "PRESS " + tag)); return b; }
}
