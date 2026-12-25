package app.mallo;

import android.app.Activity;
import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.provider.AlarmClock;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;

/** 휴대폰이 이미 가진 화면으로 이어 준다: 전화, 문자, 연락처 고르기, 시계 앱의 알람, 방의 밝기. 걸고 보내는 마지막 버튼은 언제나 본인이 누르신다. */
final class Outside {
    private static final int PICK = 77;
    private final Core core;
    private Core.Reply picking; // 연락처를 고르시는 중

    Outside(Core c) { core = c; }

    void call(String name, JSONArray a, Core.Reply re) throws Exception {
        switch (name) {
            case "dial" -> re.ok(dial(a.getString(0)));
            // 급할 때. 화면 낭독기는 전화 화면으로 가 버리므로, 안내를 그 위에도 띄워 읽게 한다
            case "sos" -> { boolean ok = dial(a.getString(0)); if (ok && !a.isNull(1)) Toast.makeText(core.app, a.getString(1), Toast.LENGTH_LONG).show(); re.ok(ok); }
            case "sms" -> { String n = a.getString(0); if (!n.matches("\\d{3,12}")) { re.ok(false); return; } Intent i = new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", n, null)); if (!a.isNull(1)) i.putExtra("sms_body", a.getString(1)); re.ok(go(i)); }
            case "pick" -> pick(re);
            case "clock" -> { JSONObject o = a.getJSONObject(0); Intent i = new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, o.getInt("hour")).putExtra(AlarmClock.EXTRA_MINUTES, o.getInt("minute")).putExtra(AlarmClock.EXTRA_SKIP_UI, true);
                if (!o.isNull("label")) i.putExtra(AlarmClock.EXTRA_MESSAGE, o.getString("label"));
                if (!o.isNull("days")) { ArrayList<Integer> d = new ArrayList<>(); JSONArray l = o.getJSONArray("days"); for (int k = 0; k < l.length(); k++) d.add(l.getInt(k)); i.putIntegerArrayListExtra(AlarmClock.EXTRA_DAYS, d); }
                re.ok(go(i)); }
            case "alarms" -> re.ok(go(new Intent(AlarmClock.ACTION_SHOW_ALARMS)));
            case "next" -> { AlarmManager.AlarmClockInfo n = core.app.getSystemService(AlarmManager.class).getNextAlarmClock(); re.ok(n == null ? null : n.getTriggerTime()); }
            case "light" -> light(re);
            default -> re.fail("없는 기능: " + name);
        }
    }

    /** 말로가 앞에도, 다른 앱 위에도 없고 접근성도 꺼져 있으면 안드로이드가 새 화면을 말없이 막는다. 열었다고 하지 않는다 */
    private boolean go(Intent i) {
        boolean can = core.visible || core.peek != null || Hands.self != null; // 측면 버튼으로 불려 떠 있을 때도 열 수 있다
        try { core.start(i); } catch (Exception e) { Core.log("out " + e.getClass().getSimpleName()); return false; } // 그런 앱이 없거나, 회사에서 막아 둔 휴대폰
        Hands.touched(); return can;
    }
    /** 번호를 채운 전화 화면. 별표나 우물 정이 든 특수한 번호는 받지 않는다 */
    private boolean dial(String n) { return n.matches("\\d{3,12}") && go(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", n, null))); }

    // ── 연락처에서 한 분 고르기. 고르신 번호 하나만 볼 수 있어서, 연락처를 통째로 보는 권한이 필요 없다 ──
    private void pick(Core.Reply re) {
        if (!core.visible) core.bringFront();
        if (picking != null) picking.ok(null);
        picking = re; ask(re, 0);
    }
    /** 다른 앱 위에서 부르셨으면 말로가 앞으로 나온 다음에 연다. 고르신 것은 말로 화면이 받는다 */
    private void ask(Core.Reply re, int n) {
        if (picking != re) return;
        Activity a = core.activity();
        if (a == null || !core.visible) { if (n > 20) done(re, false); else core.main.postDelayed(() -> ask(re, n + 1), 100); return; }
        try { a.startActivityForResult(new Intent(Intent.ACTION_PICK, Phone.CONTENT_URI), PICK); } catch (Exception e) { Core.log("pick " + e.getClass().getSimpleName()); done(re, false); }
    }
    private void done(Core.Reply re, Object v) { if (picking == re) picking = null; re.ok(v); }
    /** 고르고 돌아오셨다. 이름과 번호는 넘겨주기만 하고 적어 두지 않는다 */
    void result(int code, Intent i) {
        if (code != PICK || picking == null) return;
        Core.Reply re = picking; picking = null; Uri u = i == null ? null : i.getData(); if (u == null) { re.ok(null); return; }
        core.pool.execute(() -> {
            try (Cursor c = core.app.getContentResolver().query(u, new String[]{Phone.DISPLAY_NAME, Phone.NUMBER}, null, null, null)) {
                re.ok(c != null && c.moveToFirst() ? new JSONObject().put("name", c.getString(0)).put("num", c.getString(1)) : null);
            } catch (Exception e) { Core.log("pick " + e.getClass().getSimpleName()); re.ok(null); }
        });
    }
    /** 말로로 돌아오셨는데 고른 것이 오지 않으면 고르지 않으신 것이다 */
    void back() { Core.Reply re = picking; if (re != null) core.main.postDelayed(() -> { if (picking == re && core.visible) done(re, null); }, 1500); }

    /** 방의 밝기(럭스). 화면 위쪽의 센서로 재므로 카메라를 켜지 않아도 된다. 센서가 없으면 null */
    private void light(Core.Reply re) {
        SensorManager m = (SensorManager) core.app.getSystemService(Context.SENSOR_SERVICE); Sensor s = m == null ? null : m.getDefaultSensor(Sensor.TYPE_LIGHT);
        if (s == null) { re.ok(null); return; }
        float[] v = {-1}; ArrayList<Float> seen = new ArrayList<>();
        SensorEventListener l = new SensorEventListener() { @Override public void onSensorChanged(SensorEvent e) { v[0] = e.values[0]; } @Override public void onAccuracyChanged(Sensor x, int n) { } };
        if (!m.registerListener(l, s, SensorManager.SENSOR_DELAY_UI)) { re.ok(null); return; }
        // 값이 바뀔 때만 오므로 0.1초마다 적어 가운데 값을 쓴다. 처음에 따라오는 지난번 값이나, 손이 스치는 순간의 어두움에 속지 않는다
        core.main.postDelayed(new Runnable() { int n; @Override public void run() {
            if (v[0] >= 0) seen.add(v[0]); if (++n < 12) { core.main.postDelayed(this, 100); return; }
            m.unregisterListener(l); Collections.sort(seen); re.ok(seen.isEmpty() ? null : (double) seen.get(seen.size() / 2));
        } }, 100);
    }
}
