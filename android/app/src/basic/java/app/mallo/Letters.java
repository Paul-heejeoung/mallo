package app.mallo;

/** 기본판에는 카카오톡과 문자를 읽는 기능이 없다. 늘 꺼져 있는 자리만 둔다. */
final class Letters {
    static final Object self = null;
    static void openSettings(Core core) { }
    static android.media.session.MediaController song(android.content.Context c) { return null; }
    static org.json.JSONArray list() { return new org.json.JSONArray(); }
    static void open(Core core, String id, Core.Reply re) { re.ok(false); }
    static void reply(android.content.Context c, String id, String text, Core.Reply re) { re.fail("기본판에는 없는 기능"); }
}
