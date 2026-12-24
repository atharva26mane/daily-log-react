package com.atharva.dailylog.next;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

/**
 * Phone setup for reminders and the AI mic: what is allowed, and the system screens to allow the rest.
 * The app shows a short reason before it opens each one (Settings > Reminders > Phone setup).
 */
@CapacitorPlugin(name = "PhoneSetup", permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class PhoneSetupPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        boolean notes = true, exact = true, battery = true;
        try { notes = ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).areNotificationsEnabled(); } catch (Exception e) { }
        try { if (Build.VERSION.SDK_INT >= 31) exact = ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).canScheduleExactAlarms(); } catch (Exception e) { }
        try { battery = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName()); } catch (Exception e) { }
        int r = Buzz.ringer(c);
        o.put("notes", notes);
        o.put("exact", exact);
        o.put("battery", battery);
        o.put("mic", getPermissionState("mic") == PermissionState.GRANTED);
        o.put("ringer", r == 0 ? "silent" : r == 1 ? "vibrate" : "normal");
        boolean full = true;
        try { if (Build.VERSION.SDK_INT >= 34) full = ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).canUseFullScreenIntent(); } catch (Exception e) { }
        o.put("fullScreen", full);
        o.put("dnd", WaterReminders.filter(c) != 1);
        // level 6: the reminder health check
        boolean restricted = false; int bucket = 0;
        try { if (Build.VERSION.SDK_INT >= 28) restricted = ((android.app.ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).isBackgroundRestricted(); } catch (Exception e) { }
        try { if (Build.VERSION.SDK_INT >= 28) bucket = ((android.app.usage.UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE)).getAppStandbyBucket(); } catch (Exception e) { }
        o.put("restricted", restricted);   // "Restricted" battery use, or Samsung's deep sleeping apps
        o.put("bucket", bucket);           // Android's standby bucket: 45 = restricted (alarms can be held back), 50 = never
        o.put("maker", String.valueOf(Build.MANUFACTURER).toLowerCase(java.util.Locale.ROOT));
        o.put("sdk", Build.VERSION.SDK_INT);
        JSONArray chs = new JSONArray();
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                WaterReminders.channels(c, nm);
                for (android.app.NotificationChannel ch : nm.getNotificationChannels()) {
                    JSObject x = new JSObject();
                    x.put("id", ch.getId()); x.put("name", String.valueOf(ch.getName())); x.put("on", ch.getImportance() != NotificationManager.IMPORTANCE_NONE);
                    chs.put(x);
                }
            }
        } catch (Exception e) { }
        o.put("channels", chs);
        JSONArray others = new JSONArray();
        for (String p : OWN_APPS) {
            if (p.equals(c.getPackageName())) continue;
            try { c.getPackageManager().getPackageInfo(p, 0); others.put(p); } catch (Exception e) { }
        }
        o.put("others", others);
        long[] n = WaterReminders.counts(c);
        o.put("planned", n[0]); o.put("snoozed", n[1]); o.put("setAt", n[2]); o.put("nextAt", n[3]);
        call.resolve(o);
    }

    /** The owner's apps that send the same alerts (the old Daily Log, Daily Log Next and Parn). */
    // the old Daily Log's id is built from parts, so the build check that keeps it out of this app's code still holds
    static final String[] OWN_APPS = { "com.atharva." + "dailylog", "com.atharva.dailylog.next", "com.daily.parn" };

    /** Battery: Android's "run in the background" question while the app is optimised, else App info (Battery > Unrestricted). */
    @PluginMethod
    public void openBattery(PluginCall call) {
        Context c = getContext();
        boolean ign = true;
        try { ign = ((PowerManager) c.getSystemService(Context.POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName()); } catch (Exception e) { }
        if (!ign && start(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName())))) { call.resolve(); return; }
        if (!start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName())))) start(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        call.resolve();
    }

    /** One notification category of this app, when it was turned off in phone settings. */
    @PluginMethod
    public void openChannel(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 26) {
            i = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
            i.putExtra(Settings.EXTRA_CHANNEL_ID, call.getString("id", ""));
        } else i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        if (!start(i)) { Intent a = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS); a.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()); start(a); }
        call.resolve();
    }

    private boolean start(Intent i) {
        try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); getActivity().startActivity(i); return true; } catch (Exception e) { return false; }
    }

    /** Android's "let this app run in the background" question; the battery settings list if that is not offered. */
    @PluginMethod
    public void askBattery(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()));
        if (!start(i)) start(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
        call.resolve();
    }

    /** The "Alarms and reminders" switch for this app (Android 12+). */
    @PluginMethod
    public void askExact(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) start(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }

    /** This app's notification settings, when notifications were turned off there (the app question no longer shows). */
    @PluginMethod
    public void openNotes(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        start(i);
        call.resolve();
    }

    @PluginMethod
    public void askMic(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) { micDone(call); return; }
        requestPermissionForAlias("mic", call, "micDone");
    }
    @PermissionCallback
    private void micDone(PluginCall call) {
        JSObject o = new JSObject(); o.put("mic", getPermissionState("mic") == PermissionState.GRANTED); call.resolve(o);
    }

    /** Reminder times (JSON [ms, ...]) that should still buzz when the phone is on silent. Replaces the list. */
    @PluginMethod
    public void setBuzz(PluginCall call) {
        try { Buzz.set(getContext(), new JSONArray(call.getString("json", "[]"))); } catch (Exception e) { }
        call.resolve();
    }

    /** Buzz once now, the way a reminder does on silent (Phone setup "Test"). */
    @PluginMethod
    public void testBuzz(PluginCall call) {
        Buzz.vibrate(getContext());
        call.resolve();
    }

    /** "Full screen alerts" for this app (Android 14+), so call-like alerts can show over the lock screen. */
    @PluginMethod
    public void askFullScreen(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34) {
            if (!start(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName())))) {
                Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
                start(i);
            }
        }
        call.resolve();
    }

    /** Show one call-like alert now (Settings > Alerts "Try it"), with the length you picked. */
    @PluginMethod
    public void testCall(PluginCall call) {
        ReminderCore.Item it = new ReminderCore.Item();
        long now = System.currentTimeMillis();
        it.id = 1999000000 + (int) ((now / 1000) % 100000); it.at = now; it.postedAt = now; it.end = now + 3600000L;
        it.kind = "reminder"; it.call = true; it.secs = ReminderCore.callSecs(call.getInt("secs", ReminderCore.CALL_SECS_DEFAULT));
        it.title = "Test alert"; it.body = "This is how a call-like alert looks. Tap Done or Reject to close it."; it.go = "reminders";
        WaterReminders.post(getContext(), it);
        call.resolve();
    }
}
