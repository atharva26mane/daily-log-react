package com.atharva.dailylog.next;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;

/** The Urine widget: tap the colour (very light to dark) to log a bathroom visit without opening the app. */
public class UrineWidget extends android.appwidget.AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) Wp2Widgets.urine(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Wp2Widgets.handleUrine(c, i)) return;
        super.onReceive(c, i);
    }
}
