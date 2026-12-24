package app.mallo;

import android.app.AlarmManager;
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

/** 때맞춰 알려 드리기. 말로가 꺼져 있어도, 휴대폰을 껐다 켜도 알림이 온다. 톡백은 온 알림을 스스로 읽는다. */
public class Alarm extends BroadcastReceiver {
    static final String RING = "app.mallo.RING", OPEN = "app.mallo.OPEN";
    private static final String CH = "remind";

    private static SharedPreferences store(Context c) { return c.getSharedPreferences("alarms", Context.MODE_PRIVATE); }
    private static JSONArray list(Context c) { try { return new JSONArray(store(c).getString("list", "[]")); } catch (Exception e) { return new JSONArray(); } }
    private static PendingIntent ring(Context c, int id) { return PendingIntent.getBroadcast(c, id, new Intent(c, Alarm.class).setAction(RING).putExtra("id", id), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }

    /** 두뇌가 준 목록으로 통째로 바꾼다. 몇 분 늦을 수 있으면 false */
    static boolean set(Context c, JSONArray l) throws Exception {
        AlarmManager m = c.getSystemService(AlarmManager.class); JSONArray old = list(c);
        for (int i = 0; i < old.length(); i++) m.cancel(ring(c, old.getJSONObject(i).getInt("id")));
        store(c).edit().putString("list", l.toString()).commit();
        for (int i = 0; i < l.length(); i++) plan(c, m, l.getJSONObject(i));
        return exact(m);
    }
    private static boolean exact(AlarmManager m) { return Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms(); }
    private static void plan(Context c, AlarmManager m, JSONObject o) throws Exception {
        PendingIntent p = ring(c, o.getInt("id")); long at = Math.max(o.getLong("at"), System.currentTimeMillis() + 500);
        if (exact(m)) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }
    private static boolean fits(String e, int d) { return switch (e) { case "day" -> true; case "weekday" -> d > 0 && d < 6; case "weekend" -> d == 0 || d == 6; default -> e.equals(String.valueOf(d)); }; }
    private static long next(long at, String every) {
        Calendar k = Calendar.getInstance(); k.setTimeInMillis(at); long now = System.currentTimeMillis();
        for (int i = 0; i < 400 && (k.getTimeInMillis() <= now || !fits(every, k.get(Calendar.DAY_OF_WEEK) - 1)); i++) k.add(Calendar.DATE, 1);
        return k.getTimeInMillis();
    }

    @Override public void onReceive(Context c, Intent i) {
        try {
            AlarmManager m = c.getSystemService(AlarmManager.class); JSONArray l = list(c), left = new JSONArray(); int id = RING.equals(i.getAction()) ? i.getIntExtra("id", -1) : -1; long now = System.currentTimeMillis();
            for (int n = 0; n < l.length(); n++) {
                JSONObject o = l.getJSONObject(n); boolean again = !o.isNull("every"), mine = o.getInt("id") == id;
                if (mine) show(c, o); else if (id >= 0) { left.put(o); continue; } // 다른 것의 때는 그대로 둔다
                else if (!again && o.getLong("at") <= now) { show(c, o); continue; } // 휴대폰이 꺼져 있는 동안 지나간 것
                if (again) o.put("at", next(o.getLong("at"), o.getString("every"))); else if (mine) continue;
                left.put(o); plan(c, m, o);
            }
            store(c).edit().putString("list", left.toString()).commit();
        } catch (Exception e) { Core.log("alarm " + e); }
    }
    private static void show(Context c, JSONObject o) throws Exception {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CH, c.getString(R.string.remind), NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 400});
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build());
        nm.createNotificationChannel(ch); int id = o.getInt("id");
        PendingIntent open = PendingIntent.getActivity(c, id, new Intent(c, MainActivity.class).setAction(OPEN).putExtra("alarm", o.toString()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // 잠긴 화면에는 내용을 보이지 않는다
        Notification shut = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(c.getString(R.string.remind_shut)).build();
        nm.notify(1000 + id, new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(o.getString("title")).setStyle(new Notification.BigTextStyle())
                .setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(shut).setAutoCancel(true).setContentIntent(open).build());
    }
}
