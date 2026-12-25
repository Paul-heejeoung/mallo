package app.mallo;

import android.Manifest;
import android.content.ComponentName;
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
    private ComponentName spare; // 휴대폰이 정해 둔 받아쓰기가 대답하지 않아 대신 쓰는 것
    private ArrayList<ComponentName> left; // 이번에 아직 해 보지 않은 받아쓰기

    Ears(Core c) { core = c; }

    void listen(Core.Reply re) {
        stop();
        Runnable go = () -> {
            if (!core.has(Manifest.permission.RECORD_AUDIO)) { err(re, "permission"); return; }
            left = null; begin(re, spare);
        };
        if (Build.VERSION.SDK_INT >= 33) core.ask(go, Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS); else core.ask(go, Manifest.permission.RECORD_AUDIO);
    }
    private void begin(Core.Reply re, ComponentName other) {
        boolean local = other == null && !localBroken && Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(core.app);
        if (!local && !SpeechRecognizer.isRecognitionAvailable(core.app)) { err(re, "none"); return; }
        now = re;
        SpeechRecognizer r = rec = local ? SpeechRecognizer.createOnDeviceSpeechRecognizer(core.app) : other != null ? SpeechRecognizer.createSpeechRecognizer(core.app, other) : SpeechRecognizer.createSpeechRecognizer(core.app);
        r.setRecognitionListener(new RecognitionListener() {
            @Override public void onResults(Bundle b) {
                if (rec != r) return;
                ArrayList<String> t = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String s = t == null || t.isEmpty() ? "" : t.get(0).trim();
                Core.Reply x = close(); if (x == null) return;
                spare = other;
                if (s.isEmpty()) err(x, "silence"); else try { x.ok(new JSONObject().put("text", s)); } catch (Exception e) { err(x, "silence"); }
            }
            @Override public void onError(int e) {
                if (rec != r) return;
                Core.Reply x = close(); if (x == null) return;
                // 5 대답 없음, 10 받아쓰기 앱이 꺼져 있음(쓸 수 있다고 하고도 이 번호가 온다), 11 도중에 끊김, 12와 13 우리말을 모름
                boolean dead = e == SpeechRecognizer.ERROR_CLIENT || e >= 10 && e <= 13;
                if (local && dead) { localBroken = true; begin(x, null); return; } // 기기 안에서 안 되면 일반 인식으로
                if (dead || e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS && core.has(Manifest.permission.RECORD_AUDIO)) { // 말로에는 마이크 권한이 있으니, 막힌 것은 그 받아쓰기 앱이다
                    if (other != null && other.equals(spare)) { spare = null; begin(x, null); return; } // 대신 쓰던 것이 안 되면 정해 둔 것부터 다시
                    ComponentName n = next(); if (n != null) begin(x, n); else err(x, "none"); return;
                }
                if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) spare = other;
                err(x, e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "permission" : e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "silence"
                        : e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ? "offline" : "error " + e);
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
    /** 깔려 있는 다른 받아쓰기를 하나씩. 휴대폰이 정해 둔 것과 말로 것은 뺀다 */
    private ComponentName next() {
        if (left == null) {
            left = new ArrayList<>(); String main = null; try { main = Settings.Secure.getString(core.app.getContentResolver(), "voice_recognition_service"); } catch (RuntimeException e) { /* 못 읽게 막아 둔 휴대폰 */ }
            ComponentName m = main == null ? null : ComponentName.unflattenFromString(main);
            for (ResolveInfo i : core.app.getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0)) {
                ComponentName c = new ComponentName(i.serviceInfo.packageName, i.serviceInfo.name);
                if (i.serviceInfo.exported && !c.equals(m) && !c.getPackageName().equals(core.app.getPackageName())) left.add(c);
            }
        }
        return left.isEmpty() ? null : left.remove(0);
    }
    private Core.Reply close() { SpeechRecognizer r = rec; rec = null; Core.Reply x = now; now = null; if (r != null) r.destroy(); return x; }
    void stop() { if (rec != null) { rec.cancel(); Core.Reply x = close(); if (x != null) err(x, "cancelled"); } }
    private static void err(Core.Reply re, String e) { try { re.ok(new JSONObject().put("error", e)); } catch (Exception x) { re.fail(e); } }
}
