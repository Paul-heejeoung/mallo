package app.mallo;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.IBinder;

/** 다른 앱이 앞에 있어도 일을 계속하게 붙잡고, 알림에서 멈출 수 있게 한다. */
public class WorkService extends Service {
    private static final String STOP = "app.mallo.STOP", CH = "work";
    private static boolean on;
    private static final Runnable[] off = new Runnable[1];

    /** 두뇌의 상태가 바뀔 때마다 불린다 */
    static void state(Core c, String s) {
        if (off[0] != null) { c.main.removeCallbacks(off[0]); off[0] = null; }
        if (s.equals("idle")) { off[0] = new Runnable() { @Override public void run() {
            if (c.talking()) { c.main.postDelayed(this, 2500); return; } // 결과를 말하는 동안에는 붙잡아 둔다
            if (on) c.app.stopService(new Intent(c.app, WorkService.class)); on = false; off[0] = null;
        } }; c.main.postDelayed(off[0], 2500); return; }
        if (on) return;
        try { c.app.startForegroundService(new Intent(c.app, WorkService.class)); on = true; } catch (Exception e) { Core.log("service " + e.getClass().getSimpleName()); }
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        if (i != null && STOP.equals(i.getAction())) { Core c = App.coreIfAlive(); if (c != null) c.stopAll(); return START_NOT_STICKY; }
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CH, getString(R.string.channel), NotificationManager.IMPORTANCE_LOW));
        int im = PendingIntent.FLAG_IMMUTABLE;
        Notification n = new Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(getString(R.string.working)).setOngoing(true)
                .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), im))
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_note), getString(R.string.stop), PendingIntent.getService(this, 1, new Intent(this, WorkService.class).setAction(STOP), im)).build()).build();
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (!(mic && hold(n, true)) && !hold(n, false)) { stopSelf(); on = false; }
        return START_NOT_STICKY;
    }
    /** 뒤에서 시작할 때는 마이크 종류가 거절될 수 있어, 그때는 말하기 종류로만 붙잡는다 */
    private boolean hold(Notification n, boolean mic) {
        try {
            if (Build.VERSION.SDK_INT >= 30) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK | (mic ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0)); else startForeground(1, n);
            return true;
        } catch (Exception e) { Core.log("fg " + e.getClass().getSimpleName()); return false; }
    }
    @Override public void onDestroy() { on = false; super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
