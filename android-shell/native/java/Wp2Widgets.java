package com.atharva.dailylog.next;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** The two new widgets: "Next sip" (Widget A) and "Body signals" (Widget B). The five older widgets are not touched. */
public class Wp2Widgets {
    static final String ACT_TICK = "com.atharva.dailylog.next.WP2_TICK", ACT_SEL = "com.atharva.dailylog.next.WP2_SEL", ACT_SIG = "com.atharva.dailylog.next.WP2_SIG";
    static final String ACT_URINE = "com.atharva.dailylog.next.WP2_URINE";
    // the Urine widget: 4 colours, same order and words as the app's quick slider (src/lib/water/urine.ts URINE_WORDS)
    static final String[] UR_WORDS = {"very light", "light", "yellow", "dark yellow"};
    static final int[] UR_IDS = {R.id.ur_s0, R.id.ur_s1, R.id.ur_s2, R.id.ur_s3};
    static final int[] UR_BG = {R.drawable.widget_ur_0, R.drawable.widget_ur_1, R.drawable.widget_ur_2, R.drawable.widget_ur_3};
    static final int[] UR_BG_ON = {R.drawable.widget_ur_0_on, R.drawable.widget_ur_1_on, R.drawable.widget_ur_2_on, R.drawable.widget_ur_3_on};
    static final long UR_SHOW_MS = 30 * 60000L;           // the confirmation stays on the widget for 30 min
    static final long SIGNAL_TTL_MS = 180 * 60000L;       // same as the website (SIGNAL_TTL_MIN)
    // same kinds, order and words as the website (window.__wp2.NAMES): urine whitish to dark yellow
    static final String[] KINDS = {"urine", "lips", "sweat"};
    static final String[] LABEL = {"Urine", "Lips", "Sweat"};
    static final String[][] OPTS = {{"Whitish", "Light", "Yellow", "Dark yellow"}, {"Fine", "Dry"}, {"Little", "Some", "Heavy"}};
    static final int[] FACTOR_IDS = {R.id.sg_f0, R.id.sg_f1, R.id.sg_f2};
    static final int[] OPT_IDS = {R.id.sg_o0, R.id.sg_o1, R.id.sg_o2, R.id.sg_o3};

    static SharedPreferences prefs(Context c) { return WaterReminders.prefs(c); }

    // ---------- Widget A: next planned sip ----------
    static void nextSip(Context c, AppWidgetManager m, int id) {
        long now = System.currentTimeMillis();
        JSONObject d = WaterReminders.plan2(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_nextsip);
        v.setOnClickPendingIntent(R.id.ns_root, WidgetUtil.open(c, 30, "water"));
        // an open bottle gives the next step, the same one Home shows, until it is finished
        if (bottleSip(c, v, d, now)) { m.updateAppWidget(id, v); return; }
        ReminderCore.Item nx = null;
        try {
            JSONArray sl = d.optJSONArray("slots");
            List<ReminderCore.Log> logs = WaterReminders.logs(c, d);
            long pushed = d.optLong("pushedAt", 0);
            for (int k = 0; sl != null && k < sl.length(); k++) {
                JSONArray s = sl.getJSONArray(k);
                ReminderCore.Item it = new ReminderCore.Item(); it.at = s.getLong(0); it.end = s.getLong(1); it.ml = s.getInt(2);
                if (it.end <= now || it.ml <= 0) continue;
                if (ReminderCore.covered(it, logs, now, pushed)) continue;   // already drunk for this slot
                nx = it; break;
            }
        } catch (Exception e) { nx = null; }
        String why = "";
        if (nx != null) {
            long[] mv = urineMoved(c, d, nx.at, now);
            if (mv[0] != nx.at) { nx.at = mv[0]; why = nudgeWhy(c); }
        }
        if (nx != null) {
            boolean due = nx.at <= now;
            v.setTextViewText(R.id.ns_title, (due ? "Now" : WidgetUtil.hm(nx.at)) + "  ·  " + nx.ml + " ml");
            String sub = WidgetUtil.sipText(nx.ml);
            String msg = d.optString("message", "");
            v.setTextViewText(R.id.ns_sub, why.length() > 0 ? why : msg.length() > 0 && msg.startsWith("Slow down") ? msg : sub + (due ? ", due now" : ", " + WidgetUtil.inText((nx.at - now) / 60000.0)));
            v.setTextViewText(R.id.ns_btn, "Drank " + nx.ml + " ml");
            v.setViewVisibility(R.id.ns_btn, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.ns_btn, WidgetUtil.addIntent(c, NextSipWidget.class, 31, nx.ml));
        } else {
            String st = d.optString("status", "");
            v.setTextViewText(R.id.ns_title, d.length() == 0 ? "Next sip" : "done".equals(st) ? "Goal reached" : "closed".equals(st) ? "No more sips today" : "Nothing planned");
            String msg = d.optString("message", "");
            v.setTextViewText(R.id.ns_sub, d.length() == 0 ? "Open Daily Log to start your plan" : msg.length() > 0 ? msg : "Sip only when you feel thirsty");
            v.setViewVisibility(R.id.ns_btn, View.GONE);
        }
        m.updateAppWidget(id, v);
    }

    /** The open bottle's next step on the Next sip widget. False when no bottle is open or it is finished. */
    static boolean bottleSip(Context c, RemoteViews v, JSONObject d, long now) {
        try {
            JSONObject b = d.optJSONObject("bottle");
            if (b == null) return false;
            JSONArray sa = b.optJSONArray("steps");
            if (sa == null) return false;
            long[][] st = new long[sa.length()][];
            for (int k = 0; k < sa.length(); k++) { JSONArray s = sa.getJSONArray(k); st[k] = new long[] { s.getLong(0), s.getLong(1), s.getLong(2) }; }
            long[] nx = ReminderCore.bottleNext(st, b.optInt("size", 0), b.optInt("drunk", 0), WaterReminders.logs(c, d), d.optLong("pushedAt", 0), b.optLong("start", 0), now);
            if (nx == null) return false;
            long[] mv = urineMoved(c, d, nx[0], now);
            String why = mv[0] != nx[0] ? nudgeWhy(c) : "";
            nx[0] = mv[0];
            int ml = (int) nx[1];
            boolean due = nx[0] <= now;
            v.setTextViewText(R.id.ns_title, nx[2] > 0 ? "Mark " + nx[2] + (due ? " now" : " by " + WidgetUtil.hm(nx[0])) : (due ? "Now" : WidgetUtil.hm(nx[0])) + "  ·  " + ml + " ml");
            String sub = (b.optBoolean("catchUp", false) ? "Catching up, " : "Your bottle, ") + ml + " ml" + (due ? ", due now" : ", " + WidgetUtil.inText((nx[0] - now) / 60000.0));
            v.setTextViewText(R.id.ns_sub, why.length() > 0 ? why : sub);
            v.setTextViewText(R.id.ns_btn, "Drank " + ml + " ml");
            v.setViewVisibility(R.id.ns_btn, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.ns_btn, WidgetUtil.addIntent(c, NextSipWidget.class, 31, ml));
            return true;
        } catch (Exception e) { return false; }
    }

    // ---------- Widget B: body signals ----------
    static int kindIndex(String k) { for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(k)) return i; return -1; }
    static String selected(Context c) { return prefs(c).getString("sigSel", ""); }

    /** Newest answer per kind from the app (last push) and from taps not yet saved in the app. {kind: [v, ms]} */
    static JSONObject answers(Context c) {
        JSONObject out = new JSONObject();
        long now = System.currentTimeMillis();
        try {
            JSONObject sg = WaterReminders.plan2(c).optJSONObject("sig");
            for (int i = 0; sg != null && i < KINDS.length; i++) { JSONArray a = sg.optJSONArray(KINDS[i]); if (a != null) out.put(KINDS[i], a); }
            JSONArray pend = new JSONArray(prefs(c).getString("pendingSig", "[]"));
            for (int k = 0; k < pend.length(); k++) {
                JSONArray e = pend.getJSONArray(k); String kind = e.getString(1);
                JSONArray cur = out.optJSONArray(kind);
                if (cur == null || e.getLong(0) >= cur.getLong(1)) { JSONArray n = new JSONArray(); n.put(e.getInt(2)); n.put(e.getLong(0)); out.put(kind, n); }
            }
        } catch (Exception e) { }
        return out;
    }

    static void signals(Context c, AppWidgetManager m, int id) {
        long now = System.currentTimeMillis();
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_signals);
        String sel = selected(c); int si = kindIndex(sel);
        JSONObject ans = answers(c);
        for (int i = 0; i < 3; i++) {
            String txt = LABEL[i];
            JSONArray a = ans.optJSONArray(KINDS[i]);
            if (a != null && now - a.optLong(1) <= SIGNAL_TTL_MS && a.optInt(0) >= 0 && a.optInt(0) < OPTS[i].length) txt += "\n" + OPTS[i][a.optInt(0)];
            v.setTextViewText(FACTOR_IDS[i], txt);
            boolean on = i == si;
            v.setInt(FACTOR_IDS[i], "setBackgroundResource", on ? R.drawable.widget_btn : R.drawable.widget_btn2);
            v.setTextColor(FACTOR_IDS[i], on ? Color.rgb(253, 248, 227) : WidgetUtil.FOREST);
            Intent in = new Intent(c, SignalsWidget.class); in.setAction(ACT_SEL); in.putExtra("k", KINDS[i]);
            v.setOnClickPendingIntent(FACTOR_IDS[i], PendingIntent.getBroadcast(c, 41 + i, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        v.setOnClickPendingIntent(R.id.sg_title, WidgetUtil.open(c, 40, "water"));
        if (si < 0) {
            v.setViewVisibility(R.id.sg_row, View.GONE);
            v.setTextViewText(R.id.sg_hint, "Tap one to answer");
        } else {
            v.setViewVisibility(R.id.sg_row, View.VISIBLE);
            v.setTextViewText(R.id.sg_hint, LABEL[si] + ": tap your answer");
            for (int j = 0; j < 4; j++) {
                if (j >= OPTS[si].length) { v.setViewVisibility(OPT_IDS[j], View.GONE); continue; }
                v.setViewVisibility(OPT_IDS[j], View.VISIBLE);
                v.setTextViewText(OPT_IDS[j], OPTS[si][j]);
                Intent in = new Intent(c, SignalsWidget.class); in.setAction(ACT_SIG); in.putExtra("k", KINDS[si]); in.putExtra("v", j);
                v.setOnClickPendingIntent(OPT_IDS[j], PendingIntent.getBroadcast(c, 100 + si * 10 + j, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
        }
        m.updateAppWidget(id, v);
    }

    /** Taps on Widget B. Answers are kept with their real time until the app opens and saves them. */
    static boolean handleSignal(Context c, Intent i) {
        String a = i.getAction();
        if (ACT_SEL.equals(a)) {
            String k = i.getStringExtra("k"); if (k == null || kindIndex(k) < 0) return true;
            prefs(c).edit().putString("sigSel", k.equals(selected(c)) ? "" : k).apply();
            refresh(c); return true;
        }
        if (ACT_SIG.equals(a)) {
            String k = i.getStringExtra("k"); int v = i.getIntExtra("v", -1), ki = kindIndex(k);
            if (ki >= 0 && v >= 0 && v < OPTS[ki].length) {
                try {
                    JSONArray list = new JSONArray(prefs(c).getString("pendingSig", "[]")), e = new JSONArray();
                    e.put(System.currentTimeMillis()); e.put(k); e.put(v); list.put(e);
                    prefs(c).edit().putString("pendingSig", list.toString()).putString("sigSel", "").apply();
                    Toast.makeText(c, "Saved: " + LABEL[ki] + " " + OPTS[ki][v].toLowerCase(java.util.Locale.US), Toast.LENGTH_SHORT).show();
                } catch (Exception e) { }
            }
            refresh(c); return true;
        }
        return false;
    }

    public static void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] a = m.getAppWidgetIds(new ComponentName(c, NextSipWidget.class));
            int[] b = m.getAppWidgetIds(new ComponentName(c, SignalsWidget.class));
            int[] u = m.getAppWidgetIds(new ComponentName(c, UrineWidget.class));
            for (int id : a) nextSip(c, m, id);
            for (int id : b) signals(c, m, id);
            for (int id : u) urine(c, m, id);
            tick(c, a.length + b.length > 0);
        } catch (Exception e) { }
    }

    /** Keeps "next sip" fresh about every 15 minutes. Does not wake the phone. */
    static void tick(Context c, boolean on) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Intent i = new Intent(c, NextSipWidget.class); i.setAction(ACT_TICK);
            PendingIntent pi = PendingIntent.getBroadcast(c, 98, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (on) am.setInexactRepeating(AlarmManager.RTC, System.currentTimeMillis() + AlarmManager.INTERVAL_FIFTEEN_MINUTES, AlarmManager.INTERVAL_FIFTEEN_MINUTES, pi);
            else am.cancel(pi);
        } catch (Exception e) { }
    }

    // ---------- the Urine widget ----------
    /** A visit from the widget newer than the app's last push moves the next sip (until the app sends a new plan). */
    static long[] urineMoved(Context c, JSONObject d, long at, long now) {
        try {
            JSONObject n = new JSONObject(prefs(c).getString("urNudge", "{}"));
            long ms = n.optLong("ms", 0);
            if (ms <= d.optLong("pushedAt", 0) || now - ms > ReminderCore.URINE_FRESH_MS) return new long[] { at };
            return new long[] { ReminderCore.urineMove(Math.max(at, ms), n.optInt("level", 1), n.optInt("recent", 0), ms) };
        } catch (Exception e) { return new long[] { at }; }
    }
    static String nudgeWhy(Context c) {
        try { return new JSONObject(prefs(c).getString("urNudge", "{}")).optString("why", ""); } catch (Exception e) { return ""; }
    }

    static void urine(Context c, AppWidgetManager m, int id) {
        long now = System.currentTimeMillis();
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_urine);
        int last = -1; String done = "";
        try {
            JSONObject l = new JSONObject(prefs(c).getString("urLast", "{}"));
            if (now - l.optLong("ms", 0) <= UR_SHOW_MS) { last = l.optInt("v", -1); done = l.optString("line", ""); }
        } catch (Exception e) { }
        for (int k = 0; k < 4; k++) {
            v.setInt(UR_IDS[k], "setBackgroundResource", k == last ? UR_BG_ON[k] : UR_BG[k]);
            Intent in = new Intent(c, UrineWidget.class); in.setAction(ACT_URINE); in.putExtra("v", k);
            v.setOnClickPendingIntent(UR_IDS[k], PendingIntent.getBroadcast(c, 140 + k, in, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        v.setTextViewText(R.id.ur_done, done);
        v.setTextViewText(R.id.ur_hint, done.length() > 0 ? "Saved" : "Tap the colour to log a visit");
        v.setOnClickPendingIntent(R.id.ur_head, WidgetUtil.open(c, 139, "water"));
        m.updateAppWidget(id, v);
    }

    /** A colour tapped: the visit is kept with its real time until the app opens and saves it (with the colour). */
    static boolean handleUrine(Context c, Intent i) {
        if (!ACT_URINE.equals(i.getAction())) return false;
        int lv = i.getIntExtra("v", -1);
        if (lv < 0 || lv > 3) return true;
        long now = System.currentTimeMillis();
        try {
            JSONArray visits = new JSONArray(prefs(c).getString("pendingVisits", "[]")), e = new JSONArray();
            e.put(now); e.put(lv); visits.put(e);
            JSONArray sig = new JSONArray(prefs(c).getString("pendingSig", "[]")), g = new JSONArray();
            g.put(now); g.put("urine"); g.put(lv); sig.put(g);
            prefs(c).edit().putString("pendingVisits", visits.toString()).putString("pendingSig", sig.toString()).apply();
            String why = WaterReminders.onUrine(c, lv, now);
            String line = "Logged: " + UR_WORDS[lv] + " urine at " + WidgetUtil.hm12(now) + (why.length() > 0 ? ". " + why : "");
            JSONObject l = new JSONObject(); l.put("ms", now); l.put("v", lv); l.put("line", line);
            prefs(c).edit().putString("urLast", l.toString()).apply();
            Toast.makeText(c, line, Toast.LENGTH_SHORT).show();
        } catch (Exception ex) { }
        refresh(c);
        return true;
    }
}
