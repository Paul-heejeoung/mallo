package app.mallo;

import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.ProviderInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.ExifInterface;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 다른 앱에서 공유로 보내신 사진과 글. 읽기 허락은 잠깐뿐이라 받자마자 줄여서 메모리로 옮기고, 파일로는 남기지 않는다.
 * 사진에 적힌 글자는 이 휴대폰 안에서만 읽어 둔다. AI로 보낼지는 두뇌가 매번 여쭌다.
 */
final class Shared {
    private static final int SEE = 2400, SEND = 1600, TEXT = 20000; // 글자를 읽을 때와 AI에 보낼 때의 긴 변, 받는 글의 길이
    private static final long SLOW = 15000; // 사진을 내주지 않는 앱을 끝없이 기다리지 않는다

    /** 최근 앱 목록에서 말로를 다시 여시면 지난 공유가 또 따라온다. 그것은 새로 보내신 것이 아니다 */
    static boolean is(Intent i) { return Intent.ACTION_SEND.equals(i.getAction()) && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0; }

    static void take(Core core, Intent i) {
        Uri u = null; String t = "";
        try { // 알 수 없는 것을 담아 보내는 앱도 있다
            Object s = i.getExtras() == null ? null : i.getExtras().get(Intent.EXTRA_STREAM); if (s instanceof Uri) u = (Uri) s;
            for (String k : new String[]{Intent.EXTRA_SUBJECT, Intent.EXTRA_TEXT}) { CharSequence c = i.getCharSequenceExtra(k); if (c != null && c.length() > 0 && t.indexOf(c.toString()) < 0) t += (t.isEmpty() ? "" : ". ") + c.subSequence(0, Math.min(c.length(), TEXT)); }
        } catch (RuntimeException e) { Core.log("share " + e.getClass().getSimpleName()); }
        if (u == null) { core.shared(put("text", t)); return; }
        core.arriving(); Uri from = u; AtomicBoolean done = new AtomicBoolean();
        core.main.postDelayed(() -> { if (done.compareAndSet(false, true)) core.shared(put("image", "bad")); }, SLOW);
        core.pool.execute(() -> { JSONObject o = photo(core, from); if (done.compareAndSet(false, true)) core.shared(o); });
    }
    private static JSONObject put(String k, Object v) { try { return new JSONObject().put(k, v); } catch (JSONException e) { return new JSONObject(); } }

    private static JSONObject photo(Core core, Uri u) {
        try {
            if (!other(core, u)) throw new Exception("다른 앱이 보낸 사진이 아님");
            Bitmap b = open(core.app.getContentResolver(), u); JSONArray l = new JSONArray();
            try { Eyes.Seen s = core.eyes().seen(b); b = s.pic; l = s.lines; } catch (Exception e) { Core.log("share words " + e); } // 글자를 못 읽어도 사진은 받는다
            return put("image", Shot.jpeg(b, SEND)).put("lines", l);
        } catch (Exception | OutOfMemoryError e) { Core.log("share " + e); return put("image", "bad"); }
    }
    /** 다른 앱이 내준 것만 받는다. 파일 주소나 말로 안의 것을 가리키게 해서 말로가 간직한 것을 꺼내지 못하게 한다 */
    private static boolean other(Core core, Uri u) {
        String h = u.getAuthority(), me = core.app.getPackageName(); if (!ContentResolver.SCHEME_CONTENT.equals(u.getScheme()) || h == null) return false;
        h = h.substring(h.lastIndexOf('@') + 1); ProviderInfo p = core.app.getPackageManager().resolveContentProvider(h, 0);
        return !h.equals(me) && !h.startsWith(me + ".") && (p == null || !me.equals(p.packageName));
    }
    /** 큰 사진은 줄여서 편다. 옆으로 누워 찍힌 사진은 세운다 */
    private static Bitmap open(ContentResolver r, Uri u) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
        try (InputStream in = r.openInputStream(u)) { BitmapFactory.decodeStream(in, null, o); }
        int most = Math.max(o.outWidth, o.outHeight); if (o.outWidth <= 0 || o.outHeight <= 0) throw new Exception("사진이 아님");
        o.inJustDecodeBounds = false; o.inSampleSize = 1; while (most / (o.inSampleSize * 2) >= SEE) o.inSampleSize *= 2;
        Bitmap b; try (InputStream in = r.openInputStream(u)) { b = BitmapFactory.decodeStream(in, null, o); } if (b == null) throw new Exception("펴지 못함");
        int turn = 0; try (InputStream in = r.openInputStream(u)) { turn = switch (new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) { case 3, 4 -> 180; case 5, 6 -> 90; case 7, 8 -> 270; default -> 0; }; } catch (Exception e) { /* 방향이 적혀 있지 않은 사진 */ }
        return Eyes.turned(Shot.small(b, SEE), turn);
    }
}
