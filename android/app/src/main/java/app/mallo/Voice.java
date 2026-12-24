package app.mallo;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** 말하기와 소리가 나가는 곳. 화면 스레드에서만 부른다. */
final class Voice {
    private final Core core;
    private final AudioManager am;
    private final AudioAttributes attr = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    private final AudioFocusRequest focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attr).build();
    private final Map<String, Core.Reply> waiting = new HashMap<>();
    private final ArrayDeque<Runnable> early = new ArrayDeque<>();
    private TextToSpeech tts;
    private int state; // 0 준비 중, 1 됨, -1 안 됨
    private int n;
    private String lastRoute = "";

    Voice(Core c) {
        core = c; am = c.app.getSystemService(AudioManager.class);
        tts = new TextToSpeech(c.app, s -> c.main.post(() -> init(s)));
        lastRoute = route().toString();
        am.registerAudioDeviceCallback(new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { changed(false); }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { changed(false); }
        }, c.main);
        BroadcastReceiver noisy = new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { changed(true); } };
        IntentFilter f = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) c.app.registerReceiver(noisy, f, Context.RECEIVER_NOT_EXPORTED); else c.app.registerReceiver(noisy, f);
    }
    private void init(int s) {
        if (s == TextToSpeech.SUCCESS) {
            tts.setAudioAttributes(attr);
            int l = tts.setLanguage(Locale.KOREA);
            state = l >= TextToSpeech.LANG_AVAILABLE ? 1 : -1;
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { end(id); }
                @Override public void onError(String id) { end(id); }
                @Override public void onStop(String id, boolean i) { end(id); }
            });
        } else state = -1;
        Core.log("tts " + state);
        while (!early.isEmpty()) early.poll().run();
    }
    private void end(String id) { core.main.post(() -> { Core.Reply r = waiting.remove(id); if (r != null) r.ok("done"); if (waiting.isEmpty()) am.abandonAudioFocusRequest(focus); }); }

    void speak(String text, float rate, float volume, Core.Reply re) {
        if (state == 0) { early.add(() -> speak(text, rate, volume, re)); return; }
        if (state < 0) { re.ok("no-voice"); return; }
        String id = "m" + (++n);
        waiting.put(id, re);
        Bundle b = new Bundle(); b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
        tts.setSpeechRate(rate);
        am.requestAudioFocus(focus);
        if (tts.speak(text, TextToSpeech.QUEUE_ADD, b, id) != TextToSpeech.SUCCESS) { end(id); return; }
        // 음성 엔진이 끝났다고 알려 주지 않아도 멈춰 서지 않게
        core.main.postDelayed(() -> { if (waiting.containsKey(id)) end(id); }, 6000 + (long) (text.length() * 450 / rate));
    }
    boolean busy() { return !waiting.isEmpty(); }
    /** 아직 못 한 말도 함께 버린다 */
    void stop() {
        if (state == 0 && !early.isEmpty()) { Runnable[] r = early.toArray(new Runnable[0]); early.clear(); state = -1; for (Runnable x : r) x.run(); state = 0; }
        if (tts != null) tts.stop();
        for (String id : waiting.keySet().toArray(new String[0])) end(id);
    }

    // ── 이어폰 ──
    private static final List<Integer> BT = Arrays.asList(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, 26 /* BLE_HEADSET */, AudioDeviceInfo.TYPE_HEARING_AID);
    private static final List<Integer> WIRE = Arrays.asList(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET);

    JSONObject route() { return route(false); }
    private JSONObject route(boolean unplugged) {
        boolean ear = false; String name = "스피커";
        if (!unplugged) {
            List<AudioDeviceInfo> out = Build.VERSION.SDK_INT >= 33 ? am.getAudioDevicesForAttributes(attr) : Arrays.asList(am.getDevices(AudioManager.GET_DEVICES_OUTPUTS));
            for (AudioDeviceInfo d : out) {
                if (WIRE.contains(d.getType())) { ear = true; name = d.getType() == AudioDeviceInfo.TYPE_USB_HEADSET ? "유에스비 이어폰" : "유선 이어폰"; break; }
                if (BT.contains(d.getType())) {
                    String p = String.valueOf(d.getProductName());
                    // 블루투스 스피커와 자동차는 이어폰이 아니다
                    ear = !p.toLowerCase(Locale.ROOT).matches(".*(speaker|스피커|soundbar|사운드바|car|자동차|현대|기아|genesis|boom|homepod|echo|flip|charge|xtreme).*");
                    name = p; break;
                }
            }
        }
        try { return new JSONObject().put("headphones", ear).put("name", name); } catch (JSONException e) { return new JSONObject(); }
    }
    private void changed(boolean unplugged) {
        JSONObject r = route(unplugged);
        if (r.toString().equals(lastRoute)) return;
        lastRoute = r.toString();
        if (!r.optBoolean("headphones")) {
            // 소리부터 끊고, 두뇌가 다음 문장을 시작하기 전에 먼저 알린다
            if (tts != null) tts.stop();
            core.route(r);
            stop();
        } else core.route(r);
    }
}
