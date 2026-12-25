package app.mallo.fakechat;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Log;
import android.widget.TextView;

/** 받아쓰기가 있는 다른 앱의 흉내(show=dictate). 휴대폰이 정해 둔 받아쓰기로 듣고, 돌아온 것을 적는다. 말로가 어시스턴트가 된 뒤에도 다른 앱의 받아쓰기가 되는지 본다 */
final class Dictate {
    private static void log(String s) { Log.i("fakechat", "HEAR " + s); }
    static void open(Activity a) {
        TextView n = new TextView(a); n.setText("받아쓰는 중"); n.setPadding(40, 200, 40, 40); a.setContentView(n);
        SpeechRecognizer s = SpeechRecognizer.createSpeechRecognizer(a);
        s.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { log("READY"); }
            @Override public void onResults(Bundle b) { log("RESULT"); s.destroy(); }
            @Override public void onError(int e) { log("ERROR " + e); s.destroy(); }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float v) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onPartialResults(Bundle b) { }
            @Override public void onEvent(int t, Bundle b) { }
        });
        s.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR"));
    }
}
