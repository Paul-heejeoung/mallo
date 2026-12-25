package app.mallo;

import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.os.RemoteException;
import android.speech.RecognitionListener;
import android.speech.RecognitionService;
import android.speech.SpeechRecognizer;

/** 어시스턴트가 되려면 받아쓰기 서비스를 하나 적어야 한다. 말로는 스스로 듣지 않고, 깔려 있는 다른 앱의 받아쓰기로 넘긴다. */
public final class Relay extends RecognitionService {
    private interface Pass { void run() throws RemoteException; }
    private static void to(Pass p) { try { p.run(); } catch (RemoteException e) { /* 부른 앱이 닫혔다 */ } }
    private SpeechRecognizer real;

    @Override protected void onStartListening(Intent i, Callback c) {
        drop(); ComponentName o = Ears.other(this, null);
        if (o == null) { to(() -> c.error(SpeechRecognizer.ERROR_CLIENT)); return; }
        real = SpeechRecognizer.createSpeechRecognizer(this, o);
        real.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { to(() -> c.readyForSpeech(b)); }
            @Override public void onBeginningOfSpeech() { to(c::beginningOfSpeech); }
            @Override public void onRmsChanged(float v) { to(() -> c.rmsChanged(v)); }
            @Override public void onBufferReceived(byte[] b) { to(() -> c.bufferReceived(b)); }
            @Override public void onEndOfSpeech() { to(c::endOfSpeech); }
            @Override public void onPartialResults(Bundle b) { to(() -> c.partialResults(b)); }
            @Override public void onResults(Bundle b) { drop(); to(() -> c.results(b)); }
            @Override public void onError(int e) { drop(); to(() -> c.error(e)); }
            @Override public void onEvent(int t, Bundle b) { }
        });
        real.startListening(i);
    }
    @Override protected void onStopListening(Callback c) { if (real != null) real.stopListening(); }
    @Override protected void onCancel(Callback c) { if (real != null) real.cancel(); drop(); }
    @Override public void onDestroy() { drop(); super.onDestroy(); }
    private void drop() { SpeechRecognizer r = real; real = null; if (r != null) r.destroy(); }
}
