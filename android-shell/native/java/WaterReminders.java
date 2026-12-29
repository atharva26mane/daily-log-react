package com.atharva.dailylog.next;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Water-plan reminders that run on the phone itself, so Snooze and the boot re-arm work with the app closed.
 * Rules live in ReminderCore (tested on a JVM). This class stores the state, sets one alarm and shows notifications.
 */
public class WaterReminders {
    static final String PREFS = "dl_wp2", CH = "water_plan";
    static final String ACT_FIRE = "com.atharva.dailylog.next.WP2_FIRE", ACT_SNOOZE = "com.atharva.dailylog.next.WP2_SNOOZE";
    static final String ACT_DRANK = "com.atharva.dailylog.next.WP2_DRANK", ACT_DONE = "com.atharva.dailylog.next.WP2_DONE", ACT_STOP = "com.atharva.dailylog.next.WP2_STOP", ACT_REJECT = "com.atharva.dailylog.next.WP2_REJECT";
    static final String CH_REM = "reminders_phone", CH_CALL = "call_alerts", CH_QUIET = "quiet_alerts";
    static final int ALARM_CODE = 7001;
    static final String EXTRA_ITEM = "dl_item";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    // ---------- storage ----------
    static JSONObject itemJson(ReminderCore.Item i) throws Exception {
        JSONObject o = new JSONObject(); o.put("id", i.id); o.put("at", i.at); o.put("end", i.end); o.put("ml", i.ml); o.put("title", i.title); o.put("body", i.body); o.put("posted", i.postedAt);
        o.put("kind", i.kind); o.put("call", i.call); o.put("secs", i.secs); o.put("mark", i.mark); o.put("go", i.go); o.put("quietEnd", i.quietEnd);
        o.put("src", i.src); o.put("once", i.once); o.put("rep", i.rep); o.put("hm", i.hm); return o;
    }
    static ReminderCore.Item itemFrom(JSONObject o) {
        ReminderCore.Item i = new ReminderCore.Item();
        i.id = o.optInt("id"); i.at = o.optLong("at"); i.end = o.optLong("end", Long.MAX_VALUE); i.ml = o.optInt("ml"); i.title = o.optString("title", ""); i.body = o.optString("body", ""); i.postedAt = o.optLong("posted", 0);
        i.kind = o.optString("kind", "water"); i.call = o.optBoolean("call", false); i.secs = ReminderCore.callSecs(o.optInt("secs", ReminderCore.CALL_SECS_DEFAULT));
        i.mark = o.optInt("mark", 0); i.go = o.optString("go", "water"); i.quietEnd = o.optLong("quietEnd", 0);
        i.src = o.optString("src", ""); i.once = o.optString("once", ""); i.rep = o.optInt("rep", 0) & 127; i.hm = o.optInt("hm", -1);
        if (i.hm < 0 || i.hm >= 1440) { i.hm = -1; i.rep = 0; }
        return i;
    }
    static ReminderCore.State load(Context c) {
        ReminderCore.State s = new ReminderCore.State();
        try {
            JSONObject o = new JSONObject(prefs(c).getString("state", "{}"));
            JSONArray a = o.optJSONArray("list"), b = o.optJSONArray("snoozes"), f = o.optJSONArray("fired"), on = o.optJSONArray("once"), an = o.optJSONArray("answered");
            for (int k = 0; an != null && k < an.length(); k++) { JSONArray e = an.getJSONArray(k); s.answered.add(new long[]{e.getLong(0), e.getLong(1), e.getLong(2), e.getLong(3)}); }
            for (int k = 0; on != null && k < on.length(); k++) s.onceFired.add(on.getString(k));
            for (int k = 0; a != null && k < a.length(); k++) s.list.add(itemFrom(a.getJSONObject(k)));
            for (int k = 0; b != null && k < b.length(); k++) s.snoozes.add(itemFrom(b.getJSONObject(k)));
            for (int k = 0; f != null && k < f.length(); k++) { JSONArray e = f.getJSONArray(k); s.fired.add(new long[]{e.getLong(0), e.getLong(1)}); }
        } catch (Exception e) { }
        return s;
    }
    static void save(Context c, ReminderCore.State s) {
        try {
            JSONObject o = new JSONObject(); JSONArray a = new JSONArray(), b = new JSONArray(), f = new JSONArray();
            for (ReminderCore.Item i : s.list) a.put(itemJson(i));
            for (ReminderCore.Item i : s.snoozes) b.put(itemJson(i));
            for (long[] e : s.fired) { JSONArray x = new JSONArray(); x.put(e[0]); x.put(e[1]); f.put(x); }
            JSONArray on = new JSONArray(); for (String k : s.onceFired) on.put(k);
            o.put("list", a); o.put("snoozes", b); o.put("fired", f); o.put("once", on);
            JSONArray an = new JSONArray(); for (long[] e : s.answered) { JSONArray x = new JSONArray(); for (long v : e) x.put(v); an.put(x); }
            o.put("answered", an);
            prefs(c).edit().putString("state", o.toString()).apply();
        } catch (Exception e) { }
    }
    static JSONObject plan2(Context c) { try { return new JSONObject(prefs(c).getString("plan2", "{}")); } catch (Exception e) { return new JSONObject(); } }
    /** Water the website knows about (last push) plus water added from the widgets that the app has not saved yet. */
    static List<ReminderCore.Log> logs(Context c, JSONObject p) {
        List<ReminderCore.Log> l = new ArrayList<ReminderCore.Log>();
        try { JSONArray a = p.optJSONArray("logs"); for (int k = 0; a != null && k < a.length(); k++) { JSONArray e = a.getJSONArray(k); l.add(new ReminderCore.Log(e.getLong(0), e.getInt(1))); } } catch (Exception e) { }
        try { JSONArray a = WidgetUtil.pending(c); for (int k = 0; k < a.length(); k++) { JSONArray e = a.getJSONArray(k); l.add(new ReminderCore.Log(e.getLong(0), e.getInt(1))); } } catch (Exception e) { }
        return l;
    }

    // ---------- alarm ----------
    static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, WaterAlarmReceiver.class); i.setAction(ACT_FIRE);
        return PendingIntent.getBroadcast(c, ALARM_CODE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static void arm(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = alarmIntent(c); am.cancel(pi);
            long now = System.currentTimeMillis(), at = ReminderCore.nextAt(load(c), now);
            if (at <= 0) return;
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (Exception e) { }
    }

    // ---------- calls from the website (through Wp2BridgePlugin) ----------
    /** A fresh plan. Snoozed reminders are not touched. */
    static void set(Context c, JSONArray items) { set(c, items, null); }
    /** live: every reminder that exists now ("<tag>:<version>"); snoozes of deleted or changed ones go. null = not sent (older page). */
    static synchronized void set(Context c, JSONArray items, JSONArray live) {
        List<ReminderCore.Item> fresh = new ArrayList<ReminderCore.Item>();
        for (int k = 0; items != null && k < items.length(); k++) { JSONObject o = items.optJSONObject(k); if (o != null && o.optLong("at") > 0) fresh.add(itemFrom(o)); }
        List<String> lv = null;
        if (live != null) { lv = new ArrayList<String>(); for (int k = 0; k < live.length(); k++) lv.add(live.optString(k, "")); }
        save(c, ReminderCore.setList(load(c), fresh, System.currentTimeMillis(), lv));
        prefs(c).edit().putLong("setAt", System.currentTimeMillis()).apply();
        arm(c);
        closeStale(c, lv, System.currentTimeMillis());
    }
    /** How many reminders the phone holds (planned and snoozed), and when the app last sent them. For the health check. */
    static long[] counts(Context c) { ReminderCore.State s = load(c); return new long[] { s.list.size(), s.snoozes.size(), prefs(c).getLong("setAt", 0), ReminderCore.nextAt(s, System.currentTimeMillis()) }; }
    /** The clock or the time zone changed: repeating reminders go back to their local time, then the alarm is set again. */
    static synchronized void onTimeChange(Context c) {
        save(c, ReminderCore.retime(load(c), System.currentTimeMillis(), java.util.TimeZone.getDefault()));
        arm(c);
    }

    /** Today's goal is reached, counting water from the widgets and buttons that the app has not saved yet. */
    static boolean goalMet(Context c, JSONObject p, long now) {
        JSONObject w = WidgetUtil.data(c);  // its waterMl starts at 0 on a new 4 AM day
        int goal = w.optInt("goal", 0);
        if (WidgetUtil.dayKey(now).equals(p.optString("key", ""))) goal = Math.max(goal, p.optInt("goal", 0)); // the plan's goal can be higher (heat, activity)
        return goal > 0 && w.optInt("waterMl", 0) >= goal;
    }
    /** Alerts turned off on this phone: the list and the snoozes go, and so does an alert on screen or buzzing now. */
    static synchronized void off(Context c) {
        save(c, ReminderCore.off(load(c)));
        arm(c);
        for (ReminderCore.Item i : showing(c)) cancel(c, i.id);
        CallAlert.stop(c);
        CallAlertActivity.closeAll();
    }
    /** Alerts still in the notifications whose reminder was deleted, done or changed, or whose water you drank: they close. */
    static void closeStale(Context c, List<String> live, long now) {
        List<ReminderCore.Log> l = logs(c, plan2(c));
        for (ReminderCore.Item i : showing(c)) {
            if (!ReminderCore.stale(i, live, l, now)) continue;
            cancel(c, i.id);
            if (CallAlert.isFor(c, i.id)) CallAlert.stop(c);
            CallAlertActivity.over(i.id);
        }
    }

    // ---------- alarm rang / snooze tapped / phone restarted ----------
    static synchronized void onFire(Context c) {
        long now = System.currentTimeMillis();
        JSONObject p = plan2(c);
        ReminderCore.Fired f = ReminderCore.fire(load(c), now, logs(c, p), p.optLong("pushedAt", 0), java.util.TimeZone.getDefault(), goalMet(c, p, now));
        save(c, f.state);
        for (ReminderCore.Item i : f.post) { if (i.postedAt <= 0) i.postedAt = now; post(c, i); }
        arm(c);
        Wp2Widgets.refresh(c);
    }
    /** The reminder a notification button belongs to (new apps send it whole; older notifications had loose extras). */
    static ReminderCore.Item shownItem(Intent in) {
        String j = in.getStringExtra("item");
        if (j != null) { try { return itemFrom(new JSONObject(j)); } catch (Exception e) { } }
        ReminderCore.Item shown = new ReminderCore.Item();
        shown.id = in.getIntExtra("id", 0); shown.at = in.getLongExtra("at", 0); shown.end = in.getLongExtra("end", Long.MAX_VALUE);
        shown.ml = in.getIntExtra("ml", 0); shown.title = in.getStringExtra("title"); shown.body = in.getStringExtra("body"); shown.postedAt = in.getLongExtra("posted", 0);
        if (shown.title == null) shown.title = ""; if (shown.body == null) shown.body = "";
        return shown;
    }
    static void cancel(Context c, int id) { try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id); } catch (Exception e) { } }

    static synchronized void onSnooze(Context c, Intent in) {
        ReminderCore.Item shown = shownItem(in);
        CallAlert.stop(c);
        save(c, ReminderCore.snooze(load(c), shown, System.currentTimeMillis(), in.getIntExtra("mins", 0)));
        cancel(c, shown.id);
        arm(c);
        CallAlertActivity.over(shown.id);
    }
    /** "Reject", like declining a call: the buzz stops, the alert and its notification go, nothing is logged, it does not come back. */
    static synchronized void onReject(Context c, Intent in) {
        ReminderCore.Item shown = shownItem(in);
        CallAlert.stop(c);
        cancel(c, shown.id);
        save(c, ReminderCore.reject(load(c), shown, System.currentTimeMillis()));
        arm(c);
        CallAlertActivity.over(shown.id);
    }
    /** Is this showing of the alert over (rejected, done, drunk)? The phone can open an old alert page again after it closed the app. */
    static boolean over(Context c, ReminderCore.Item it) { return ReminderCore.answered(load(c), it); }
    /** Call-like alerts whose notification still waits for an answer. */
    static List<ReminderCore.Item> showing(Context c) {
        List<ReminderCore.Item> l = new ArrayList<ReminderCore.Item>();
        try {
            for (android.service.notification.StatusBarNotification s : ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).getActiveNotifications()) {
                String j = s.getNotification().extras.getString(EXTRA_ITEM);
                if (j != null) l.add(itemFrom(new JSONObject(j)));
            }
        } catch (Exception e) { }
        return l;
    }
    /** "Drank it": the water is logged without opening the app (saved by the app when it opens), the alert goes. */
    static synchronized void onDrank(Context c, Intent in) {
        ReminderCore.Item shown = shownItem(in);
        CallAlert.stop(c);
        cancel(c, shown.id);
        ReminderCore.State s = load(c);
        boolean again = ReminderCore.answered(s, shown);  // a double tap logs the water once
        save(c, ReminderCore.done(s, shown, System.currentTimeMillis()));
        if (shown.ml > 0 && !again) WidgetUtil.addWater(c, shown.ml);
        arm(c);
        CallAlertActivity.over(shown.id);
        Wp2Widgets.refresh(c);
    }
    /** "Done" on a reminder or to-do alert, or the alert was swiped away: stop the buzz and close it. */
    static synchronized void onDone(Context c, Intent in) {
        ReminderCore.Item shown = shownItem(in);
        CallAlert.stop(c);
        cancel(c, shown.id);
        save(c, ReminderCore.done(load(c), shown, System.currentTimeMillis()));
        arm(c);
        CallAlertActivity.over(shown.id);
    }
    static synchronized void onBoot(Context c) {
        save(c, ReminderCore.boot(load(c), System.currentTimeMillis()));
        arm(c);
        Wp2Widgets.refresh(c);
    }

    // ---------- notification ----------
    static int filter(Context c) {
        try { return ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).getCurrentInterruptionFilter(); } catch (Exception e) { return 1; }
    }
    static void channels(Context c, NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26) return;
        nm.createNotificationChannel(new NotificationChannel(CH, "Water plan", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(CH_REM, "Reminders and to-dos", NotificationManager.IMPORTANCE_HIGH));
        NotificationChannel call = new NotificationChannel(CH_CALL, "Call-like alerts", NotificationManager.IMPORTANCE_HIGH);
        call.setSound(null, null); call.enableVibration(false); // the alert vibrates by itself, for as long as you chose
        call.setDescription("Full screen, vibration only, no sound");
        call.setBypassDnd(false);
        nm.createNotificationChannel(call);
        NotificationChannel quiet = new NotificationChannel(CH_QUIET, "Silent alerts (Do not disturb)", NotificationManager.IMPORTANCE_LOW);
        quiet.setSound(null, null); quiet.enableVibration(false);
        nm.createNotificationChannel(quiet);
    }
    static PendingIntent action(Context c, String act, ReminderCore.Item it, int slot) {
        Intent i = new Intent(c, WaterAlarmReceiver.class); i.setAction(act);
        try { i.putExtra("item", itemJson(it).toString()); } catch (Exception e) { }
        i.putExtra("id", it.id);
        return PendingIntent.getBroadcast(c, it.id * 8 + slot, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** Water and bottle steps get "Drank it" (logs the water), reminders and to-dos get "Done". */
    static boolean drinks(ReminderCore.Item it) { return it.sip() && it.ml > 0; }
    static String snoozeText(ReminderCore.Item it) { return "Snooze " + ReminderCore.snoozeMin(it.kind) + " min"; }

    static void post(Context c, ReminderCore.Item it) {
        try {
            if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return;
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            channels(c, nm);
            int show = ReminderCore.showAs(it, filter(c), System.currentTimeMillis());
            String ch = show == ReminderCore.SHOW_SILENT ? CH_QUIET : show == ReminderCore.SHOW_CALL ? CH_CALL : it.sip() ? CH : CH_REM;
            android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, ch) : new android.app.Notification.Builder(c);
            b.setSmallIcon(c.getApplicationInfo().icon).setContentTitle(it.title).setContentText(it.body)
                .setStyle(new android.app.Notification.BigTextStyle().bigText(it.body))
                .setAutoCancel(true).setContentIntent(WidgetUtil.open(c, 7000 + Math.abs(it.id % 500), it.go))
                .setDeleteIntent(action(c, ACT_STOP, it, 3));
            if (drinks(it)) b.addAction(0, "Drank it", action(c, ACT_DRANK, it, 1)); else b.addAction(0, "Done", action(c, ACT_DONE, it, 2));
            b.addAction(0, snoozeText(it), action(c, ACT_SNOOZE, it, 0));
            if (it.call) b.addAction(0, "Reject", action(c, ACT_REJECT, it, 5)); // Android shows three buttons
            android.os.Bundle x = new android.os.Bundle(); x.putString(EXTRA_ITEM, itemJson(it).toString()); b.addExtras(x);
            if (show == ReminderCore.SHOW_SILENT) b.setOnlyAlertOnce(true);
            if (show == ReminderCore.SHOW_CALL) {
                Intent full = CallAlertActivity.intent(c, it);
                PendingIntent fp = PendingIntent.getActivity(c, it.id * 8 + 4, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                b.setCategory(android.app.Notification.CATEGORY_ALARM).setFullScreenIntent(fp, true).setContentIntent(fp)
                    .setAutoCancel(false);  // a tap opens the alert page; the notification stays until you answer it there
                if (Build.VERSION.SDK_INT < 26) b.setPriority(android.app.Notification.PRIORITY_MAX);
            }
            nm.notify(it.id, b.build());
            if (show == ReminderCore.SHOW_CALL) CallAlert.start(c, it.secs, it.id);       // vibration only, also on silent
            else if (show == ReminderCore.SHOW_NORMAL) Buzz.ifSilent(c);
        } catch (Exception e) { android.util.Log.e("DailyLogNext", "alert not shown: " + it.id, e); }
    }

    // ---------- the Urine widget ----------
    /** A visit logged on the widget: the next water sip and bottle step move (darker: sooner; very light and often: later). */
    static synchronized String onUrine(Context c, int level, long now) {
        int recent = ReminderCore.recentVisits(visitTimes(c), now);
        save(c, ReminderCore.urineShift(load(c), level, recent, now));
        arm(c);
        String why = ReminderCore.urineWhy(level, recent, WidgetUtil.hm12(now));
        try {
            JSONObject n = new JSONObject(); n.put("ms", now); n.put("level", level); n.put("recent", recent); n.put("why", why);
            prefs(c).edit().putString("urNudge", n.toString()).apply();
        } catch (Exception e) { }
        return why;
    }
    /** Visit times: from the app's last push (today's visits) and from the widget since then. */
    static long[] visitTimes(Context c) {
        List<Long> t = new ArrayList<Long>();
        try { JSONArray a = plan2(c).optJSONArray("visits"); for (int k = 0; a != null && k < a.length(); k++) t.add(a.getLong(k)); } catch (Exception e) { }
        try { JSONArray a = new JSONArray(prefs(c).getString("pendingVisits", "[]")); for (int k = 0; k < a.length(); k++) t.add(a.getJSONArray(k).getLong(0)); } catch (Exception e) { }
        long[] out = new long[t.size()]; for (int k = 0; k < out.length; k++) out[k] = t.get(k);
        return out;
    }
}
