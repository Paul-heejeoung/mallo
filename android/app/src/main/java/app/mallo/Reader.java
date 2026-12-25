package app.mallo;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.AudioTrack;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.content.Intent;
import android.os.Build;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityManager;

/** 톡백과 함께 일하기. 켜져 있는지 알고, 말을 멈추게 하고, 다 읽을 때까지 기다린다. 이어폰 버튼도 여기서 받는다. */
final class Reader {
    private final Core core;
    private final AccessibilityManager am;
    private final AudioManager audio;
    private MediaSession session;
    private boolean aside;
    private boolean last;

    Reader(Core c) {
        core = c; am = c.app.getSystemService(AccessibilityManager.class); audio = c.app.getSystemService(AudioManager.class);
        last = on();
        am.addTouchExplorationStateChangeListener(x -> check());
        am.addAccessibilityStateChangeListener(x -> check());
    }
    /** 손가락으로 훑는 방식이 켜져 있고, 말로가 아닌 읽어 주는 서비스가 있을 때 */
    boolean on() {
        if (!am.isEnabled() || !am.isTouchExplorationEnabled()) return false;
        for (AccessibilityServiceInfo i : am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_SPOKEN)) if (i.getId() == null || !i.getId().startsWith(core.app.getPackageName() + "/")) return true;
        return false;
    }
    void check() { core.main.postDelayed(() -> { boolean n = on(); Core.log("reader " + last + " -> " + n); if (n == last) return; last = n; core.js("window.__malloReader&&window.__malloReader(" + n + ")"); }, 300); }
    void hush() { if (am.isEnabled()) try { am.interrupt(); } catch (IllegalStateException e) { /* 방금 꺼졌다 */ } }

    private boolean talking() {
        for (AudioPlaybackConfiguration p : audio.getActivePlaybackConfigurations()) if (p.getAudioAttributes().getUsage() == AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY) return true;
        return false;
    }
    /** 톡백이 다 읽을 때까지. 소리가 시작되는 것을 알 수 없으면 어림한 시간만큼 기다린다.
     *  톡백은 글로 갈 때 "틱" 소리부터 내고 목소리는 조금 뒤에 낸다. 그 사이의 조용함을 다 읽은 것으로 여기지 않게, 아주 빠르게 들으셔도 걸리는 시간은 기다린다 */
    void quiet(long guess, Core.Reply re) {
        core.pool.execute(() -> {
            long t0 = SystemClock.uptimeMillis(), spoke = 0, least = Math.max(1200, guess * 3 / 10); boolean was = false; StringBuilder d = new StringBuilder();
            while (true) {
                long now = SystemClock.uptimeMillis(); boolean t = talking(); if (t != was) { was = t; d.append(t ? " +" : " -").append(now - t0); }
                if (t) spoke = now;
                if (spoke == 0 ? now - t0 > Math.max(1500, guess) : now - spoke > 650 && now - t0 > least || now - t0 > 90000) break;
                SystemClock.sleep(60);
            }
            Core.log("quiet " + guess + " |" + d + " | " + (SystemClock.uptimeMillis() - t0)); re.ok(spoke > 0);
        });
    }

    /** 다른 앱의 노래를 멈추거나 넘기는 동안 이어폰 버튼을 놓는다. 말로가 쥐고 있으면 그 신호가 노래 앱이 아니라 말로에게 돌아온다 */
    void aside(boolean want) { if (want) { button(false); aside = true; blip(); } else { aside = false; core.buttons(); } }

    // ── 이어폰 버튼: 한 번 누르면 말하기, 일하는 중이면 그대로 듣고 보탠다 ──
    void button(boolean want) {
        if (aside || want == (session != null)) return;
        if (!want) { session.setActive(false); session.release(); session = null; return; }
        session = new MediaSession(core.app, "mallo");
        session.setCallback(new MediaSession.Callback() {
            @Override public boolean onMediaButtonEvent(Intent i) {
                KeyEvent e = Build.VERSION.SDK_INT >= 33 ? i.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent.class) : i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (e == null) return false;
                int k = e.getKeyCode();
                if (k != KeyEvent.KEYCODE_HEADSETHOOK && k != KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE && k != KeyEvent.KEYCODE_MEDIA_PLAY && k != KeyEvent.KEYCODE_MEDIA_PAUSE) return false;
                if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) core.press();
                return true;
            }
        }, core.main);
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE).setState(PlaybackState.STATE_PAUSED, 0, 1).build());
        session.setActive(true); blip();
    }
    /** 가장 최근에 소리를 낸 앱이 버튼을 받는다. 들리지 않는 짧은 소리를 내면 휴대폰이 누가 받을지 다시 정한다 */
    private void blip() {
        try {
            byte[] z = new byte[3200];
            AudioTrack t = new AudioTrack.Builder().setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build()).setAudioFormat(new AudioFormat.Builder().setSampleRate(16000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(z.length).build();
            t.write(z, 0, z.length); t.play(); core.main.postDelayed(t::release, 600);
        } catch (Exception e) { Core.log("button " + e.getClass().getSimpleName()); }
    }
}
