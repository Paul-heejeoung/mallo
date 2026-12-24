package app.mallo;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

final class Http {
    private static final int MAX = 6_000_000;
    static JSONObject send(JSONObject q) throws Exception {
        URL u = new URL(q.getString("url"));
        String method = q.optString("method", "GET"), body = q.isNull("body") ? null : q.getString("body");
        JSONObject h = q.optJSONObject("headers");
        for (int hop = 0; hop < 6; hop++) {
            boolean here = u.getHost().equals("localhost") || u.getHost().equals("127.0.0.1");
            if (!u.getProtocol().equals("https") && !(here && u.getProtocol().equals("http"))) throw new IOException("안전하지 않은 주소");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            try {
                int t = q.optInt("timeout", 20000);
                c.setConnectTimeout(Math.min(t, 15000)); c.setReadTimeout(t); c.setInstanceFollowRedirects(false); c.setUseCaches(false);
                c.setRequestMethod(method);
                if (h != null) for (Iterator<String> i = h.keys(); i.hasNext(); ) { String k = i.next(); c.setRequestProperty(k, h.getString(k)); }
                if (body != null) { c.setDoOutput(true); try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); } }
                int s = c.getResponseCode();
                String to = c.getHeaderField("Location");
                if (s >= 300 && s < 400 && to != null) {
                    URL next = new URL(u, to);
                    if (!next.getHost().equals(u.getHost())) h = without(h); // 다른 곳으로 넘어갈 때 열쇠를 들고 가지 않는다
                    if (s == 303 || (s < 303 && !method.equals("GET"))) { method = "GET"; body = null; }
                    u = next; continue;
                }
                JSONObject heads = new JSONObject();
                for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet()) if (e.getKey() != null) heads.put(e.getKey().toLowerCase(Locale.ROOT), String.join(", ", e.getValue()));
                InputStream in = s >= 400 ? c.getErrorStream() : c.getInputStream();
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                if (in != null) { byte[] buf = new byte[16384]; int n; while ((n = in.read(buf)) > 0) { b.write(buf, 0, n); if (b.size() > MAX) throw new IOException("너무 큰 답"); } }
                return new JSONObject().put("status", s).put("headers", heads).put("text", b.toString("UTF-8"));
            } finally { c.disconnect(); }
        }
        throw new IOException("network: 너무 많이 돌아감");
    }
    private static JSONObject without(JSONObject h) throws Exception {
        if (h == null) return null; JSONObject o = new JSONObject();
        for (Iterator<String> i = h.keys(); i.hasNext(); ) { String k = i.next(); if (!k.toLowerCase(Locale.ROOT).matches("authorization|x-api-key|cookie")) o.put(k, h.get(k)); }
        return o;
    }
}
