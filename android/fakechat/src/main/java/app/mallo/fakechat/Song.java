package app.mallo.fakechat;

import android.app.Activity;
import android.media.*;
import android.media.session.*;
import android.util.Log;
import android.widget.TextView;

/** 노래 앱의 흉내. 작은 소리를 되풀이해 내고, 이어폰의 재생 버튼을 받는다. 다른 앱이 마이크를 쓰면 유튜브처럼 잠깐 멈췄다가 이어서 튼다 */
final class Song {
    private static AudioTrack track; private static MediaSession session; private static int at = 1; private static boolean held;
    static void open(Activity a) {
        TextView t = new TextView(a); t.setText("노래가 나오는 화면"); t.setPadding(40, 200, 40, 40); a.setContentView(t); if (track != null) { play("open"); return; }
        AudioAttributes how = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(); short[] wave = new short[44100]; for (int i = 0; i < wave.length; i++) wave[i] = (short) (600 * Math.sin(2 * Math.PI * 220 * i / 44100));
        track = new AudioTrack(how, new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(44100).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(), wave.length * 2, AudioTrack.MODE_STATIC, AudioManager.AUDIO_SESSION_ID_GENERATE); track.write(wave, 0, wave.length); track.setLoopPoints(0, wave.length, -1);
        session = new MediaSession(a.getApplicationContext(), "song"); session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { play("play"); } @Override public void onPause() { held = false; pause("pause"); } @Override public void onSkipToNext() { at++; play("next"); } @Override public void onSkipToPrevious() { at--; play("prev"); }
        }); session.setActive(true);
        a.getSystemService(AudioManager.class).requestAudioFocus(new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(how).setOnAudioFocusChangeListener(f -> { if (f == AudioManager.AUDIOFOCUS_GAIN && held) { held = false; play("back"); } else if (f == AudioManager.AUDIOFOCUS_LOSS || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { held = f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT && track.getPlayState() == AudioTrack.PLAYSTATE_PLAYING; pause("lost"); } }).build());
        play("open");
    }
    private static void play(String why) { track.play(); tell(PlaybackState.STATE_PLAYING, why); }
    private static void pause(String why) { track.pause(); tell(PlaybackState.STATE_PAUSED, why); }
    private static void tell(int s, String why) { session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, "연습 노래 " + at).build()); session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS).setState(s, 0, 1).build()); Log.i("fakechat", "SONG " + why + " " + at + (s == PlaybackState.STATE_PLAYING ? " playing" : " paused")); }
}
