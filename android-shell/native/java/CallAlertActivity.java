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
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/**
 * A call-like alert: full screen, also over the lock screen, with "Drank it" (or "Done"), "Snooze" and a red "Reject".
 * The phone vibrates (CallAlert) until the chosen length runs out or you tap anywhere here. Never a sound.
 */
public class CallAlertActivity extends Activity {
    static Intent intent(Context c, ReminderCore.Item it) {
        Intent i = new Intent(c, CallAlertActivity.class);
        try { i.putExtra("item", WaterReminders.itemJson(it).toString()); } catch (Exception e) { }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return i;
    }

    /** The alert page on screen (it lives in the same copy of the app as the buttons' receiver). */
    private static CallAlertActivity open;
    /** Alerts you left with Back: they wait in the notifications and do not come on screen by themselves again. */
    private static final List<Integer> aside = new ArrayList<Integer>();

    private ReminderCore.Item item;
    private long shownAt;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Runnable dim = () -> getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

    /** This alert was answered (here or on its notification): its page closes, or shows the other alert still waiting. */
    static void over(int id) {
        CallAlertActivity a = open;
        if (a != null) a.runOnUiThread(() -> { if (a.item != null && a.item.id == id) a.next(id); });
    }

    /** Alerts were turned off: the page closes, whatever it shows. */
    static void closeAll() {
        CallAlertActivity a = open;
        if (a != null) a.runOnUiThread(() -> { a.item = null; a.finish(); });
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        open = this;
        if (Build.VERSION.SDK_INT >= 27) {
            // over the lock screen, like an alarm clock: no unlock is asked, so the buttons work at once on a phone with a PIN
            setShowWhenLocked(true); setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        show(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); show(i); }

    @Override
    protected void onDestroy() {
        clock.removeCallbacks(dim);
        closeWeb();
        if (open == this) open = null;
        super.onDestroy();
    }

    private void show(Intent in) {
        ReminderCore.Item it;
        try { it = WaterReminders.itemFrom(new JSONObject(in.getStringExtra("item"))); } catch (Exception e) { finish(); return; }
        // the phone can open an old page again after it closed the app: an answered alert must not show a second time
        if (WaterReminders.over(this, it)) next(it.id); else show(it);
    }

    /** The other call-like alert that still waits for an answer takes the page; with none left the page closes. */
    private void next(int answered) {
        List<Integer> skip = new ArrayList<Integer>(aside);
        skip.add(answered);
        ReminderCore.Item w = ReminderCore.nextWaiting(WaterReminders.showing(this), skip, System.currentTimeMillis());
        if (w == null || WaterReminders.over(this, w)) { item = null; finish(); } else show(w);
    }

    private void show(ReminderCore.Item it) {
        item = it;
        shownAt = SystemClock.elapsedRealtime();
        aside.remove(Integer.valueOf(it.id));
        setIntent(intent(this, it));
        // the screen stays on while it buzzes, then it may go dark; the alert stays until you answer it
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        clock.removeCallbacks(dim);
        int secs = ReminderCore.callSecs(it.secs);
        clock.postDelayed(dim, (secs == 0 ? 600 : secs) * 1000L);

        Configuration cf = getResources().getConfiguration();
        boolean night = (cf.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        // the app's Forest colours; in dark mode a deep green page with light text
        int bg = night ? Color.rgb(24, 32, 22) : Color.rgb(253, 248, 227);
        int fg = night ? Color.rgb(241, 238, 220) : Color.rgb(64, 81, 59);
        int sub = night ? Color.rgb(190, 200, 182) : Color.rgb(90, 104, 84);
        int primary = night ? Color.rgb(157, 192, 139) : Color.rgb(64, 81, 59);
        int onPrimary = night ? Color.rgb(24, 32, 22) : Color.rgb(253, 248, 227);
        int red = night ? Color.rgb(236, 133, 119) : Color.rgb(168, 57, 47);      // Forest --bad
        int onRed = night ? Color.rgb(24, 32, 22) : Color.rgb(253, 248, 227);
        float d = getResources().getDisplayMetrics().density;
        // a short window (phone on its side, split screen): text on the left, buttons on the right
        boolean side = cf.screenHeightDp < 480, small = cf.screenHeightDp < 640;

        // the text scrolls when it is long or the font is large; the buttons are outside it, so they are always there
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(small ? Gravity.CENTER : Gravity.CENTER_HORIZONTAL);
        words.setPadding(0, small ? 0 : (int) (72 * d), 0, (int) (16 * d));
        TextView kicker = text(it.sip() ? "Daily Log Next · water" : "Daily Log Next · reminder", 14, sub, false);
        TextView title = text(it.title, small ? 26 : 30, fg, true);
        title.setPadding(0, (int) (12 * d), 0, 0);
        TextView body = text(it.body, 20, fg, false);
        body.setPadding(0, (int) (16 * d), 0, 0);
        words.addView(kicker); words.addView(title); words.addView(body);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(words, new ScrollView.LayoutParams(MATCH, WRAP));

        boolean drinks = WaterReminders.drinks(it);
        Button main = button(drinks ? "Drank it" : "Done", primary, onPrimary, 0, d);
        Button snooze = button(WaterReminders.snoozeText(it), Color.TRANSPARENT, fg, fg, d);
        Button reject = button("Reject", red, onRed, 0, d);
        main.setContentDescription(drinks ? "Drank it. Logs " + it.ml + " millilitres" : "Done");
        snooze.setContentDescription(WaterReminders.snoozeText(it) + "utes");
        reject.setContentDescription("Reject. Closes this alert, nothing is logged");
        main.setOnClickListener(v -> send(drinks ? WaterReminders.ACT_DRANK : WaterReminders.ACT_DONE, 0));
        snooze.setOnClickListener(v -> send(WaterReminders.ACT_SNOOZE, 0));
        reject.setOnClickListener(v -> send(WaterReminders.ACT_REJECT, 0));
        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.VERTICAL);
        add(buttons, main, 72, 0, d);
        add(buttons, snooze, 64, 14, d);
        add(buttons, reject, 64, 28, d);   // twice the space of the others: not hit by mistake

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(side ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_VERTICAL);
        int pad = (int) ((small ? 20 : 28) * d);
        root.setPadding(pad, (int) (16 * d), pad, (int) ((small ? 16 : 36) * d));
        LinearLayout.LayoutParams sp = side ? new LinearLayout.LayoutParams(0, MATCH, 1f) : new LinearLayout.LayoutParams(MATCH, 0, 1f);
        LinearLayout.LayoutParams bp = side ? new LinearLayout.LayoutParams(0, WRAP, 1f) : new LinearLayout.LayoutParams(MATCH, WRAP);
        if (side) bp.leftMargin = pad;
        root.addView(scroll, sp);
        root.addView(buttons, bp);
        FrameLayout page = new FrameLayout(this);
        page.setBackgroundColor(bg);
        page.setFitsSystemWindows(true);   // clear of the status bar, the camera hole and the navigation bar
        page.addView(root, new FrameLayout.LayoutParams(MATCH, MATCH));
        setContentView(page);
        worldPage(page, it, small, cf.fontScale);
    }

    // ---------- the alert page of the look in use (assets/alert/alert.html) ----------
    private WebView web;

    /**
     * Each world has its own alert design. The plain page above is drawn first and stays until the design is fully
     * loaded, so an alert can always be answered. It also stays for the previous look, very large text, a short screen
     * and anything that goes wrong.
     */
    private void worldPage(FrameLayout page, ReminderCore.Item it, boolean small, float fontScale) {
        closeWeb();
        String world = "";
        try {
            world = new JSONObject(getSharedPreferences(WidgetUtil.PREFS, Context.MODE_PRIVATE).getString("json", "{}")).optString("world");
        } catch (Exception e) { }
        if (world.isEmpty() || small || fontScale > 1.3f) return;
        try {
            boolean drinks = WaterReminders.drinks(it);
            final JSONObject data = new JSONObject();
            data.put("world", world);
            data.put("time", new SimpleDateFormat("h:mm", Locale.US).format(new Date()));
            data.put("title", it.title);
            data.put("body", it.body);
            data.put("main", drinks ? "Drank it" : "Done");
            data.put("snooze", WaterReminders.snoozeText(it));
            data.put("buzzing", CallAlert.isOn(this));
            final WebView w = new WebView(this);
            web = w;
            w.setVisibility(View.INVISIBLE);
            w.setBackgroundColor(Color.BLACK);
            w.getSettings().setJavaScriptEnabled(true);
            w.getSettings().setAllowFileAccess(true);
            w.getSettings().setBlockNetworkLoads(true);   // only the files packed in the app
            w.getSettings().setTextZoom(100);
            w.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void loaded() {
                    runOnUiThread(() -> { if (web == w) w.evaluateJavascript("window.DLAlert(" + data.toString() + ")", null); });
                }
                @JavascriptInterface
                public void ready() {
                    runOnUiThread(() -> {
                        if (web != w || w.getVisibility() == View.VISIBLE) return;
                        w.setVisibility(View.VISIBLE);
                        shownAt = SystemClock.elapsedRealtime(); // the page changed under the finger: a tap on its way does not count
                    });
                }
                @JavascriptInterface
                public void act(final String go, final int mins) {
                    runOnUiThread(() -> {
                        if (web != w) return;
                        if ("main".equals(go)) send(WaterReminders.drinks(item) ? WaterReminders.ACT_DRANK : WaterReminders.ACT_DONE, 0);
                        else if ("snooze".equals(go)) send(WaterReminders.ACT_SNOOZE, mins);
                        else if ("reject".equals(go)) send(WaterReminders.ACT_REJECT, 0);
                    });
                }
            }, "DL");
            page.addView(w, new FrameLayout.LayoutParams(MATCH, MATCH));
            w.loadUrl("file:///android_asset/alert/alert.html");
        } catch (Exception e) {
            closeWeb(); // no web view on this phone: the plain page stays
        }
    }

    private void closeWeb() {
        WebView w = web;
        web = null;
        if (w == null) return;
        if (w.getParent() instanceof ViewGroup) ((ViewGroup) w.getParent()).removeView(w);
        w.destroy();
    }

    private static final int MATCH = LinearLayout.LayoutParams.MATCH_PARENT, WRAP = LinearLayout.LayoutParams.WRAP_CONTENT;
    private static void add(LinearLayout to, Button b, int high, int above, float d) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MATCH, (int) Math.ceil(high * d));
        lp.topMargin = (int) (above * d);
        to.addView(b, lp);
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
        btn.setMaxLines(1);
        // with a very large font the words shrink to fit the button instead of being cut
        if (Build.VERSION.SDK_INT >= 26) btn.setAutoSizeTextTypeUniformWithConfiguration(14, Math.max(15, Math.min(44, Math.round(22 * getResources().getConfiguration().fontScale))), 1, TypedValue.COMPLEX_UNIT_DIP);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill); g.setCornerRadius(36 * d);
        if (stroke != 0) g.setStroke((int) (2 * d), stroke);
        btn.setBackground(g);
        return btn;
    }

    /**
     * Back is not an answer: the buzz stops and the page closes, but the alert waits in the notifications with its three
     * buttons, so a sip or a reminder is never lost by a wrong swipe. Nothing is logged and nothing is snoozed.
     */
    @Override
    public void onBackPressed() {
        CallAlert.stop(this);
        if (item != null && !aside.contains(item.id)) aside.add(item.id);
        finish();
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

    private void send(String act, int mins) {
        ReminderCore.Item it = item;
        if (it == null || !ReminderCore.tapCounts(shownAt, SystemClock.elapsedRealtime())) return; // a double tap never answers the next alert too
        Intent i = new Intent(this, WaterAlarmReceiver.class); i.setAction(act);
        try { i.putExtra("item", WaterReminders.itemJson(it).toString()); } catch (Exception e) { }
        if (mins > 0) i.putExtra("mins", mins);
        sendBroadcast(i);
        next(it.id);
    }
}
