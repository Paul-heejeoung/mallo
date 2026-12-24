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

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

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
    private String engine;     // 쓰고 있는 음성 엔진. null 이면 휴대폰에서 고른 것
    private String who = "";   // 고르신 목소리, '엔진|이름'. 비면 기본
    private int turn;

    Voice(Core c) {
        core = c; am = c.app.getSystemService(AudioManager.class);
        open(null);
        lastRoute = route().toString();
        am.registerAudioDeviceCallback(new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] d) { changed(false); }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] d) { changed(false); }
        }, c.main);
        BroadcastReceiver noisy = new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { changed(true); } };
        IntentFilter f = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) c.app.registerReceiver(noisy, f, Context.RECEIVER_NOT_EXPORTED); else c.app.registerReceiver(noisy, f);
    }
    // ── 목소리 고르기 ──
    private void open(String e) {
        int my = ++turn; TextToSpeech old = tts; engine = e; state = 0;
        if (old != null) { old.stop(); for (String id : waiting.keySet().toArray(new String[0])) end(id); old.shutdown(); }
        TextToSpeech.OnInitListener on = s -> core.main.post(() -> { if (my == turn) init(s); });
        tts = e == null ? new TextToSpeech(core.app, on) : new TextToSpeech(core.app, on, e);
    }
    private void use(String id) {
        if (id.equals(who)) return;
        who = id; int k = id.indexOf('|'); String e = k < 0 ? null : id.substring(0, k);
        if (e != null && e.equals(tts.getDefaultEngine())) e = null;
        if (!Objects.equals(e, engine)) open(e); else if (state != 0) dress();
    }
    /** 한국말로 맞추고, 고르신 목소리가 있으면 그것을 입힌다. 지워진 목소리면 기본으로 말한다 */
    private void dress() {
        state = tts.setLanguage(Locale.KOREA) >= TextToSpeech.LANG_AVAILABLE ? 1 : -1;
        String name = who.substring(who.indexOf('|') + 1);
        if (!name.isEmpty()) for (android.speech.tts.Voice v : korean(tts)) if (v.getName().equals(name)) { if (tts.setVoice(v) == TextToSpeech.SUCCESS) state = 1; break; }
    }
    /** 휴대폰 안에서 말하는 한국말 목소리만. 글을 인터넷으로 보내는 목소리는 개인정보가 새어 나가므로 뺀다 */
    private static List<android.speech.tts.Voice> korean(TextToSpeech t) {
        List<android.speech.tts.Voice> out = new ArrayList<>();
        try {
            for (android.speech.tts.Voice v : t.getVoices()) {
                if (!v.getLocale().getLanguage().startsWith("ko") || v.isNetworkConnectionRequired() || v.getName().endsWith("-language")) continue;
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                out.add(v);
            }
        } catch (RuntimeException e) { Core.log("voices " + e); } // 목소리 목록을 주지 않는 엔진이 있다
        out.sort((a, b) -> a.getName().compareTo(b.getName()));
        return out;
    }
    /** 휴대폰에 깔린 엔진(삼성, 구글 등)마다 물어 한 목록으로 모은다 */
    void voices(Core.Reply re) {
        if (state == 0) { early.add(() -> voices(re)); return; }
        Map<String, List<android.speech.tts.Voice>> found = new LinkedHashMap<>(); Map<String, String> names = new HashMap<>();
        String main = tts.getDefaultEngine(), now = engine == null ? main : engine;
        List<TextToSpeech.EngineInfo> all = new ArrayList<>(tts.getEngines());
        all.sort((a, b) -> Boolean.compare(b.name.equals(main), a.name.equals(main)));
        int[] left = {all.size()}; boolean[] sent = {false}; List<TextToSpeech> open = new ArrayList<>();
        Runnable done = () -> { if (sent[0]) return; sent[0] = true; for (TextToSpeech t : open) t.shutdown(); re.ok(list(found, names)); };
        for (TextToSpeech.EngineInfo e : all) { found.put(e.name, new ArrayList<>()); names.put(e.name, e.name.equals("com.samsung.SMT") ? "삼성" : e.name.equals("com.google.android.tts") ? "구글" : e.label); }
        for (TextToSpeech.EngineInfo e : all) {
            if (e.name.equals(now)) { found.get(e.name).addAll(korean(tts)); left[0]--; continue; }
            TextToSpeech[] t = {null};
            t[0] = new TextToSpeech(core.app, s -> core.main.post(() -> { if (sent[0]) return; if (s == TextToSpeech.SUCCESS) found.get(e.name).addAll(korean(t[0])); if (--left[0] == 0) done.run(); }), e.name);
            open.add(t[0]);
        }
        if (left[0] == 0) done.run(); else core.main.postDelayed(done, 5000);
    }
    private static JSONArray list(Map<String, List<android.speech.tts.Voice>> found, Map<String, String> names) {
        JSONArray out = new JSONArray(); int makers = 0; for (List<?> l : found.values()) if (!l.isEmpty()) makers++;
        for (String e : found.keySet()) { int i = 0; for (android.speech.tts.Voice v : found.get(e)) try { out.put(new JSONObject().put("id", e + "|" + v.getName()).put("name", (makers > 1 ? names.get(e) + " " : "") + "목소리 " + (++i))); } catch (JSONException x) { throw new IllegalStateException(x); } }
        return out;
    }

    private void init(int s) {
        if (s == TextToSpeech.SUCCESS) {
            tts.setAudioAttributes(attr);
            dress();
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { end(id); }
                @Override public void onError(String id) { end(id); }
                @Override public void onStop(String id, boolean i) { end(id); }
            });
        } else if (engine != null) { open(null); return; } // 고르신 엔진이 지워졌다
        else state = -1;
        Core.log("tts " + state);
        while (!early.isEmpty()) early.poll().run();
    }
    private void end(String id) { core.main.post(() -> { Core.Reply r = waiting.remove(id); if (r != null) r.ok("done"); if (waiting.isEmpty()) am.abandonAudioFocusRequest(focus); }); }

    void speak(String text, float rate, float volume, String voice, Core.Reply re) {
        use(voice);
        if (state == 0) { early.add(() -> speak(text, rate, volume, voice, re)); return; }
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
