package app.mallo;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * 때맞춰 알려 드리기. 말로가 꺼져 있어도, 휴대폰을 껐다 켜도 알림이 온다. 톡백은 온 알림을 스스로 읽는다.
 * 약 드시는 때에 쓰시므로 조용히 빠뜨리지 않는다: 여기 적힌 목록만이 진짜이고, 지나간 것은 늦게라도 늦었다고 밝혀 알린다.
 */
public class Alarm extends BroadcastReceiver {
    static final String RING = "app.mallo.RING", OPEN = "app.mallo.OPEN";
    private static final String CH = "remind";
    private static final long LATE = 5 * 60000;

    private static SharedPreferences store(Context c) { return c.getSharedPreferences("alarms", Context.MODE_PRIVATE); }
    private static JSONArray read(Context c, String k) { try { return new JSONArray(store(c).getString(k, "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static void write(Context c, String k, JSONArray l) { store(c).edit().putString(k, l.toString()).commit(); }
    private static AlarmManager manager(Context c) { return c.getSystemService(AlarmManager.class); }
    private static PendingIntent ring(Context c, int id) { return PendingIntent.getBroadcast(c, id, new Intent(c, Alarm.class).setAction(RING).putExtra("id", id), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    static synchronized JSONArray list(Context c) { return read(c, "list"); }
    /** 하나 더한다. 다른 알림은 건드리지 않는다 */
    static synchronized void add(Context c, JSONObject o) throws Exception {
        JSONArray l = read(c, "list"); int id = store(c).getInt("next", 1); Calendar k = Calendar.getInstance(); k.setTimeInMillis(o.getLong("at"));
        o.put("id", id).put("h", k.get(Calendar.HOUR_OF_DAY)).put("mi", k.get(Calendar.MINUTE)); l.put(o);
        store(c).edit().putInt("next", id % 100000 + 1).putString("list", l.toString()).commit(); plan(c, o);
    }
    static synchronized void drop(Context c, JSONArray ids) throws Exception {
        JSONArray l = read(c, "list"), left = new JSONArray(); String gone = "," + ids.join(",") + ",";
        for (int i = 0; i < l.length(); i++) { JSONObject o = l.getJSONObject(i); if (gone.contains("," + o.getInt("id") + ",")) manager(c).cancel(ring(c, o.getInt("id"))); else left.put(o); }
        write(c, "list", left);
    }
    static void loud(Context c, boolean on) { store(c).edit().putBoolean("loud", on).commit(); }
    /** 제시간에 울릴 수 있는지. 아니면 휴대폰이 쉬는 동안 한 시간까지 늦을 수 있다 */
    static boolean exact(Context c) { return Build.VERSION.SDK_INT < 31 || manager(c).canScheduleExactAlarms(); }
    /** 말로 알림은 알림 소리라서 휴대폰의 소리 모드를 따른다. 무음이면 소리도 진동도 없고, 진동이면 진동만 온다 */
    static String ringer(Context c) {
        if (c.getSystemService(NotificationManager.class).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL) return "dnd";
        return switch (c.getSystemService(android.media.AudioManager.class).getRingerMode()) { case android.media.AudioManager.RINGER_MODE_SILENT -> "silent"; case android.media.AudioManager.RINGER_MODE_VIBRATE -> "vibrate"; default -> "normal"; };
    }
    private static void plan(Context c, JSONObject o) throws Exception {
        PendingIntent p = ring(c, o.getInt("id")); long at = Math.max(o.getLong("at"), System.currentTimeMillis() + 500);
        try { if (exact(c)) { manager(c).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); return; } } catch (SecurityException e) { Core.log("alarm exact " + e); }
        manager(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }
    private static boolean fits(String e, int d) { return switch (e) { case "day" -> true; case "weekday" -> d > 0 && d < 6; case "weekend" -> d == 0 || d == 6; default -> e.equals(String.valueOf(d)); }; }
    /** 맞추신 시와 분으로 다음 때를 찾는다. 다른 나라에 가셔도 아침 8시는 아침 8시다 */
    private static long next(JSONObject o, long now) throws Exception {
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(now); k.set(Calendar.HOUR_OF_DAY, o.getInt("h")); k.set(Calendar.MINUTE, o.getInt("mi")); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        for (int i = 0; i < 400 && (k.getTimeInMillis() <= now || !fits(o.getString("every"), k.get(Calendar.DAY_OF_WEEK) - 1)); i++) k.add(Calendar.DATE, 1);
        return k.getTimeInMillis();
    }

    /** 걸어 둔 것이 휴대폰에 정말 걸려 있게 한다. 말로를 열 때, 켜질 때, 새 판이 깔릴 때, 시계나 권한이 바뀔 때 부른다 */
    static synchronized void sync(Context c, boolean moved) {
        try {
            JSONArray l = read(c, "list"), left = new JSONArray(); long now = System.currentTimeMillis();
            for (int n = 0; n < l.length(); n++) {
                JSONObject o = l.getJSONObject(n); boolean again = !o.isNull("every");
                if (o.getLong("at") <= now) { show(c, o, now); if (!again) continue; o.put("at", next(o, now)); }
                else if (again) { long at = next(o, now); if (moved || at < o.getLong("at") - 7200000) o.put("at", at); }
                left.put(o); plan(c, o);
            }
            write(c, "list", left);
        } catch (Exception e) { Core.log("alarm " + e); }
    }
    private static synchronized void rang(Context c, int id) {
        try {
            JSONArray l = read(c, "list"), left = new JSONArray(); long now = System.currentTimeMillis();
            for (int n = 0; n < l.length(); n++) {
                JSONObject o = l.getJSONObject(n); if (o.getInt("id") != id) { left.put(o); continue; }
                if (o.getLong("at") > now + 2000) { left.put(o); plan(c, o); continue; } // 이미 알린 것이 한 번 더 왔다. 약을 두 번 드시지 않게
                show(c, o, now); if (o.isNull("every")) continue;
                o.put("at", next(o, now)); left.put(o); plan(c, o);
            }
            write(c, "list", left);
        } catch (Exception e) { Core.log("alarm " + e); }
    }
    @Override public void onReceive(Context c, Intent i) { if (RING.equals(i.getAction())) rang(c, i.getIntExtra("id", -1)); else sync(c, Intent.ACTION_TIMEZONE_CHANGED.equals(i.getAction())); }

    /** 누르신 알림. 밖에서 온 글은 믿지 않고 번호만 받아, 여기 적어 둔 것에서 찾는다 */
    static synchronized JSONObject shown(Context c, int n) { JSONArray l = read(c, "shown"); for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o != null && o.optInt("n") == n) return o; } return null; }

    /** 한 시간 안에 울린 것들. "10분 뒤에 다시 알려 줘"라고 하시면 무엇이었는지 이어받는다 */
    static synchronized JSONArray rung(Context c) throws Exception { JSONArray l = read(c, "shown"), out = new JSONArray(); long now = System.currentTimeMillis(); for (int i = 0; i < l.length(); i++) { JSONObject o = l.getJSONObject(i); if (now - o.optLong("at") < 3600000) out.put(new JSONObject().put("at", o.getLong("at")).put("run", o.opt("run")).put("say", o.optString("text", ""))); } return out; }

    private static void show(Context c, JSONObject o, long now) throws Exception {
        int n = store(c).getInt("count", 0) % 100000 + 1; JSONArray was = read(c, "shown"), keep = new JSONArray();
        String title = o.getString("title"); if (now - o.getLong("at") > LATE) title = c.getString(R.string.remind_late, o.optString("when", ""), title).trim();
        JSONObject s = new JSONObject().put("n", n).put("run", o.opt("run")).put("say", title).put("text", o.optString("say", "")).put("at", now); keep.put(s); for (int i = 0; i < was.length() && i < 19; i++) keep.put(was.get(i));
        store(c).edit().putInt("count", n).putString("shown", keep.toString()).commit();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CH, c.getString(R.string.remind), NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 400});
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
        nm.createNotificationChannel(ch);
        PendingIntent open = PendingIntent.getActivity(c, n, new Intent(c, MainActivity.class).setAction(OPEN).putExtra("n", n).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // 약 알림은 잠겨 있어도 바로 들려야 한다. 번호가 든 것이나, 잠겨 있으면 읽지 말라고 하신 때만 가린다
        KeyguardManager key = c.getSystemService(KeyguardManager.class); boolean loud = !o.isNull("run") || !o.optBoolean("hide") && store(c).getBoolean("loud", true), hide = !loud && key != null && key.isKeyguardLocked();
        Notification shut = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(c.getString(R.string.remind_shut)).build();
        nm.notify(100000 + n, new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(hide ? c.getString(R.string.remind_shut) : title).setStyle(new Notification.BigTextStyle())
                .setCategory(Notification.CATEGORY_REMINDER).setVisibility(loud ? Notification.VISIBILITY_PUBLIC : Notification.VISIBILITY_PRIVATE).setPublicVersion(shut).setAutoCancel(true).setContentIntent(open).build());
    }
}
