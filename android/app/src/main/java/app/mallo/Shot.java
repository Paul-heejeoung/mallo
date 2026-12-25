package app.mallo;

import android.accessibilityservice.AccessibilityService;
import android.annotation.TargetApi;
import android.graphics.Bitmap;
import android.graphics.Matrix;
import android.util.Base64;
import android.view.Display;

import java.io.ByteArrayOutputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;

/** 화면을 한 번 찍어 메모리에만 둔다 (안드로이드 11부터) */
@TargetApi(30)
final class Shot {
    static Bitmap take(AccessibilityService s) throws Exception {
        ArrayBlockingQueue<Object> q = new ArrayBlockingQueue<>(1);
        s.takeScreenshot(Display.DEFAULT_DISPLAY, App.core().pool, new AccessibilityService.TakeScreenshotCallback() {
            @Override public void onSuccess(AccessibilityService.ScreenshotResult r) {
                Bitmap b = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace()), c = b == null ? null : b.copy(Bitmap.Config.ARGB_8888, false);
                r.getHardwareBuffer().close(); q.offer(c == null ? "찍지 못했습니다." : c);
            }
            // 6 = 보호된 창
            @Override public void onFailure(int e) { q.offer(e == 6 ? "이 앱이 화면 찍기를 막아 두었습니다." : "찍지 못했습니다. " + e); }
        });
        Object o = q.poll(6, TimeUnit.SECONDS);
        if (o instanceof Bitmap) return (Bitmap) o;
        throw new Exception(o == null ? "찍지 못했습니다." : o.toString());
    }
    /** 막아 둔 화면은 새까맣게 나온다 */
    static boolean blank(Bitmap b) {
        for (int y = 1; y < 24; y++) for (int x = 1; x < 12; x++) if ((b.getPixel(b.getWidth() * x / 12, b.getHeight() * y / 24) & 0xffffff) != 0) return false;
        return true;
    }
    /** 긴 변이 most를 넘으면 줄인다 */
    static Bitmap small(Bitmap b, int most) {
        float k = Math.min(1f, (float) most / Math.max(b.getWidth(), b.getHeight())); if (k == 1) return b;
        Matrix m = new Matrix(); m.postScale(k, k); return Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
    }
    static String jpeg(Bitmap b) { return jpeg(b, 1280); }
    static String jpeg(Bitmap b, int most) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); small(b, most).compress(Bitmap.CompressFormat.JPEG, 82, o);
        return Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
    }
}
