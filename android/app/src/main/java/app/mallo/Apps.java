package app.mallo;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

final class Apps {
    record One(String name, String pkg, String cls) { }
    /** 사람들이 부르는 이름 → 앱 묶음 이름의 일부 */
    private static final Map<String, String> ALIAS = Map.ofEntries(
            Map.entry("카톡", "com.kakao.talk"), Map.entry("카카오톡", "com.kakao.talk"), Map.entry("코레일", "com.korail.talk"), Map.entry("코레일톡", "com.korail.talk"), Map.entry("기차", "com.korail.talk"), Map.entry("기차표", "com.korail.talk"), Map.entry("콩", "kr.co.kbs.kong"),
            Map.entry("씽큐", "com.lgeha.nuts"), Map.entry("엘지씽큐", "com.lgeha.nuts"), Map.entry("유튜브", "com.google.android.youtube"), Map.entry("쿠팡", "com.coupang.mobile"),
            Map.entry("배민", "com.sampleapp"), Map.entry("배달의민족", "com.sampleapp"), Map.entry("네이버", "com.nhn.android.search"), Map.entry("티맵", "com.skt.tmap.ku"),
            Map.entry("당근", "com.towneers.www"), Map.entry("지메일", "com.google.android.gm"), Map.entry("메일", "com.google.android.gm"), Map.entry("크롬", "com.android.chrome"),
            Map.entry("설정", "com.android.settings"), Map.entry("달력", "calendar"), Map.entry("캘린더", "calendar"), Map.entry("문자", "messag"), Map.entry("메시지", "messag"),
            Map.entry("전화", "dialer"), Map.entry("갤러리", "gallery"), Map.entry("사진", "photos"), Map.entry("카메라", "camera"), Map.entry("시계", "clock"), Map.entry("알람", "clock"), Map.entry("연락처", "contacts"), Map.entry("주소록", "contacts"),
            // 은행은 사람들이 부르는 이름과 앱의 이름이 다르다. 묶음 이름은 플레이 스토어에서 하나씩 확인했다
            Map.entry("국민은행", "com.kbstar.kbbank"), Map.entry("kb국민은행", "com.kbstar.kbbank"), Map.entry("신한은행", "com.shinhan.sbanking"), Map.entry("우리은행", "com.wooribank.smart.npib"), Map.entry("하나은행", "com.hanabank.oqf|com.kebhana.hanapush"),
            Map.entry("농협", "nh.smart.banking|com.nonghyup.nhallonebank"), Map.entry("농협은행", "nh.smart.banking|com.nonghyup.nhallonebank"), Map.entry("기업은행", "com.ibk.android.ionebank"), Map.entry("새마을금고", "com.smg.spbs"), Map.entry("신협", "kr.co.cu.onbank"),
            Map.entry("우체국은행", "com.epost.psf.sdsi"), Map.entry("카카오뱅크", "com.kakaobank.channel"), Map.entry("카뱅", "com.kakaobank.channel"), Map.entry("스마트싱스", "com.samsung.android.oneconnect"),
            Map.entry("카카오택시", "com.kakao.taxi"), Map.entry("카카오티", "com.kakao.taxi"), Map.entry("카카오버스", "com.astroframe.seoulbus"), Map.entry("네이버지도", "com.nhn.android.nmap"), Map.entry("카카오맵", "net.daum.android.map"), Map.entry("카카오지도", "net.daum.android.map"), Map.entry("구글지도", "com.google.android.apps.maps"),
            Map.entry("케이비에스콩", "kr.co.kbs.kong"), Map.entry("kbs콩", "kr.co.kbs.kong"), Map.entry("엠비씨미니", "com.imbc.mini"), Map.entry("mbc미니", "com.imbc.mini"), Map.entry("에스비에스고릴라", "com.appgate.gorealra"), Map.entry("인터넷", "com.sec.android.app.sbrowser|com.android.chrome"), Map.entry("녹음기", "com.sec.android.app.voicenote"));

    private static List<One> all(Context c) {
        PackageManager pm = c.getPackageManager(); List<One> l = new ArrayList<>();
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0))
            if (!r.activityInfo.packageName.equals(c.getPackageName())) l.add(new One(r.loadLabel(pm).toString(), r.activityInfo.packageName, r.activityInfo.name));
        return l;
    }
    static Object list(Context c) throws Exception { JSONArray a = new JSONArray(); for (One o : all(c)) a.put(new JSONObject().put("name", o.name)); return a; }
    private static String norm(String s) { return s.toLowerCase(Locale.ROOT).replaceAll("[\\s.·-]", ""); }

    /** 글을 들고 그 앱의 "누구에게 보낼까요" 화면을 연다. 아직 아무에게도 보내지 않는다. */
    static boolean share(Core core, String pkg, String text) {
        try { core.start(new Intent(Intent.ACTION_SEND).setType("text/plain").setPackage(pkg).putExtra(Intent.EXTRA_TEXT, text).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK)); }
        catch (android.content.ActivityNotFoundException e) { return false; }
        Hands.touched(); return true;
    }

    /** 사람들이 부르는 이름으로 앱 하나를 찾는다 */
    static One find(Context c, String name) {
        String w = norm(name == null ? "" : name); if (w.isEmpty()) return null;
        List<One> l = all(c); One hit = null;
        for (One o : l) if (norm(o.name).equals(w)) { hit = o; break; }
        String al = ALIAS.get(w);
        if (hit == null && al != null) for (String x : al.split("\\|")) for (One o : l) if (hit == null && (o.pkg.equals(x) || (!x.contains(".") && o.pkg.contains(x)))) hit = o;
        if (hit == null && w.length() > 1) for (One o : l) if (norm(o.name).contains(w) || (norm(o.name).length() > 2 && w.contains(norm(o.name)))) { hit = o; break; }
        return hit;
    }
    static String open(Core core, String name) {
        One hit = find(core.app, name); if (hit == null) return null;
        core.start(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(hit.pkg, hit.cls).addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
        Hands.touched();
        return hit.name;
    }
}
