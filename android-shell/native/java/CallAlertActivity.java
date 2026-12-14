package com.atharva.dailylog.next;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/**
 * A call-like alert: full screen, also over the lock screen, with big "Drank it" (or "Done") and "Snooze" buttons.
 * The phone vibrates (CallAlert) until the chosen length runs out or you tap anywhere here. Never a sound.
 */
public class CallAlertActivity extends Activity {
    static Intent intent(Context c, ReminderCore.Item it) {
        Intent i = new Intent(c, CallAlertActivity.class);
        try { i.putExtra("item", WaterReminders.itemJson(it).toString()); } catch (Exception e) { }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return i;
    }

    private ReminderCore.Item item;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            // over the lock screen, like an alarm clock: no unlock is asked, so the buttons work at once on a phone with a PIN
            setShowWhenLocked(true); setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        show(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); show(i); }

    private void show(Intent in) {
        try { item = WaterReminders.itemFrom(new JSONObject(in.getStringExtra("item"))); } catch (Exception e) { item = null; }
        if (item == null) { finish(); return; }
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        // the app's Forest colours; in dark mode a deep green page with light text
        int bg = night ? Color.rgb(24, 32, 22) : Color.rgb(253, 248, 227);
        int fg = night ? Color.rgb(241, 238, 220) : Color.rgb(64, 81, 59);
        int sub = night ? Color.rgb(190, 200, 182) : Color.rgb(107, 122, 100);
        int primary = night ? Color.rgb(157, 192, 139) : Color.rgb(64, 81, 59);
        int onPrimary = night ? Color.rgb(24, 32, 22) : Color.rgb(253, 248, 227);
        float d = getResources().getDisplayMetrics().density;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(bg);
        root.setPadding((int) (28 * d), (int) (96 * d), (int) (28 * d), (int) (48 * d));

        TextView kicker = text(item.sip() ? "Daily Log Next · water" : "Daily Log Next · reminder", 14, sub, false);
        TextView title = text(item.title, 30, fg, true);
        title.setPadding(0, (int) (12 * d), 0, 0);
        TextView body = text(item.body, 20, fg, false);
        body.setPadding(0, (int) (16 * d), 0, 0);
        root.addView(kicker); root.addView(title); root.addView(body);

        View gap = new View(this);
        root.addView(gap, new LinearLayout.LayoutParams(1, 0, 1f));

        boolean drinks = WaterReminders.drinks(item);
        Button main = button(drinks ? "Drank it" : "Done", primary, onPrimary, 0, d);
        Button snooze = button(WaterReminders.snoozeText(item), Color.TRANSPARENT, fg, fg, d);
        main.setOnClickListener(v -> send(drinks ? WaterReminders.ACT_DRANK : WaterReminders.ACT_DONE));
        snooze.setOnClickListener(v -> send(WaterReminders.ACT_SNOOZE));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (72 * d));
        root.addView(main, lp);
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (64 * d));
        lp2.topMargin = (int) (14 * d);
        root.addView(snooze, lp2);
        setContentView(root);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s == null ? "" : s); t.setTextSize(sp); t.setTextColor(color); t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    private Button button(String s, int fill, int color, int stroke, float d) {
        Button btn = new Button(this);
        btn.setText(s); btn.setAllCaps(false); btn.setTextSize(22); btn.setTextColor(color); btn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill); g.setCornerRadius(36 * d);
        if (stroke != 0) g.setStroke((int) (2 * d), stroke);
        btn.setBackground(g);
        return btn;
    }

    /** A tap anywhere stops the vibration; the alert stays until you pick a button. */
    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_DOWN) CallAlert.stop(this);
        return super.dispatchTouchEvent(e);
    }

    /** Volume up or down, like an incoming call: the vibration stops, the alert stays with its buttons. */
    @Override
    public boolean onKeyDown(int code, KeyEvent e) {
        if (CallAlert.isVolumeKey(code)) { CallAlert.stop(this); return true; }
        return super.onKeyDown(code, e);
    }
    @Override
    public boolean onKeyUp(int code, KeyEvent e) {
        if (CallAlert.isVolumeKey(code)) return true;
        return super.onKeyUp(code, e);
    }

    private void send(String act) {
        Intent i = new Intent(this, WaterAlarmReceiver.class); i.setAction(act);
        try { i.putExtra("item", WaterReminders.itemJson(item).toString()); } catch (Exception e) { }
        sendBroadcast(i);
        finish();
    }
}
