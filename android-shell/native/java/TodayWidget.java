package com.atharva.dailylog.next;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.widget.RemoteViews;
import java.util.Locale;
import org.json.JSONObject;

/**
 * The Today widget (ask E, Part B #10): three rings, water today, to-dos done and sleep last night.
 * A tap anywhere opens Home. Data comes from the app (WidgetBridge.update) like the other widgets.
 */
public class TodayWidget extends android.appwidget.AppWidgetProvider {
    static final int WATER = Color.rgb(63, 120, 145);
    static final int TODOS = Color.rgb(64, 81, 59);
    static final int SLEEP = Color.rgb(90, 118, 184);

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (WidgetUtil.handle(c, i)) return;
        super.onReceive(c, i);
    }

    /** 0..1 of the ring, never below 0 or above 1. */
    static float part(double have, double goal) {
        if (goal <= 0) return 0f;
        double f = have / goal;
        return (float) Math.max(0, Math.min(1, f));
    }

    static String sleepText(int min) {
        if (min <= 0) return "-";
        int h = min / 60, m = min % 60;
        return h + "h" + (m > 0 ? String.format(Locale.US, " %02dm", m) : "");
    }

    static Bitmap ring(float f, int color, float dens) {
        int px = Math.round(56 * dens);
        Bitmap b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float sw = 7 * dens, pad = sw / 2 + dens;
        RectF r = new RectF(pad, pad, px - pad, px - pad);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(sw);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(Color.argb(46, Color.red(color), Color.green(color), Color.blue(color)));
        cv.drawArc(r, 0, 360, false, p);
        if (f > 0) {
            p.setColor(color);
            cv.drawArc(r, -90, Math.max(4f, 360f * f), false, p);
        }
        return b;
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        JSONObject d = WidgetUtil.data(c);
        int ml = d.optInt("waterMl", 0), goal = Math.max(500, d.optInt("goal", 2500));
        int done = d.optInt("done", 0), total = d.optInt("total", 0);
        int sleep = d.optInt("sleepMin", 0), sleepGoal = Math.max(60, d.optInt("sleepGoal", 480));
        float dens = c.getResources().getDisplayMetrics().density;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
        v.setImageViewBitmap(R.id.td_r1, ring(part(ml, goal), WATER, dens));
        v.setImageViewBitmap(R.id.td_r2, ring(total > 0 ? part(done, total) : 0f, TODOS, dens));
        v.setImageViewBitmap(R.id.td_r3, ring(part(sleep, sleepGoal), SLEEP, dens));
        v.setTextViewText(R.id.td_v1, ml >= 1000 ? String.format(Locale.US, "%.1f L", ml / 1000.0) : ml + " ml");
        v.setTextViewText(R.id.td_v2, total > 0 ? done + " of " + total : "None");
        v.setTextViewText(R.id.td_v3, sleepText(sleep));
        v.setContentDescription(R.id.td_root, "Today: water " + ml + " of " + goal + " ml, to-dos " + done + " of " + total
            + " done, sleep " + (sleep > 0 ? sleepText(sleep) : "not logged") + ". Opens Home.");
        v.setOnClickPendingIntent(R.id.td_root, WidgetUtil.open(c, 40, "home"));
        m.updateAppWidget(id, v);
    }
}
