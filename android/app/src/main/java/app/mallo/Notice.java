package app.mallo;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.PowerManager;

/** 말로를 보고 계시지 않을 때 결과나 물음이 있다고 알린다. 내용은 개인정보일 수 있어 싣지 않는다. */
final class Notice {
    private static final String CH = "result";
    private static final int ID = 2;

    static boolean allowed(Core c) { return c.app.getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    /** 말로 화면이나 떠 있는 판을 쓰고 계시면 알리지 않는다. 답이 이미 그 자리에 있다 */
    static boolean show(Core c, boolean ask) {
        boolean using = c.app.getSystemService(PowerManager.class).isInteractive() && !c.app.getSystemService(KeyguardManager.class).isKeyguardLocked();
        if (using && (c.visible || Hands.panelUp()) || !allowed(c)) return false;
        NotificationManager nm = c.app.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CH, c.app.getString(R.string.notice), NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true); ch.setVibrationPattern(new long[]{0, 120, 120, 120}); nm.createNotificationChannel(ch);
        PendingIntent open = PendingIntent.getActivity(c.app, 200002, new Intent(c.app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        nm.notify(ID, new Notification.Builder(c.app, CH).setSmallIcon(R.drawable.ic_note).setContentTitle(c.app.getString(ask ? R.string.notice_ask : R.string.notice_done))
                .setStyle(new Notification.BigTextStyle()).setVisibility(Notification.VISIBILITY_PUBLIC).setAutoCancel(true).setContentIntent(open).build());
        return true;
    }
    static void clear(Core c) { c.app.getSystemService(NotificationManager.class).cancel(ID); }
}
