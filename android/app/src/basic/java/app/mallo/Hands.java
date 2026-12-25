package app.mallo;

/** 기본판에는 다른 앱을 대신 쓰는 기능이 없다. 늘 꺼져 있는 자리만 둔다. */
final class Hands extends android.content.ContextWrapper {
    static final Hands self = null;
    private Hands() { super(null); }
    static void touched() { }
    static void panel(Core c, org.json.JSONObject o) { }
    static void panelHide() { }
    static boolean panelUp() { return false; }
    Object see(Eyes e) throws Exception { throw none(); }
    Object picture() throws Exception { throw none(); }
    Object point(double x, double y, Eyes e) throws Exception { throw none(); }
    Object look() throws Exception { throw none(); }
    Object photo(boolean whole) throws Exception { throw none(); }
    Object tap(int id) throws Exception { throw none(); }
    Object type(int id, String text, boolean enter) throws Exception { throw none(); }
    Object scroll(String dir, int id) throws Exception { throw none(); }
    Object back() throws Exception { throw none(); }
    Object aim(int id, String label, boolean stay) throws Exception { throw none(); }
    Object mark(int id) throws Exception { throw none(); }
    Object focused(Eyes e) throws Exception { throw none(); }
    Object leave() throws Exception { throw none(); }
    private static Exception none() { return new Exception("기본판에는 없는 기능"); }
}
