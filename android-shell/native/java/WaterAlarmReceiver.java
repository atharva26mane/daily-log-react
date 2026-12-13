package com.atharva.dailylog.next;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The plan alarm rang, Snooze was tapped on a reminder, or a reminder should buzz on silent. Works with the app closed. */
public class WaterAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i == null ? null : i.getAction();
        if (WaterReminders.ACT_FIRE.equals(a)) WaterReminders.onFire(c);
        else if (WaterReminders.ACT_SNOOZE.equals(a)) WaterReminders.onSnooze(c, i);
        else if (Buzz.ACT.equals(a)) Buzz.onFire(c);
    }
}
