package app.mallo;

import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.view.KeyEvent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Map;

/** 따로 허락받지 않고도 휴대폰이 바로 할 수 있는 일: 다른 앱의 소리 멈추기, 손전등, 진동과 벨소리, 꼭 맞는 설정 화면, 통화 기록. 하고 나서 정말 그렇게 되었는지 다시 보고 알려 준다. */
final class Direct {
    private static final Map<String, String> PAGE = Map.ofEntries(
            Map.entry("notify", "android.settings.NOTIFICATION_SETTINGS"), Map.entry("voice", "com.android.settings.TTS_SETTINGS"), Map.entry("wifi", Settings.ACTION_WIFI_SETTINGS), Map.entry("bluetooth", Settings.ACTION_BLUETOOTH_SETTINGS), Map.entry("data", "android.settings.DATA_USAGE_SETTINGS"), Map.entry("network", Settings.ACTION_WIRELESS_SETTINGS),
            Map.entry("airplane", Settings.ACTION_AIRPLANE_MODE_SETTINGS), Map.entry("display", Settings.ACTION_DISPLAY_SETTINGS), Map.entry("sound", Settings.ACTION_SOUND_SETTINGS), Map.entry("access", Settings.ACTION_ACCESSIBILITY_SETTINGS),
            Map.entry("location", Settings.ACTION_LOCATION_SOURCE_SETTINGS), Map.entry("dnd", "android.settings.ZEN_MODE_SETTINGS"), Map.entry("battery", Settings.ACTION_BATTERY_SAVER_SETTINGS), Map.entry("security", Settings.ACTION_SECURITY_SETTINGS));
    private final Core core;
    private final AudioManager am;
    private long heard; // 마이크를 켤 때 다른 앱의 소리가 나고 있던 때. 듣는 동안에는 그 소리가 잠깐 멈춰 있을 수 있다

    Direct(Core c) { core = c; am = c.app.getSystemService(AudioManager.class); }

    void listening(boolean own) { if (music(own)) heard = SystemClock.uptimeMillis(); }

    /** 말로가 아닌 앱이 음악이나 영상을 틀고 있는지. 말로의 신호음 장치가 켜져 있으면(own) 그것도 하나로 잡히므로 뺀다. 그래서 휴대폰의 "음악이 나는 중"은 쓰지 않는다 */
    private boolean music(boolean own) {
        int n = 0; for (AudioPlaybackConfiguration p : am.getActivePlaybackConfigurations()) { int u = p.getAudioAttributes().getUsage(); if (u == AudioAttributes.USAGE_MEDIA || u == AudioAttributes.USAGE_GAME || u == AudioAttributes.USAGE_UNKNOWN) n++; }
        return n > (own ? 1 : 0);
    }

    void call(String name, JSONArray a, Core.Reply re) throws Exception {
        switch (name) {
            case "media" -> media(a.getString(0), a.getBoolean(1), re);
            case "torch" -> re.ok(torch(a.getBoolean(0)));
            case "ring" -> re.ok(ring());
            case "mode" -> { boolean loud = a.getString(0).equals("normal"); quietly(() -> { am.setRingerMode(loud ? AudioManager.RINGER_MODE_NORMAL : AudioManager.RINGER_MODE_VIBRATE); if (loud && am.getStreamVolume(AudioManager.STREAM_RING) == 0) am.setStreamVolume(AudioManager.STREAM_RING, am.getStreamMaxVolume(AudioManager.STREAM_RING) / 2, 0); }); re.ok(ring()); }
            // 바꾼 크기가 어느 정도인지 들으실 수 있게 소리를 한 번 낸다
            case "louder" -> { int s = a.getString(0).equals("ring") ? AudioManager.STREAM_RING : a.getString(0).equals("notice") ? AudioManager.STREAM_NOTIFICATION : AudioManager.STREAM_MUSIC, d = a.getInt(1) > 0 ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER; int was = am.getStreamVolume(s);
                quietly(() -> { if (d == AudioManager.ADJUST_RAISE || am.getStreamVolume(s) > 2) am.adjustStreamVolume(s, d, 0); if (d == AudioManager.ADJUST_RAISE || am.getStreamVolume(s) > 1) am.adjustStreamVolume(s, d, s == AudioManager.STREAM_MUSIC ? 0 : AudioManager.FLAG_PLAY_SOUND); });
                re.ok(ring().put("was", was).put("now", am.getStreamVolume(s)).put("top", am.getStreamMaxVolume(s))); }
            case "setting" -> re.ok(setting(a.getString(0), a.isNull(1) ? null : a.getString(1)));
            case "app" -> { Apps.One o = Apps.find(core.app, a.getString(0)); re.ok(o == null ? null : o.name()); }
            case "calls" -> re.ok(calls());
            default -> re.fail("없는 기능: " + name);
        }
    }
    /** 방해 금지를 건드리게 되는 것은 따로 허락이 있어야 한다. 안 되면 그대로 두고, 바뀌었는지는 ring()으로 본다 */
    private void quietly(Runnable r) { try { r.run(); } catch (SecurityException e) { Core.log("ringer " + e.getClass().getSimpleName()); } }

    /** 다른 앱의 노래. 알림을 읽는 권한이 있는 전체판은 그 앱에 바로 말하고, 없으면 이어폰의 재생 버튼을 누른 것처럼 한다(마지막으로 소리를 낸 앱이 받는다) */
    private void media(String what, boolean own, Core.Reply re) {
        boolean on = music(own) || heard > 0 && SystemClock.uptimeMillis() - heard < 60000; heard = 0; long look = what.equals("pause") ? 800 : 1800; MediaController m = Letters.song(core.app);
        if (m != null) {
            boolean was = on || playing(m); MediaController.TransportControls t = m.getTransportControls(); switch (what) { case "pause" -> t.pause(); case "play" -> t.play(); case "next" -> t.skipToNext(); default -> t.skipToPrevious(); }
            core.main.postDelayed(() -> { MediaMetadata d = m.getMetadata(); CharSequence n = d == null ? null : d.getDescription().getTitle(); done(re, was, music(own) || playing(m), true, n); }, look); return;
        }
        int k = switch (what) { case "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE; case "play" -> KeyEvent.KEYCODE_MEDIA_PLAY; case "next" -> KeyEvent.KEYCODE_MEDIA_NEXT; default -> KeyEvent.KEYCODE_MEDIA_PREVIOUS; };
        core.main.post(() -> core.reader.aside(true));
        core.main.postDelayed(() -> { am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k)); am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k)); }, 350);
        core.main.postDelayed(() -> {
            if (!what.equals("pause") || !music(own)) { core.reader.aside(false); done(re, on, music(own), false, null); return; }
            // 재생 버튼을 모르는 앱도 다른 앱이 소리를 가져가면 스스로 멈춘다
            AudioFocusRequest f = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build()).build(); am.requestAudioFocus(f);
            core.main.postDelayed(() -> { am.abandonAudioFocusRequest(f); core.reader.aside(false); done(re, on, music(own), false, null); }, 700);
        }, 350 + look);
    }
    private static boolean playing(MediaController m) { PlaybackState s = m.getPlaybackState(); return s != null && (s.getState() == PlaybackState.STATE_PLAYING || s.getState() == PlaybackState.STATE_BUFFERING); }
    /** again: 멈춘 것을 다시 틀 수 있는지. 말로가 이어폰 버튼을 받는 동안 휴대폰은 멈춰 있는 앱을 잊어서, 알림을 읽는 권한이 없으면 다시 틀지 못한다 */
    private static void done(Core.Reply re, boolean was, boolean now, boolean again, CharSequence title) { try { re.ok(new JSONObject().put("was", was).put("now", now).put("again", again).put("title", title == null ? JSONObject.NULL : title.toString())); } catch (org.json.JSONException e) { re.fail("소리를 확인하지 못했습니다."); } }

    /** 통화 기록 화면. 그 화면을 바로 열어 주지 않는 전화 앱도 있어(구글 전화), 그때는 전화 앱의 첫 화면을 연다 */
    private boolean calls() {
        PackageManager pm = core.app.getPackageManager(); TelecomManager t = core.app.getSystemService(TelecomManager.class); String p = t == null ? null : t.getDefaultDialerPackage(); if (p == null) return core.outside.go(new Intent(Intent.ACTION_DIAL));
        Intent log = new Intent(Intent.ACTION_VIEW).setType("vnd.android.cursor.dir/calls").setPackage(p), home = pm.getLaunchIntentForPackage(p);
        return pm.resolveActivity(log, 0) != null && core.outside.go(log) || core.outside.go(home != null ? home : new Intent(Intent.ACTION_DIAL));
    }

    /** 카메라를 켜지 않고 불빛만 켠다. 불빛이 없는 기기면 null, 다른 앱이 카메라를 쓰고 있으면 false */
    private Object torch(boolean on) {
        try {
            CameraManager m = core.app.getSystemService(CameraManager.class); String id = null;
            for (String x : m.getCameraIdList()) { CameraCharacteristics c = m.getCameraCharacteristics(x); if (id == null && Boolean.TRUE.equals(c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE)) && Integer.valueOf(CameraCharacteristics.LENS_FACING_BACK).equals(c.get(CameraCharacteristics.LENS_FACING))) id = x; }
            if (id == null) return null;
            m.setTorchMode(id, on); return true;
        } catch (Exception e) { Core.log("torch " + e.getClass().getSimpleName()); return false; }
    }

    private JSONObject ring() throws org.json.JSONException {
        int m = am.getRingerMode(), f = core.app.getSystemService(NotificationManager.class).getCurrentInterruptionFilter();
        return new JSONObject().put("mode", m == AudioManager.RINGER_MODE_NORMAL ? "normal" : m == AudioManager.RINGER_MODE_VIBRATE ? "vibrate" : "silent").put("vol", am.getStreamVolume(AudioManager.STREAM_RING)).put("max", am.getStreamMaxVolume(AudioManager.STREAM_RING))
                .put("quiet", f == NotificationManager.INTERRUPTION_FILTER_PRIORITY || f == NotificationManager.INTERRUPTION_FILTER_ALARMS || f == NotificationManager.INTERRUPTION_FILTER_NONE);
    }

    /** 말씀하신 것이 있는 설정 화면. 휴대폰마다 없는 화면도 있어, 없으면 설정의 첫 화면을 연다. 연 화면의 이름이나 앱 이름, 못 열었으면 null */
    private String setting(String page, String app) {
        if (page.equals("notify") && app != null) { Apps.One o = Apps.find(core.app, app); return o != null && core.outside.go(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, o.pkg())) ? o.name() : null; }
        String p = PAGE.get(page); if (p != null && core.outside.go(new Intent(p))) return page;
        return core.outside.go(new Intent(Settings.ACTION_SETTINGS)) ? "home" : null;
    }
}
