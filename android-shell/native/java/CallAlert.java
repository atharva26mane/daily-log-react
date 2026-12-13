package com.atharva.dailylog.next;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * The buzz of a call-like alert: vibration only, never a sound. It vibrates as an alarm, so it also works when the
 * ringer is on silent. It stops by itself after the length you chose (30 s, 1 min, 2 min) or when you tap the alert.
 * Do not disturb is checked before (ReminderCore.showAs): then nothing vibrates.
 */
final class CallAlert {
    static Vibrator vibrator(Context c) {
        try {
            return Build.VERSION.SDK_INT >= 31
                ? ((VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        } catch (Exception e) { return null; }
    }
    static void start(Context c, int secs) {
        try {
            Vibrator v = vibrator(c);
            if (v == null || !v.hasVibrator()) return;
            v.cancel();
            VibrationEffect e = VibrationEffect.createWaveform(ReminderCore.callPattern(secs), ReminderCore.callRepeat(secs));
            if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            else v.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        } catch (Exception e) { }
    }
    static void stop(Context c) {
        try { Vibrator v = vibrator(c); if (v != null) v.cancel(); } catch (Exception e) { }
    }
}
