package app.mallo.fakechat;

import android.app.*;
import android.content.*;
import android.os.Bundle;
import android.util.Log;

/** 시험이 시키면 메시지 알림을 띄우고, 답장이 오면 적는다. */
public class Post extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if ("fake.REPLY".equals(i.getAction())) { Bundle b = RemoteInput.getResultsFromIntent(i); Log.i("fakechat", "REPLY " + i.getStringExtra("who") + " = " + (b == null ? null : b.getCharSequence("reply"))); return; }
        String who = i.getStringExtra("who"), text = i.getStringExtra("text"), room = i.getStringExtra("room"); String name = room == null ? who : room;
        nm.createNotificationChannel(new NotificationChannel("m", "메시지", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent p = PendingIntent.getBroadcast(c, name.hashCode(), new Intent("fake.REPLY").setClass(c, Post.class).putExtra("who", name), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
        Notification.Action a = new Notification.Action.Builder(null, "답장", p).addRemoteInput(new RemoteInput.Builder("reply").setLabel("답장").build()).build();
        Notification.Builder n = new Notification.Builder(c, "m").setSmallIcon(android.R.drawable.sym_action_chat).setCategory(Notification.CATEGORY_MESSAGE); if (!i.getBooleanExtra("biz", false)) n.addAction(a); // 은행이나 가게의 알림톡에는 답장이 없다
        if (i.getBooleanExtra("old", false)) { n.setContentTitle(who).setContentText(text); if (room != null) n.setSubText(room); }
        else { Notification.MessagingStyle s = new Notification.MessagingStyle(new Person.Builder().setName("나").build()); if (room != null) s.setConversationTitle(room).setGroupConversation(true); s.addMessage(text, System.currentTimeMillis(), new Person.Builder().setName(who).build()); n.setStyle(s); }
        nm.notify(name.hashCode(), n.build());
    }
}
