package app.mallo;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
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
            begin(re);
        };
        if (Build.VERSION.SDK_INT >= 33) core.ask(go, Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS); else core.ask(go, Manifest.permission.RECORD_AUDIO);
    }
    private void begin(Core.Reply re) {
        boolean local = !localBroken && Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(core.app);
        if (!local && !SpeechRecognizer.isRecognitionAvailable(core.app)) { err(re, "none"); return; }
        now = re;
        SpeechRecognizer r = rec = local ? SpeechRecognizer.createOnDeviceSpeechRecognizer(core.app) : SpeechRecognizer.createSpeechRecognizer(core.app);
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
                if (local && (e == 12 || e == 13 || e == SpeechRecognizer.ERROR_CLIENT)) { localBroken = true; begin(x); return; } // 우리말이 안 깔려 있으면 일반 인식으로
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
