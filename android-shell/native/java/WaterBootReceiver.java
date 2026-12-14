package com.atharva.dailylog.next;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart (or an app update) the alarm is gone: set it again from the saved plan, dropping what is stale. Also on a clock or time zone change. */
public class WaterBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i == null ? null : i.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || "android.intent.action.QUICKBOOT_POWERON".equals(a)) { WaterReminders.onBoot(c); Buzz.onBoot(c); }
        // the clock was set by hand, or the phone moved to another time zone (travel, daylight saving)
        else if (Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            // the new zone, also in a process that was already running (its cached default can be the old one)
            String tz = i.getStringExtra("time-zone");
            if (Intent.ACTION_TIMEZONE_CHANGED.equals(a)) java.util.TimeZone.setDefault(tz != null ? java.util.TimeZone.getTimeZone(tz) : null);
            WaterReminders.onTimeChange(c); Buzz.onBoot(c);
        }
    }
}
