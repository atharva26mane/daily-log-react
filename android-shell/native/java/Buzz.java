package com.atharva.dailylog.next;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import org.json.JSONArray;

/**
 * Reminders still buzz when the phone is on silent. A notification does not vibrate in silent mode, so at each
 * reminder time this alarm vibrates the phone itself (as an alarm), only when the ringer is on silent: in vibrate and
 * normal mode the notification's own channel already vibrates. Works with the app closed and after a restart.
 * Rules (which time next, when to buzz) are in ReminderCore and tested on a JVM.
 */
final class Buzz {
    static final String PREFS = "dl_buzz", ACT = "com.atharva.dailylog.next.BUZZ";
    static final int CODE = 7101;
    static final long[] PATTERN = { 0, 400, 200, 400 };

    static long[] times(Context c) {
        try {
            JSONArray a = new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("times", "[]"));
            long[] t = new long[a.length()];
            for (int k = 0; k < a.length(); k++) t[k] = a.getLong(k);
            return t;
        } catch (Exception e) { return new long[0]; }
    }
    static void save(Context c, long[] t) {
        JSONArray a = new JSONArray(); for (long x : t) a.put(x);
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("times", a.toString()).apply();
    }

    /** The app sent the reminder times it scheduled (ms). Replaces the list. */
    static void set(Context c, JSONArray a) {
        long[] t = new long[a == null ? 0 : a.length()];
        for (int k = 0; k < t.length; k++) t[k] = a.optLong(k);
        save(c, ReminderCore.buzzKeep(t, System.currentTimeMillis()));
        arm(c);
    }

    static PendingIntent intent(Context c) {
        Intent i = new Intent(c, WaterAlarmReceiver.class); i.setAction(ACT);
        return PendingIntent.getBroadcast(c, CODE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static void arm(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = intent(c); am.cancel(pi);
            long at = ReminderCore.nextBuzz(times(c), System.currentTimeMillis());
            if (at <= 0) return;
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (Exception e) { }
    }

    /** The alarm rang: buzz if on silent, drop the past times, set the next one. */
    static void onFire(Context c) {
        ifSilent(c);
        save(c, ReminderCore.buzzKeep(times(c), System.currentTimeMillis()));
        arm(c);
    }
    static void onBoot(Context c) {
        save(c, ReminderCore.buzzKeep(times(c), System.currentTimeMillis()));
        arm(c);
    }

    static int ringer(Context c) {
        try { return ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).getRingerMode(); } catch (Exception e) { return AudioManager.RINGER_MODE_NORMAL; }
    }
    /** Vibrate now when the ringer is on silent (a reminder notification was just shown). */
    static void ifSilent(Context c) {
        if (ReminderCore.buzzInMode(ringer(c))) vibrate(c);
    }
    static void vibrate(Context c) {
        try {
            Vibrator v = Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            VibrationEffect e = VibrationEffect.createWaveform(PATTERN, -1);
            if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            else v.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        } catch (Exception e) { }
    }
}
