package app.mallo;

import android.net.Uri;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;

/** 로그인이 끝나고 돌아오는 임시 문. 이 휴대폰 안에서만 열린다. */
final class Door {
    private static final String DONE = "<!doctype html><html lang=\"ko\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><title>로그인이 끝났어요</title><body style=\"font:600 1.5rem/1.6 sans-serif;padding:1.5rem;background:#101010;color:#fffdf2\"><h1>로그인이 끝났어요</h1><p>말로로 돌아가면 이어서 안내해 드려요.</p>";
    private final Core core;
    private ServerSocket server;
    private Core.Reply waiting;
    private JSONObject early;
    Door(Core c) { core = c; }

    synchronized Object open() throws Exception {
        shut(null);
        ServerSocket s = server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        core.pool.execute(() -> serve(s));
        core.main.postDelayed(() -> { synchronized (this) { if (server == s) shut(null); } }, 10 * 60_000);
        return s.getLocalPort();
    }
    private void serve(ServerSocket s) {
        while (!s.isClosed()) {
            try (Socket k = s.accept()) {
                k.setSoTimeout(5000);
                String line = new BufferedReader(new InputStreamReader(k.getInputStream(), StandardCharsets.UTF_8)).readLine();
                String[] p = line == null ? new String[0] : line.split(" ");
                Uri u = p.length > 1 ? Uri.parse("http://localhost" + p[1]) : null;
                boolean hit = u != null && p[0].equals("GET") && "/callback".equals(u.getPath());
                byte[] body = (hit ? DONE : "").getBytes(StandardCharsets.UTF_8);
                k.getOutputStream().write(("HTTP/1.1 " + (hit ? "200 OK" : "404 Not Found") + "\r\nContent-Type: text/html; charset=utf-8\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: " + body.length + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                k.getOutputStream().write(body); k.getOutputStream().flush();
                if (hit) {
                    JSONObject o = new JSONObject(); for (String q : u.getQueryParameterNames()) o.put(q, u.getQueryParameter(q));
                    core.main.postDelayed(() -> { synchronized (this) { if (server == s) shut(o); } core.bringFront(); }, 400);
                }
            } catch (Exception e) { /* 닫히면 끝난다 */ }
        }
    }
    synchronized void await(Core.Reply re) { if (early != null || server == null) { re.ok(early); early = null; } else waiting = re; }
    synchronized void cancel() { shut(null); }
    private void shut(JSONObject v) {
        if (server != null) try { server.close(); } catch (Exception e) { /* 이미 닫힘 */ }
        server = null;
        if (waiting != null) { waiting.ok(v); waiting = null; early = null; } else early = v;
    }
}
