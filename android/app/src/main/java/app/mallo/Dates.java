package app.mallo;

import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

/** 휴대폰 달력 */
final class Dates {
    private static long ms(LocalDateTime t) { return t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(); }
    private static String at(long t, boolean day) { return Instant.ofEpochMilli(t).atZone(day ? ZoneOffset.UTC : ZoneId.systemDefault()).toLocalDateTime().truncatedTo(ChronoUnit.MINUTES).toString(); }

    static Object list(Context c, String from, String to) throws Exception {
        LocalDate a = LocalDate.parse(from.substring(0, 10)), b = LocalDate.parse(to.substring(0, 10));
        Uri.Builder u = Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(u, ms(a.atStartOfDay())); ContentUris.appendId(u, ms(b.plusDays(1).atStartOfDay()) - 1);
        JSONArray out = new JSONArray();
        try (Cursor q = c.getContentResolver().query(u.build(), new String[]{Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION}, Calendars.VISIBLE + "=1", null, Instances.BEGIN)) {
            while (q != null && q.moveToNext() && out.length() < 60) {
                boolean day = q.getInt(3) == 1; String s = at(q.getLong(1), day);
                if (day && (LocalDate.parse(s.substring(0, 10)).isAfter(b) || !LocalDate.parse(at(q.getLong(2) - 1, true).substring(0, 10)).isAfter(a.minusDays(1)))) continue; // 하루짜리가 시차로 앞뒷날에 끼는 것
                JSONObject o = new JSONObject().put("title", q.isNull(0) ? "제목 없음" : q.getString(0)).put("start", s).put("end", at(q.getLong(2), day)).put("allDay", day);
                if (!q.isNull(4) && !q.getString(4).isBlank()) o.put("place", q.getString(4));
                out.put(o);
            }
        }
        return out;
    }
    static Object add(Context c, JSONObject e) throws Exception {
        long id = -1;
        try (Cursor q = c.getContentResolver().query(Calendars.CONTENT_URI, new String[]{Calendars._ID}, Calendars.CALENDAR_ACCESS_LEVEL + ">=" + Calendars.CAL_ACCESS_CONTRIBUTOR + " AND " + Calendars.VISIBLE + "=1", null, Calendars.IS_PRIMARY + " DESC")) { if (q != null && q.moveToFirst()) id = q.getLong(0); }
        if (id < 0) throw new Exception("일정을 넣을 달력이 휴대폰에 없습니다.");
        LocalDateTime s = LocalDateTime.parse(e.getString("start")), f = e.isNull("end") || e.optString("end").isEmpty() ? s.plusHours(1) : LocalDateTime.parse(e.getString("end"));
        ContentValues v = new ContentValues();
        v.put(Events.CALENDAR_ID, id); v.put(Events.TITLE, e.getString("title")); v.put(Events.DTSTART, ms(s)); v.put(Events.DTEND, ms(f)); v.put(Events.EVENT_TIMEZONE, ZoneId.systemDefault().getId());
        if (c.getContentResolver().insert(Events.CONTENT_URI, v) == null) throw new Exception("일정을 넣지 못했습니다.");
        return new JSONObject().put("ok", true);
    }
}
