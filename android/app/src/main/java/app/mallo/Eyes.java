package app.mallo;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.PointF;
import android.graphics.Rect;
import android.hardware.camera2.*;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.util.Size;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.util.List;

/** 카메라로 종이의 글자를 읽는다. 사진은 저장하지 않고, 이 휴대폰 안에서 글자로 바꾼 뒤 바로 버린다. */
final class Eyes {
    private final Core core;
    private final TextRecognizer reader = TextRecognition.getClient(new KoreanTextRecognizerOptions.Builder().build());
    private HandlerThread thread; private Handler h;
    private CameraDevice cam; private CameraCaptureSession session; private CaptureRequest.Builder req; private ImageReader out;
    private int sensor; private boolean torch; private Core.Reply want; private int turn; private int no; private boolean still;
    private Bitmap test;

    Eyes(Core c) { core = c; }

    void call(String name, JSONArray a, Core.Reply re) throws Exception {
        switch (name) {
            case "open" -> open(re);
            case "frame" -> { if (test != null) { read(InputImage.fromBitmap(turned(test, a.getInt(0)), 0), light(test), re, null); return; } if (h == null) { re.fail("카메라가 꺼져 있습니다."); return; } h.post(() -> { if (want != null) want.fail("새로 읽습니다."); turn = a.optInt(0); want = re; }); core.main.postDelayed(() -> re.fail("카메라가 대답하지 않습니다."), 9000); }
            case "snap" -> { if (test != null) { re.ok(new JSONObject().put("light", light(test)).put("image", Shot.jpeg(test))); return; } if (h == null) { re.fail("카메라가 꺼져 있습니다."); return; } h.post(() -> { if (want != null) want.fail("새로 봅니다."); turn = 0; still = true; want = re; }); }
            case "light" -> { boolean on = a.getBoolean(0); if (h != null) h.post(() -> { torch = on; repeat(); }); re.ok(torch); }
            case "close" -> { close(); re.ok(null); }
            case "test" -> { if (!BuildConfig.DEBUG) { re.fail("없는 기능"); return; } test = a.isNull(0) ? null : BitmapFactory.decodeFile(a.getString(0)); re.ok(test != null); }
            default -> re.fail("없는 기능");
        }
    }
    static Bitmap turned(Bitmap b, int deg) { if (deg == 0) return b; Matrix m = new Matrix(); m.postRotate(deg); return Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true); }
    private static int light(Bitmap b) { int c = b.getPixel(b.getWidth() / 2, b.getHeight() / 2); return c & 255; }

    /** 카메라로 보는 몇십 초 동안 화면이 꺼지면 카메라도 멈춘다 */
    private void awake(boolean on) { core.main.post(() -> core.brainView().setKeepScreenOn(on)); }

    @SuppressLint("MissingPermission")
    private void open(Core.Reply re) throws Exception {
        if (test != null) { awake(true); re.ok(true); return; }
        close(); int mine = ++no; awake(true);
        CameraManager m = core.app.getSystemService(CameraManager.class); String id = null; CameraCharacteristics ch = null;
        for (String s : m.getCameraIdList()) { CameraCharacteristics c = m.getCameraCharacteristics(s); Integer f = c.get(CameraCharacteristics.LENS_FACING); if (id == null || f != null && f == CameraCharacteristics.LENS_FACING_BACK) { id = s; ch = c; if (f != null && f == CameraCharacteristics.LENS_FACING_BACK) break; } }
        StreamConfigurationMap map = id == null ? null : ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP); if (map == null) { re.fail("카메라가 없습니다."); return; }
        // 작은 글자도 읽히되 너무 느리지 않은 크기
        Size best = null; for (Size s : map.getOutputSizes(ImageFormat.YUV_420_888)) { long p = (long) s.getWidth() * s.getHeight(); if (p <= 5_100_000 && (best == null || p > (long) best.getWidth() * best.getHeight())) best = s; }
        if (best == null) { re.fail("카메라가 없습니다."); return; }
        Integer so = ch.get(CameraCharacteristics.SENSOR_ORIENTATION); sensor = so == null ? 90 : so; boolean flash = Boolean.TRUE.equals(ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE)); int[] af = ch.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
        thread = new HandlerThread("eyes"); thread.start(); h = new Handler(thread.getLooper()); torch = false;
        out = ImageReader.newInstance(best.getWidth(), best.getHeight(), ImageFormat.YUV_420_888, 3); out.setOnImageAvailableListener(this::arrived, h);
        ImageReader target = out; Handler on = h;
        m.openCamera(id, new CameraDevice.StateCallback() {
            @Override public void onOpened(CameraDevice d) {
                if (mine != no) { d.close(); re.fail("멈췄습니다."); return; } cam = d;
                try {
                    req = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW); req.addTarget(target.getSurface());
                    if (af != null) for (int x : af) if (x == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE) req.set(CaptureRequest.CONTROL_AF_MODE, x);
                    d.createCaptureSession(List.of(target.getSurface()), new CameraCaptureSession.StateCallback() {
                        @Override public void onConfigured(CameraCaptureSession s) { if (mine != no) { re.fail("멈췄습니다."); return; } session = s; repeat(); try { re.ok(new JSONObject().put("flash", flash)); } catch (Exception e) { re.fail("카메라 문제"); } }
                        @Override public void onConfigureFailed(CameraCaptureSession s) { re.fail("카메라를 켜지 못했습니다."); }
                    }, on);
                } catch (Exception e) { re.fail("카메라를 켜지 못했습니다."); }
            }
            @Override public void onDisconnected(CameraDevice d) { d.close(); if (cam == d) cam = null; re.fail("다른 앱이 카메라를 쓰고 있습니다."); }
            @Override public void onError(CameraDevice d, int e) { d.close(); if (cam == d) cam = null; re.fail("다른 앱이 카메라를 쓰고 있습니다."); }
        }, h);
    }
    private void repeat() {
        try { if (session == null) return; req.set(CaptureRequest.FLASH_MODE, torch ? CaptureRequest.FLASH_MODE_TORCH : CaptureRequest.FLASH_MODE_OFF); session.setRepeatingRequest(req.build(), null, h); } catch (Exception e) { Core.log(e.getClass().getSimpleName()); }
    }
    private void arrived(ImageReader r) {
        Image i; try { i = r.acquireLatestImage(); } catch (Exception e) { return; } if (i == null) return;
        Core.Reply re = want; if (re == null) { i.close(); return; } want = null;
        if (still) {
            still = false;
            try { int l = light(i); Bitmap b = turned(color(i), sensor % 360); re.ok(new JSONObject().put("light", l).put("image", Shot.jpeg(b))); } catch (Exception e) { re.fail("찍지 못했습니다."); } finally { i.close(); }
            return;
        }
        try { read(InputImage.fromMediaImage(i, (sensor + turn) % 360), light(i), re, i); } catch (Exception e) { i.close(); re.fail("글자를 읽지 못했습니다."); }
    }
    /** 카메라가 주는 밝기와 색 판을 보통 그림으로 바꾼다 */
    private static Bitmap color(Image i) throws Exception {
        int w = i.getWidth(), t = i.getHeight(); byte[] n = new byte[w * t * 3 / 2]; Image.Plane[] p = i.getPlanes();
        ByteBuffer y = p[0].getBuffer(); int ys = p[0].getRowStride(); for (int r = 0; r < t; r++) { y.position(r * ys); y.get(n, r * w, w); }
        ByteBuffer u = p[1].getBuffer(), v = p[2].getBuffer(); int s = p[1].getRowStride(), k = p[1].getPixelStride(), at = w * t;
        for (int r = 0; r < t / 2; r++) for (int c = 0; c < w / 2; c++) { n[at++] = v.get(r * s + c * k); n[at++] = u.get(r * s + c * k); }
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); new android.graphics.YuvImage(n, ImageFormat.NV21, w, t, null).compressToJpeg(new Rect(0, 0, w, t), 90, o);
        return BitmapFactory.decodeByteArray(o.toByteArray(), 0, o.size());
    }
    /** 가운데 밝기. 어두우면 두뇌가 불을 켠다. */
    private static int light(Image i) { Image.Plane p = i.getPlanes()[0]; ByteBuffer b = p.getBuffer(); int w = i.getWidth(), t = i.getHeight(), n = 0; long s = 0; for (int y = t / 4; y < t * 3 / 4; y += 40) for (int x = w / 4; x < w * 3 / 4; x += 40) { s += b.get(y * p.getRowStride() + x * p.getPixelStride()) & 255; n++; } return n == 0 ? 0 : (int) (s / n); }

    private void read(InputImage in, int light, Core.Reply re, Image done) {
        boolean side = in.getRotationDegrees() % 180 != 0; double w = side ? in.getHeight() : in.getWidth(), t = side ? in.getWidth() : in.getHeight();
        reader.process(in).addOnCompleteListener(core.pool, r -> {
            if (done != null) done.close();
            if (!r.isSuccessful()) { re.fail("글자를 읽지 못했습니다."); return; }
            try {
                JSONArray l = new JSONArray();
                for (Text.TextBlock b : r.getResult().getTextBlocks()) for (Text.Line x : b.getLines()) put(l, x, w, t);
                re.ok(new JSONObject().put("light", light).put("r", t / w).put("lines", l));
            } catch (Exception e) { re.fail("글자를 읽지 못했습니다."); }
        });
    }
    /** 버튼판에서는 나란한 버튼 이름들이 한 줄로 붙어 읽힌다. 낱말마다의 자리가 있어야 다시 나눌 수 있다 */
    private static JSONObject words(Text.Line x, double w, double t) throws Exception {
        JSONObject o = new JSONObject(); if (x.getElements().size() < 2) return o; JSONArray e = new JSONArray();
        for (Text.Element k : x.getElements()) { Rect q = k.getBoundingBox(); if (q != null) e.put(new JSONArray().put(k.getText()).put(q.left / w).put(q.top / t).put(q.width() / w).put(q.height() / t)); }
        return o.put("e", e);
    }
    private static void put(JSONArray l, Text.Line x, double w, double t) throws Exception { Rect q = x.getBoundingBox(); if (q != null) l.put(words(x, w, t).put("t", x.getText()).put("x", q.left / w).put("y", q.top / t).put("w", q.width() / w).put("h", q.height() / t).put("a", x.getAngle()).put("c", x.getConfidence())); }
    /** 공유로 받은 사진. pic: 글이 똑바로 서게 돌린 사진, lines: 카메라로 읽을 때와 같은 모양의 글자들 */
    static final class Seen { Bitmap pic; JSONArray lines; }
    Seen seen(Bitmap b) throws Exception {
        List<Text.Line> l = lines(b); double c = 0, s = 0; for (Text.Line x : l) { double r = Math.toRadians(x.getAngle()); int n = x.getText().length(); c += Math.cos(r) * n; s += Math.sin(r) * n; }
        int a = (int) Math.round(Math.atan2(s, c) * 2 / Math.PI) * 90; if (a != 0) { b = turned(b, -a); l = lines(b); } // 종이를 옆으로 놓고 찍은 사진
        Seen o = new Seen(); o.pic = b; o.lines = new JSONArray(); for (Text.Line x : l) put(o.lines, x, b.getWidth(), b.getHeight()); return o;
    }
    /** 화면을 찍은 그림의 글자와 자리. 기기 안에서만 읽는다 */
    List<Text.Line> lines(Bitmap b) throws Exception {
        List<Text.Line> l = new java.util.ArrayList<>();
        for (Text.TextBlock t : com.google.android.gms.tasks.Tasks.await(reader.process(InputImage.fromBitmap(b, 0)), 12, java.util.concurrent.TimeUnit.SECONDS).getTextBlocks()) l.addAll(t.getLines());
        return l;
    }
    void close() {
        no++; awake(false); if (want != null) { want.fail("멈췄습니다."); want = null; }
        try { if (session != null) session.close(); } catch (Exception e) { /* 이미 닫힘 */ } try { if (cam != null) cam.close(); } catch (Exception e) { /* 이미 닫힘 */ }
        session = null; cam = null; ImageReader o = out; out = null; HandlerThread th = thread; Handler hh = h; thread = null; h = null;
        if (hh != null) hh.postDelayed(() -> { if (o != null) o.close(); th.quitSafely(); }, 1500);
    }
}
