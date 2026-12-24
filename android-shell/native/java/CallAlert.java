package com.atharva.dailylog.next;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.KeyEvent;

/**
 * The buzz of a call-like alert: vibration only, never a sound. It vibrates as an alarm, so it also works when the
 * ringer is on silent. It stops by itself after the length you chose (30 s, 1 min, 2 min), when you tap the alert,
 * or, like an incoming call, when you press volume up or down (the alert itself stays on screen).
 * Do not disturb and "Quiet for today" are checked before (ReminderCore.showAs): then nothing vibrates.
 */
final class CallAlert {
    private static long until;                 // when the buzz ends by itself (Long.MAX_VALUE: until tapped)
    private static BroadcastReceiver volume;   // volume changed in another app while it buzzes
    private static Vibrator buzzing;           // the vibrator that started the buzz (in this copy of the app)
    static final String KEY_UNTIL = "callUntil", KEY_ID = "callId";
    static final String VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION";

    /** The app's own vibrator: the same one wherever the alert is started or stopped (a vibration can only be
     *  cancelled through the vibrator that started it, and an activity has a different one from the app). */
    static Vibrator vibrator(Context c) {
        try {
            Context app = c.getApplicationContext() != null ? c.getApplicationContext() : c;
            return Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) app.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) app.getSystemService(Context.VIBRATOR_SERVICE);
        } catch (Exception e) { return null; }
    }
    static boolean isVolumeKey(int code) { return code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN; }
    /** Is a call-like alert buzzing right now (in this process)? */
    static boolean isOn() { return System.currentTimeMillis() < until; }
    /** Also when an earlier copy of the app started it (the phone closed the app meanwhile). */
    static boolean isOn(Context c) {
        if (isOn()) return true;
        try { return System.currentTimeMillis() < WaterReminders.prefs(c).getLong(KEY_UNTIL, 0); } catch (Exception e) { return false; }
    }

    static void start(Context c, int secs, int id) {
        try {
            Vibrator v = vibrator(c);
            if (v == null || !v.hasVibrator()) return;
            v.cancel();
            VibrationEffect e = VibrationEffect.createWaveform(ReminderCore.callPattern(secs), ReminderCore.callRepeat(secs));
            vibrate(v, e);
            int s = ReminderCore.callSecs(secs);
            until = s == 0 ? Long.MAX_VALUE : System.currentTimeMillis() + s * 1000L;
            buzzing = v;
            // saved too: Samsung may close the app while it buzzes, and Snooze then runs in a new copy of the app
            WaterReminders.prefs(c).edit().putLong(KEY_UNTIL, Math.min(until, System.currentTimeMillis() + 30 * 60000L)).putInt(KEY_ID, id).apply();
            listen(c.getApplicationContext());
        } catch (Exception e) { }
    }
    /** Is it this alert's buzz? (With two alerts at once the newest one buzzes.) */
    static boolean isFor(Context c, int id) { try { return isOn(c) && WaterReminders.prefs(c).getInt(KEY_ID, 0) == id; } catch (Exception e) { return false; } }
    static void stop(Context c) {
        boolean saved = false;
        try { saved = System.currentTimeMillis() < WaterReminders.prefs(c).getLong(KEY_UNTIL, 0); } catch (Exception e) { }
        boolean here = isOn();
        until = 0;
        try { if (buzzing != null) buzzing.cancel(); } catch (Exception e) { }
        buzzing = null;
        try { Vibrator v = vibrator(c); if (v != null) v.cancel(); } catch (Exception e) { }
        // Started by an earlier copy of the app (closed by the phone meanwhile): cancel() cannot reach that buzz.
        // A new repeating alarm vibration always replaces the one going on, so start a near-silent one and stop it.
        if (saved || here) takeOver(c);
        try { WaterReminders.prefs(c).edit().remove(KEY_UNTIL).apply(); } catch (Exception e) { }
        unlisten(c.getApplicationContext());
    }
    private static void takeOver(Context c) {
        try {
            Vibrator v = vibrator(c);
            if (v == null || !v.hasVibrator()) return;
            vibrate(v, VibrationEffect.createWaveform(new long[] { 0, 1, 1000 }, 0));
            v.cancel();
        } catch (Exception e) { }
    }
    private static void vibrate(Vibrator v, VibrationEffect e) {
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
        else v.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
    }

    /** While it buzzes with the phone unlocked in another app, a volume press there still stops it. */
    private static synchronized void listen(Context app) {
        if (volume != null || app == null) return;
        volume = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { if (isOn()) stop(c); else unlisten(c.getApplicationContext()); }
        };
        try {
            if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(volume, new IntentFilter(VOLUME_CHANGED), Context.RECEIVER_EXPORTED);
            else app.registerReceiver(volume, new IntentFilter(VOLUME_CHANGED));
        } catch (Exception e) { volume = null; }
    }
    private static synchronized void unlisten(Context app) {
        if (volume == null || app == null) return;
        try { app.unregisterReceiver(volume); } catch (Exception e) { }
        volume = null;
    }
}
