package app.mallo;

import android.annotation.SuppressLint;
import android.app.Application;

public class App extends Application {
    @SuppressLint("StaticFieldLeak") private static Core core;
    private static App self;

    @Override public void onCreate() { super.onCreate(); self = this; }

    /** 두뇌는 하나뿐이고 앱이 사는 동안 산다. 반드시 화면 스레드에서 부른다. */
    static Core core() { if (core == null) core = new Core(self); return core; }
    static Core coreIfAlive() { return core; }
}
