package app.mallo;

import android.Manifest;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognitionService;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import org.json.JSONObject;

import java.util.ArrayList;

/** 듣기. 기기 안에서 알아들을 수 있으면 그쪽을 먼저 쓴다. */
final class Ears {
    private final Core core;
    private SpeechRecognizer rec;
    private Core.Reply now;
    private boolean localBroken;

    Ears(Core c) { core = c; }

    void listen(Core.Reply re) {
        stop();
        Runnable go = () -> {
            if (!core.has(Manifest.permission.RECORD_AUDIO)) { err(re, "permission"); return; }
            begin(re, null);
        };
        if (Build.VERSION.SDK_INT >= 33 && core.peek == null) core.ask(go, Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS); else core.ask(go, Manifest.permission.RECORD_AUDIO);
    }
    /** 휴대폰의 기본 받아쓰기. 비었거나 말로 것이면 null */
    private static ComponentName usual(Context c) {
        String s = Settings.Secure.getString(c.getContentResolver(), "voice_recognition_service"); ComponentName n = s == null || s.isEmpty() ? null : ComponentName.unflattenFromString(s);
        return n == null || n.getPackageName().equals(c.getPackageName()) ? null : n;
    }
    /** 깔려 있는 다른 앱의 받아쓰기 하나. not 은 이미 안 되는 것을 본 것. 구글 것을 먼저 쓰고, 기기 안에서만 도는 것은 우리말이 없을 때가 많아 맨 뒤에 둔다 */
    static ComponentName other(Context c, ComponentName not) {
        ComponentName best = null; int top = -1;
        for (ResolveInfo r : c.getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0)) {
            ComponentName n = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name); String p = n.getPackageName();
            if (p.equals(c.getPackageName()) || n.equals(not) || !r.serviceInfo.exported) continue;
            int s = p.equals("com.google.android.googlequicksearchbox") ? 4 : p.equals("com.google.android.tts") ? 3 : p.equals("com.google.android.as") ? 0 : (r.serviceInfo.applicationInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0 ? 2 : 1;
            if (s > top) { top = s; best = n; }
        }
        return best;
    }
    /** bad: 방금 응답하지 않은 받아쓰기. isRecognitionAvailable 은 말로가 적어 둔 것만 있어도 참이라 보지 않는다 */
    private void begin(Core.Reply re, ComponentName bad) {
        boolean local = bad == null && !localBroken && Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(core.app);
        ComponentName use = local ? null : bad == null ? usual(core.app) : null; boolean first = use != null;
        if (!local && !first) use = other(core.app, bad);
        if (!local && use == null) { err(re, "none"); return; }
        now = re; ComponentName to = use;
        SpeechRecognizer r = rec = local ? SpeechRecognizer.createOnDeviceSpeechRecognizer(core.app) : first ? SpeechRecognizer.createSpeechRecognizer(core.app) : SpeechRecognizer.createSpeechRecognizer(core.app, to);
        r.setRecognitionListener(new RecognitionListener() {
            @Override public void onResults(Bundle b) {
                if (rec != r) return;
                ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String s = t == null || t.isEmpty() ? "" : t.get(0).trim();
                Core.Reply x = close(); if (x == null) return;
                if (s.isEmpty()) err(x, "silence"); else try { x.ok(new JSONObject().put("text", s)); } catch (Exception e) { err(x, "silence"); }
            }
            @Override public void onError(int e) {
                if (rec != r) return;
                Core.Reply x = close(); if (x == null) return;
                if (local && (e == 12 || e == 13 || e == SpeechRecognizer.ERROR_CLIENT)) { localBroken = true; begin(x, null); return; } // 우리말이 안 깔려 있으면 일반 인식으로
                // 받아쓰기가 답하지 않거나 우리말이 없으면 깔려 있는 다른 것으로 한 번 더 해 본다
                if (e == 12 || e == 13 || e == SpeechRecognizer.ERROR_CLIENT) { if (bad == null) begin(x, to); else err(x, "none"); return; }
                if (e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) { err(x, "offline"); return; }
                err(x, e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "permission" : e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "silence" : "error " + e);
            }
            @Override public void onReadyForSpeech(Bundle b) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float v) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onPartialResults(Bundle b) { }
            @Override public void onEvent(int t, Bundle b) { }
        });
        r.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR").putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, core.app.getPackageName()));
    }
    private Core.Reply close() { SpeechRecognizer r = rec; rec = null; Core.Reply x = now; now = null; if (r != null) r.destroy(); return x; }
    void stop() { if (rec != null) { rec.cancel(); Core.Reply x = close(); if (x != null) err(x, "cancelled"); } }
    private static void err(Core.Reply re, String e) { try { re.ok(new JSONObject().put("error", e)); } catch (Exception x) { re.fail(e); } }
}
