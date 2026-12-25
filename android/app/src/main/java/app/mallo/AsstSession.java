package app.mallo;

import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.service.voice.VoiceInteractionSessionService;

/** 측면 버튼으로 부를 때마다 시스템이 여기서 창을 얻는다. */
public final class AsstSession extends VoiceInteractionSessionService {
    @Override public VoiceInteractionSession onNewSession(Bundle b) { return new Peek(this); }
}
