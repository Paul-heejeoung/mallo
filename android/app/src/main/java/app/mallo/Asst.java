package app.mallo;

import android.app.ActivityManager;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.service.voice.VoiceInteractionService;

import org.json.JSONObject;

/** 말로가 디지털 어시스턴트로 골라져 있을 때 시스템이 붙잡고 있는 서비스. 하는 일은 없고, 부르면 AsstSession 이 뜬다. */
public final class Asst extends VoiceInteractionService {
    private static final String[] DOORS = {Settings.ACTION_VOICE_INPUT_SETTINGS, Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS, Settings.ACTION_SETTINGS};

    /** 부르면 다른 앱 위에 뜰 수 있는 휴대폰인지. 저사양 휴대폰의 목록에는 이 방식이 나오지 않는다 */
    static boolean can(Context c) { return Build.VERSION.SDK_INT >= 31 && c.getSystemService(RoleManager.class).isRoleAvailable(RoleManager.ROLE_ASSISTANT) && !c.getSystemService(ActivityManager.class).isLowRamDevice(); }
    /** 서비스가 켜져 있는지. 옛 판에서 고르셨으면 역할만 남고 서비스는 꺼져 있을 수 있어 둘을 따로 본다 */
    static boolean on(Context c) { return Build.VERSION.SDK_INT >= 31 && VoiceInteractionService.isActiveService(c, new ComponentName(c, Asst.class)); }
    static boolean role(Context c) {
        if (Build.VERSION.SDK_INT >= 29) return c.getSystemService(RoleManager.class).isRoleHeld(RoleManager.ROLE_ASSISTANT);
        String s = Settings.Secure.getString(c.getContentResolver(), "assistant"); return s != null && s.startsWith(c.getPackageName() + "/");
    }
    static JSONObject ready(Core c) throws Exception {
        return new JSONObject().put("can", can(c.app)).put("on", on(c.app)).put("role", role(c.app)).put("up", c.peek != null).put("front", c.visible).put("read", reading(c.app)).put("door", door(c.app)).put("sdk", Build.VERSION.SDK_INT).put("maker", String.valueOf(Build.MANUFACTURER).toLowerCase(java.util.Locale.ROOT));
    }
    /** 어느 설정 화면이 열릴지. 0 어시스턴트를 고르는 화면, 1 기본 앱 목록, 2 설정의 첫 화면. 열기 전에 하실 일을 말해 드리려고 미리 본다 */
    static int door(Context c) { for (int i = 0; i < DOORS.length; i++) if (new Intent(DOORS[i]).resolveActivity(c.getPackageManager()) != null) return i; return 0; }
    /** 어시스턴트는 앱이 골라 달라고 물을 수 없어, 고르는 화면을 연다. 몇 번째 화면이 열렸는지 돌려준다 */
    static int settings(Core c) {
        for (int i = 0; i < DOORS.length; i++) try { c.start(new Intent(DOORS[i])); return i; } catch (Exception e) { Core.log("asst " + e.getClass().getSimpleName()); }
        return -1;
    }

    // ── 안드로이드 17부터 따로 받는 '화면 및 앱 데이터 사용' 허용. 이 판은 36으로 만들어 이름으로 부른다 ──
    private static final String GATE = "android.app.voiceinteraction.VoiceInteractionManager";
    /** 2 따로 받지 않는 휴대폰이거나 알 수 없음, 1 켜짐, 0 꺼졌고 물을 수 있음, -1 꺼졌고 설정에서만 켤 수 있음 */
    static int reading(Context c) {
        if (Build.VERSION.SDK_INT < 37) return 2;
        try {
            Class<?> k = Class.forName(GATE); Object m = c.getSystemService(k); if (m == null) return 2;
            if ((boolean) k.getMethod("canReadScreenContext").invoke(m)) return 1;
            return k.getMethod("getReadScreenContextRequestState").invoke(m).equals(k.getField("READ_SCREEN_CONTEXT_REQUEST_STATE_REQUESTABLE").get(null)) ? 0 : -1;
        } catch (Throwable e) { Core.log("read " + e.getClass().getSimpleName()); return 2; }
    }
    /** 허용을 묻는 창은 말로 화면에서만 열 수 있다 */
    static void allow(Core c, Core.Reply re) {
        try { Class<?> k = Class.forName(GATE); c.popup((Intent) k.getMethod("createRequestReadScreenContextIntent").invoke(c.app.getSystemService(k)), () -> re.ok(reading(c.app))); }
        catch (Throwable e) { re.ok(reading(c.app)); }
    }
}
