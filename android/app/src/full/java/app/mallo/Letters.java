package app.mallo;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 카카오톡과 문자 알림을 받아 두었다가, 시키면 읽고 답장한다. 내용은 메모리에만 두고 어디에도 저장하지 않는다. */
public class Letters extends NotificationListenerService {
    static volatile Letters self;
    private record Line(String from, String text, long time) { }
    private static final class Talk { String id, app, kind, who, key; boolean group, fresh, veiled; Notification.Action reply; PendingIntent open; final List<Line> lines = new ArrayList<>(); }
    private static final Map<String, Talk> talks = new LinkedHashMap<>();

    @Override public void onListenerConnected() {
        self = this;
        try { for (StatusBarNotification n : getActiveNotifications()) take(n); } catch (Exception e) { Core.log(e.getClass().getSimpleName()); }
    }
    @Override public void onListenerDisconnected() { self = null; synchronized (talks) { talks.clear(); } }
    @Override public void onDestroy() { self = null; super.onDestroy(); }
    @Override public void onNotificationPosted(StatusBarNotification n) { try { take(n); } catch (Exception e) { Core.log(e.getClass().getSimpleName()); } }
    @Override public void onNotificationRemoved(StatusBarNotification n) { synchronized (talks) { for (Talk t : talks.values()) if (n.getKey().equals(t.key)) t.fresh = false; } }

    /** 노래를 틀고 있는 앱, 없으면 가장 최근에 틀었던 앱. 알림을 읽는 권한이 있을 때만 알 수 있다 */
    static MediaController song(Context c) {
        if (self == null) return null; MediaController last = null;
        try {
            for (MediaController m : c.getSystemService(MediaSessionManager.class).getActiveSessions(new ComponentName(c, Letters.class))) {
                PlaybackState s = m.getPlaybackState(); if (s == null || m.getPackageName().equals(c.getPackageName())) continue;
                if (s.getState() == PlaybackState.STATE_PLAYING || s.getState() == PlaybackState.STATE_BUFFERING) return m;
                if (last == null && (s.getState() == PlaybackState.STATE_PAUSED || s.getState() == PlaybackState.STATE_STOPPED)) last = m;
            }
        } catch (SecurityException e) { Core.log("song " + e.getClass().getSimpleName()); }
        return last;
    }

    private static String kind(String p) {
        if (p.equals("com.kakao.talk")) return "kakao";
        if (p.contains("messaging") || p.equals("com.android.mms") || p.equals("com.skt.prod.dialer")) return "sms";
        return null;
    }
    private static String s(CharSequence c) { return c == null ? "" : c.toString().replaceAll("[\\s\\u200b\\ufffc]+", " ").trim(); }

    /** 안드로이드 15부터는 인증번호 같은 것이 들었다고 보이면, 휴대폰이 보낸 분과 내용을 지우고 이 한마디만 넘겨준다. 대표번호(1588…)로 온 문자도 번호가 인증번호처럼 보여서 자주 지워진다 */
    private static String veil() { try { android.content.res.Resources r = android.content.res.Resources.getSystem(); int id = r.getIdentifier("redacted_notification_message", "string", "android"); return id == 0 ? "" : s(r.getString(id)); } catch (Exception e) { return ""; } }
    private static boolean veiled(Parcelable[] ms, String title, String text) {
        if (Build.VERSION.SDK_INT < 35) return false; String v = veil(); if (!v.isEmpty() && v.equals(text)) return true;
        if (ms == null || ms.length != 1 || !(ms[0] instanceof Bundle b)) return false;
        return !v.isEmpty() && v.equals(s(b.getCharSequence("text"))) || title.isEmpty() && s(b.getCharSequence("sender")).isEmpty();
    }

    private void take(StatusBarNotification sbn) {
        String kind = kind(sbn.getPackageName()); if (kind == null) return;
        Notification n = sbn.getNotification(); Bundle x = n.extras; if (x == null) return;
        if ((n.flags & (Notification.FLAG_ONGOING_EVENT | Notification.FLAG_FOREGROUND_SERVICE)) != 0) return;
        String title = s(x.getCharSequence(Notification.EXTRA_TITLE)), text = s(x.getCharSequence(Notification.EXTRA_BIG_TEXT)), room = s(x.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE));
        if (text.isEmpty()) text = s(x.getCharSequence(Notification.EXTRA_TEXT));
        String sub = s(x.getCharSequence(Notification.EXTRA_SUB_TEXT));
        Notification.Action reply = reply(n);
        Parcelable[] ms = x.getParcelableArray(Notification.EXTRA_MESSAGES);
        boolean summary = (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0;
        // 여러 알림을 묶은 "안 읽은 메시지 3개"는 내용이 아니다
        if (ms == null && (summary || reply == null && !Notification.CATEGORY_MESSAGE.equals(n.category))) return;
        if (veiled(ms, title, text)) {
            String id = sbn.getPackageName() + "|" + (sbn.getTag() == null ? "" : sbn.getTag()) + "|"; Talk t = new Talk(); t.id = id; t.kind = kind; t.app = kind.equals("kakao") ? "카카오톡" : "문자"; t.who = ""; t.key = sbn.getKey(); t.fresh = t.veiled = true; t.open = n.contentIntent; t.lines.add(new Line("", "", sbn.getPostTime()));
            synchronized (talks) { talks.remove(id); talks.put(id, t); } return;
        }
        List<Line> got = new ArrayList<>(); String one = null; boolean many = false;
        if (ms != null) for (Parcelable p : ms) if (p instanceof Bundle b) {
            String from = s(b.getCharSequence("sender"));
            if (from.isEmpty() && Build.VERSION.SDK_INT >= 28 && b.getParcelable("sender_person") instanceof android.app.Person who) from = s(who.getName());
            String body = s(b.getCharSequence("text")); if (body.isEmpty()) body = b.getString("type") != null ? "사진이나 파일" : ""; if (body.isEmpty()) continue;
            if (!from.isEmpty()) { if (one != null && !one.equals(from)) many = true; one = from; }
            got.add(new Line(from.isEmpty() ? "나" : from, body, b.getLong("time", sbn.getPostTime())));
        }
        boolean group = x.getBoolean("android.isGroupConversation", false) || many;
        // 예전 방식의 카카오톡 단체방: 제목은 보낸 사람, 작은 글은 방 이름
        if (room.isEmpty() && kind.equals("kakao") && !sub.isEmpty() && !sub.equals(title) && !sub.matches(".*\\d+.*(메시지|개).*")) { room = sub; group = true; }
        String who = !room.isEmpty() ? room : ms != null && !group && one != null ? one : title; if (who.isEmpty()) return;
        if (got.isEmpty()) { if (text.isEmpty()) return; got.add(new Line(title.isEmpty() ? who : title, text, sbn.getPostTime())); }
        String id = sbn.getPackageName() + "|" + (sbn.getTag() == null ? "" : sbn.getTag()) + "|" + who;
        synchronized (talks) {
            Talk t = talks.remove(id); if (t == null) t = new Talk();
            t.id = id; t.kind = kind; t.who = who; t.group = group; t.key = sbn.getKey(); t.fresh = true; t.open = n.contentIntent; if (reply != null) t.reply = reply;
            t.app = kind.equals("kakao") ? "카카오톡" : "문자";
            for (Line l : got) { boolean had = false; for (Line o : t.lines) if (o.text.equals(l.text) && (ms == null ? l.time == o.time : Math.abs(o.time - l.time) < 1500)) { had = true; break; } if (!had) t.lines.add(l); }
            t.lines.sort((a, b) -> Long.compare(a.time, b.time)); while (t.lines.size() > 30) t.lines.remove(0);
            talks.put(id, t); while (talks.size() > 40) talks.remove(talks.keySet().iterator().next());
        }
    }
    private static Notification.Action pick(Iterable<Notification.Action> l) {
        for (Notification.Action a : l) if (a != null && a.actionIntent != null && a.getRemoteInputs() != null) for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) return a;
        return null;
    }
    private static Notification.Action reply(Notification n) {
        Notification.Action a = n.actions == null ? null : pick(java.util.Arrays.asList(n.actions));
        return a != null ? a : pick(new Notification.WearableExtender(n).getActions());
    }

    /** 가장 새로운 대화부터 */
    static JSONArray list() throws Exception {
        JSONArray out = new JSONArray(); List<Talk> l; 
        synchronized (talks) {
            l = new ArrayList<>(talks.values()); l.removeIf(t -> t.lines.isEmpty()); l.sort((a, b) -> Long.compare(b.lines.get(b.lines.size() - 1).time, a.lines.get(a.lines.size() - 1).time));
            for (Talk t : l) {
                JSONArray it = new JSONArray(); for (Line x : t.lines) it.put(new JSONObject().put("from", x.from).put("text", x.text).put("time", x.time));
                out.put(new JSONObject().put("id", t.id).put("app", t.app).put("kind", t.kind).put("who", t.who).put("group", t.group).put("fresh", t.fresh).put("canReply", t.reply != null).put("veiled", t.veiled).put("items", it));
            }
        }
        return out;
    }
    static void reply(Context c, String id, String text, Core.Reply re) {
        Notification.Action a; synchronized (talks) { Talk t = talks.get(id); a = t == null ? null : t.reply; }
        if (a == null) { re.fail("답장할 수 없는 대화"); return; }
        Intent i = new Intent(); Bundle b = new Bundle();
        for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) b.putCharSequence(r.getResultKey(), text);
        RemoteInput.addResultsToIntent(a.getRemoteInputs(), i, b);
        if (Build.VERSION.SDK_INT >= 28) RemoteInput.setResultsSource(i, RemoteInput.SOURCE_FREE_FORM_INPUT);
        try {
            a.actionIntent.send(c, 0, i, (p, in, code, data, ex) -> re.ok(true), App.core().main);
            App.core().main.postDelayed(() -> re.ok(true), 4000);
            synchronized (talks) { Talk t = talks.get(id); if (t != null) t.lines.add(new Line("나", text, System.currentTimeMillis())); }
        } catch (PendingIntent.CanceledException e) { synchronized (talks) { Talk t = talks.get(id); if (t != null) t.reply = null; } re.fail("답장할 수 없는 대화"); }
    }
    /** 알림을 누른 것처럼 그 대화를 연다. 못 열었으면 거짓 */
    static void open(Core core, String id, Core.Reply re) {
        PendingIntent p; synchronized (talks) { Talk t = talks.get(id); p = t == null ? null : t.open; }
        if (p == null) { re.ok(false); return; }
        try {
            Bundle o = Build.VERSION.SDK_INT < 34 ? null : android.app.ActivityOptions.makeBasic().setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle();
            p.send(core.app, 0, null, null, null, null, o); re.ok(true);
        } catch (PendingIntent.CanceledException e) { re.ok(false); }
    }
    static void openSettings(Core core) {
        ComponentName me = new ComponentName(core.app, Letters.class);
        if (Build.VERSION.SDK_INT >= 30) try { core.start(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, me.flattenToString())); return; } catch (Exception e) { /* 아래의 목록 화면으로 */ }
        core.start(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }
}
