package com.atharva.dailylog.next;

import java.util.ArrayList;
import java.util.List;

/**
 * Water-plan reminder rules. Plain Java: no Android classes, so it is tested on a normal JVM
 * (tests/native/ReminderCoreTest.java). The Android side (WaterReminders) only stores, schedules and posts.
 * Keep the constants equal to the website (index.html, window.__wp2.C); tests/native-constants-test.js checks that.
 */
final class ReminderCore {
    static final int SNOOZE_MIN = 10;          // snooze length (every kind)
    static final int COVER_MIN = 15;           // water drunk up to 15 min before a slot counts for that slot
    static final int COVER_PCT = 50;           // ...when it is at least 50% of the planned ml
    static final long LATE_SNOOZE_MS = 60 * 60000L; // a snoozed reminder older than 1 hour after its time is dropped
    static final int KEEP_FIRED = 60;
    static final int BOTTLE_SNOOZE_MIN = 10;   // bottle steps, reminders and to-dos: "Snooze 10 min"
    static final int CALL_SECS_DEFAULT = 120;  // a call-like alert vibrates 2 minutes unless tapped
    static final long URINE_FRESH_MS = 180 * 60000L, URINE_FREQ_MS = 120 * 60000L; // same as src/lib/water/urine.ts
    static final int URINE_FREQ_VISITS = 3, URINE_SOONER_MIN = 15, URINE_LATER_MIN = 20;
    static final int MERGE_MIN = 5;            // a snooze within 5 min of the next alert of the same kind merges into it
    static final long ALERT_KEEP_MS = 3 * 3600000L; // same as src/lib/nativeBridge/wp2.ts ALERT_KEEP_MS
    static final int DAY_START_MIN = 240;      // the app day starts at 4 AM (src/lib/time/day.ts)
    static final int KEEP_ONCE = 60;
    static final long SOON_MS = 5000;          // same as SOON_MS in src/lib/reminders/schedule.ts
    static final int REJECT_CALM_MIN = 20;     // after Reject on a water sip: a sip the app newly adds waits this long (planned ones stay)
    static final int WAITING_MIN = 30;         // an unanswered call-like alert this new comes on screen when the one over it is answered
    static final long TAP_GUARD_MS = 600;      // a new alert on screen ignores taps this long (the second tap of a double tap)

    static final class Item {
        int id; long at; long end; int ml; String title = "", body = "";
        long postedAt;                          // snoozed items: when the notification was first shown
        String kind = "water";                  // water, bottle, reminder or todo (older apps sent water only)
        boolean call;                           // call-like alert: full screen, vibration only
        int secs = CALL_SECS_DEFAULT;           // how long a call-like alert vibrates (0 = until tapped)
        int mark;                               // bottle step: the mark to drink to (0 = none)
        String go = "water";                    // the screen a tap opens
        long quietEnd;                          // "Quiet for today": until this time (the next 4 AM) a silent notification, no buzz, no full screen
        String src = "";                        // where it comes from: "<tag>:<version>" (a reminder's id and a hash of its time, days, text); "" = unknown
        String once = "";                       // "<tag>@<app day>": shown at most once that day, even if its time moves (meal-linked reminders)
        int rep;                                // repeats on these days (bit 0 = Sunday ... bit 6 = Saturday, of the 4 AM day); 0 = no repeat
        int hm = -1;                            // repeats: the local time of day in minutes
        Item copy() {
            Item i = new Item(); i.id = id; i.at = at; i.end = end; i.ml = ml; i.title = title; i.body = body; i.postedAt = postedAt;
            i.kind = kind; i.call = call; i.secs = secs; i.mark = mark; i.go = go; i.quietEnd = quietEnd;
            i.src = src; i.once = once; i.rep = rep; i.hm = hm; return i;
        }
        /** The tag part of src ("c123" of "c123:ab12"). */
        String tag() { int k = src.indexOf(':'); return k < 0 ? src : src.substring(0, k); }
        /** Water and bottle steps: only the newest one due is shown, and drinking for it makes it not needed. */
        boolean sip() { return "water".equals(kind) || "bottle".equals(kind); }
    }
    static final class Log { final long at; final int ml; Log(long at, int ml) { this.at = at; this.ml = ml; } }
    static final class State {
        List<Item> list = new ArrayList<Item>();      // plan reminders from the website (replaced on every rebuild)
        List<Item> snoozes = new ArrayList<Item>();   // snoozed reminders (never touched by a rebuild)
        List<long[]> fired = new ArrayList<long[]>(); // {id, at} of reminders already shown
        List<String> onceFired = new ArrayList<String>(); // once keys already shown
        List<long[]> answered = new ArrayList<long[]>();  // {id, postedAt, when, DONE or REJECT or REJECT_SIP}: alerts that are over
        State copy() {
            State s = new State();
            for (long[] f : answered) s.answered.add(f.clone());
            for (Item i : list) s.list.add(i.copy());
            for (Item i : snoozes) s.snoozes.add(i.copy());
            for (long[] f : fired) s.fired.add(new long[]{f[0], f[1]});
            s.onceFired.addAll(onceFired);
            return s;
        }
    }
    static final class Fired { List<Item> post = new ArrayList<Item>(); State state; }

    private static boolean has(List<long[]> l, int id) { for (long[] f : l) if (f[0] == id) return true; return false; }

    /** The website sent a fresh plan. Snoozed reminders and already-shown ones are left alone. */
    static State setList(State s, List<Item> fresh, long now) { return setList(s, fresh, now, null); }
    /**
     * As above. live: the src of every reminder that still exists as it is now (null = an older app that does not say).
     * A snooze of a reminder that was deleted or changed since goes, so it never rings again. The same id is added once.
     */
    static State setList(State s, List<Item> fresh, long now, List<String> live) {
        State n = s.copy(); n.list = new ArrayList<Item>();
        List<Integer> ids = new ArrayList<Integer>();
        for (Item i : fresh) {
            if (i.end <= now) continue;               // slot already over
            if (has(n.fired, i.id)) continue;         // already shown
            if (i.once.length() > 0 && n.onceFired.contains(i.once)) continue; // already shown today, at its old time
            if (ids.contains(i.id)) continue;         // one reminder, one alarm
            ids.add(i.id);
            n.list.add(i.copy());
        }
        calm(s, n, now);
        // due but not rung yet (a late alarm): the app's new list starts after now, so without this it would never ring
        for (Item i : s.list) {
            if (live == null || i.sip() || i.at > now + SOON_MS || i.end <= now) continue;
            if (i.src.length() == 0 || !live.contains(i.src) || ids.contains(i.id) || has(n.fired, i.id)) continue;
            boolean again = false; // the same meal reminder, moved to a new time today
            for (Item x : n.list) if (i.once.length() > 0 && i.once.equals(x.once)) again = true;
            if (!again) n.list.add(i.copy());
        }
        if (live != null) {
            List<Item> sn = new ArrayList<Item>();
            for (Item i : n.snoozes) if (i.src.length() == 0 || live.contains(i.src)) sn.add(i);
            n.snoozes = sn;
        }
        return n;
    }

    /** Alerts were turned off on this phone: nothing planned and nothing snoozed is left. */
    static State off(State s) { State n = s.copy(); n.list.clear(); n.snoozes.clear(); return n; }
    /** An alert still in the notifications that no longer makes sense: its reminder was deleted, done or changed, or you drank since. */
    static boolean stale(Item shown, List<String> live, List<Log> logs, long now) {
        if (live != null && shown.src.length() > 0 && !live.contains(shown.src)) return true;
        if (shown.sip()) for (Log l : logs) if (l.at >= shown.postedAt && l.at <= now) return true;
        return false;
    }

    /**
     * The open bottle's next step for the Next sip widget, the same steps Home shows.
     * steps: {at, level, mark} from the app's last push; water logged after that push (widget taps) counts too.
     * Returns {at, ml, mark} (mark 0 = no mark, a catch-up step), or null when the bottle is finished.
     */
    static long[] bottleNext(long[][] steps, int size, int drunk, List<Log> logs, long pushedAt, long start, long now) {
        long d = drunk;
        for (Log l : logs) if (l.at > pushedAt && l.at >= start && l.at <= now + 60000L) d += l.ml;
        if (d >= size) return null;
        for (long[] s : steps) if (s[1] > d) return new long[] { s[0], s[1] - d, s[2] };
        return new long[] { now, size - d, 0 };
    }

    /** Buzz on silent: times still to come (a little grace for a late alarm), sorted, at most 64. */
    static long[] buzzKeep(long[] times, long now) {
        long[] t = java.util.Arrays.stream(times).filter(x -> x > now - 60000L).sorted().distinct().limit(64).toArray();
        return t;
    }
    /** The next buzz alarm: the first time after now, or 0 when none is left. */
    static long nextBuzz(long[] times, long now) {
        long best = 0;
        for (long t : times) if (t > now && (best == 0 || t < best)) best = t;
        return best;
    }
    /** Only on silent (ringer mode 0): in vibrate (1) and normal (2) mode the notification vibrates by itself. */
    static boolean buzzInMode(int ringerMode) { return ringerMode == 0; }

    /** Water logged for this slot means the reminder is not needed. */
    static boolean covered(Item it, List<Log> logs, long now, long pushedAt) {
        long lo = it.at - COVER_MIN * 60000L;
        if (it.at <= now) lo = Math.max(lo, pushedAt); // the plan already counts what was logged before it was pushed
        long sum = 0;
        for (Log l : logs) if (l.at >= lo && l.at <= now) sum += l.ml;
        return it.ml > 0 && sum * 100 >= (long) it.ml * COVER_PCT;
    }

    /** Reminders due now. Returns what to show and the new state. */
    static Fired fire(State s, long now, List<Log> logs, long pushedAt) { return fire(s, now, logs, pushedAt, java.util.TimeZone.getDefault()); }
    static Fired fire(State s, long now, List<Log> logs, long pushedAt, java.util.TimeZone tz) { return fire(s, now, logs, pushedAt, tz, false); }
    /** goalMet: today's water goal is reached (also with widget taps, app closed): water sips are not needed. Bottle steps go on. */
    static Fired fire(State s, long now, List<Log> logs, long pushedAt, java.util.TimeZone tz, boolean goalMet) {
        State n = s.copy(); Fired f = new Fired(); f.state = n;
        List<Item> gone = new ArrayList<Item>();
        Item latest = null, latestB = null;
        List<Item> keep = new ArrayList<Item>();
        for (Item i : n.list) {
            if (i.at > now) { keep.add(i); continue; }
            gone.add(i);
            if (now >= i.end) continue;                          // stale: that slot has passed
            if (i.once.length() > 0 && n.onceFired.contains(i.once)) continue; // shown already today
            if (!i.sip()) { f.post.add(i); remember(n, i); continue; } // reminders and to-dos: each one is shown
            boolean b = "bottle".equals(i.kind);
            if (goalMet && !b) { remember(n, i); continue; }
            // already drunk. Not for bottle steps: they are 15 or 20 min apart, so a "Drank it" tapped a few minutes late
            // for one step would also count for the next one and silence it
            if (!b && covered(i, logs, now, pushedAt)) { remember(n, i); continue; }
            Item cur = b ? latestB : latest;
            if (cur == null || i.at > cur.at) { if (cur != null) remember(n, cur); if (b) latestB = i; else latest = i; } else remember(n, i);
        }
        n.list = keep;
        roll(n, gone, now, tz);
        if (latest != null) { f.post.add(latest); remember(n, latest); }
        if (latestB != null) { f.post.add(latestB); remember(n, latestB); }
        List<Item> sn = new ArrayList<Item>();
        for (Item i : n.snoozes) {
            if (i.at > now) { sn.add(i); continue; }
            if (now - i.at > LATE_SNOOZE_MS) continue;           // too old
            boolean drank = false;
            for (Log l : logs) if (i.sip() && l.at >= i.postedAt && l.at <= now) { drank = true; break; }
            if (drank || (goalMet && "water".equals(i.kind))) continue;                                  // you drank since the first alert
            f.post.add(i.copy());
        }
        n.snoozes = sn;
        for (Item i : f.post) reopen(n, i.id);
        return f;
    }
    private static void remember(State n, Item i) {
        n.fired.add(new long[]{i.id, i.at});
        while (n.fired.size() > KEEP_FIRED) n.fired.remove(0);
        if (i.once.length() > 0 && !n.onceFired.contains(i.once)) {
            n.onceFired.add(i.once);
            while (n.onceFired.size() > KEEP_ONCE) n.onceFired.remove(0);
        }
    }

    // ---------- daily repeats, kept going on the phone even when the app is not opened ----------
    /** Same as alertId in src/lib/nativeBridge/wp2.ts: whole minutes of at times 7, plus 1..6 from the tag. */
    static int alertId(long at, String tag) {
        long h = 0;
        for (int k = 0; k < tag.length(); k++) h = (h * 31 + tag.charAt(k)) % 6;
        return (int) (((at / 60000L) * 7 + 1 + h) % 2000000000L);
    }
    /** Day of the week (0 = Sunday) of the 4 AM day that a time belongs to: 1:00 AM on Tuesday is still Monday. */
    static int appDow(long at, java.util.TimeZone tz) {
        java.util.Calendar c = java.util.Calendar.getInstance(tz);
        c.setTimeInMillis(at - DAY_START_MIN * 60000L);
        return c.get(java.util.Calendar.DAY_OF_WEEK) - 1;
    }
    /** The first time after `after` at the local time hm on one of the days in rep (4 AM days). 0 = none. */
    static long nextRepeat(long after, int hm, int rep, java.util.TimeZone tz) {
        if (rep == 0 || hm < 0) return 0;
        java.util.Calendar c = java.util.Calendar.getInstance(tz);
        c.setTimeInMillis(after - 2 * 86400000L);
        for (int k = 0; k < 12; k++) {
            c.set(java.util.Calendar.HOUR_OF_DAY, hm / 60); c.set(java.util.Calendar.MINUTE, hm % 60);
            c.set(java.util.Calendar.SECOND, 0); c.set(java.util.Calendar.MILLISECOND, 0);
            long t = c.getTimeInMillis();
            if (t > after && (rep & (1 << appDow(t, tz))) != 0) return t;
            c.add(java.util.Calendar.DAY_OF_MONTH, 1);
        }
        return 0;
    }
    /** The next one of a repeating reminder, or null. Its id is the one the app gives it, so the app's next list replaces it. */
    static Item nextOf(Item i, long after, java.util.TimeZone tz) {
        long t = nextRepeat(Math.max(after, i.at), i.hm, i.rep, tz);
        if (t == 0) return null;
        Item r = i.copy(); r.at = t; r.end = t + ALERT_KEEP_MS; r.postedAt = 0; r.quietEnd = 0;
        r.once = onceAt(i, t, tz);
        r.id = alertId(t, r.tag());
        return r;
    }
    /** The once-a-day key of a reminder that has one, for the 4 AM day of t: same as in src/lib/reminders/schedule.ts. */
    static String onceAt(Item i, long t, java.util.TimeZone tz) {
        if (i.once.length() == 0) return "";
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
        f.setTimeZone(tz);
        return i.tag() + "@" + f.format(new java.util.Date(t - DAY_START_MIN * 60000L));
    }
    /** Repeating reminders that left the list get their next time, unless that one is there already. */
    static void roll(State n, List<Item> gone, long now, java.util.TimeZone tz) {
        for (Item g : gone) {
            if (g.rep == 0) continue;
            Item r = nextOf(g, now, tz);
            if (r == null) continue;
            boolean dup = false;
            for (Item i : n.list) if (i.id == r.id || (i.rep != 0 && i.src.equals(r.src) && i.at > now)) { dup = true; break; }
            if (!dup) n.list.add(r);
        }
    }
    /**
     * The clock or the time zone changed: repeating reminders move to their local time again (9:00 stays 9:00),
     * from now on, and never more than 12 h before the time they had (a dose ticked early stays ticked).
     * Left as they are: one that is due and has not rung yet (the alarm rings it), a coming one with a once-a-day key
     * (a late lunch moved it), and other items (the app rebuilds them when it opens).
     */
    static State retime(State s, long now, java.util.TimeZone tz) {
        State n = s.copy();
        List<Item> l = new ArrayList<Item>(), rolled = new ArrayList<Item>();
        for (Item i : n.list) {
            if (i.rep == 0 || (i.at <= now && now < i.end) || (i.once.length() > 0 && i.at > now)) { l.add(i); continue; }
            long t = nextRepeat(Math.max(now - 60000L, i.at - 12 * 3600000L), i.hm, i.rep, tz);
            // it rang at this very time already (the phone corrects its clock by a second now and then): the next one
            if (t != 0 && has(n.fired, alertId(t, i.tag()))) t = nextRepeat(t, i.hm, i.rep, tz);
            if (t == 0) continue;
            Item r = i.copy(); r.at = t; r.end = t + ALERT_KEEP_MS; r.id = alertId(t, r.tag()); r.once = onceAt(i, t, tz);
            boolean dup = false;
            for (int k = 0; k < rolled.size(); k++) if (rolled.get(k).src.equals(r.src)) { dup = true; if (t < rolled.get(k).at) rolled.set(k, r); break; }
            if (!dup) rolled.add(r);
        }
        l.addAll(rolled);
        n.list = l;
        return n;
    }

    /** The user tapped Snooze on a shown reminder. */
    static State snooze(State s, Item shown, long now) { return snooze(s, shown, now, 0); }
    /** mins: a length picked on the alert page (1-60); 0 = the usual one for this kind. */
    static State snooze(State s, Item shown, long now, int mins) {
        State n = s.copy();
        if (answered(n, shown)) return n; // rejected or done already: a late second tap does not bring it back
        for (int k = n.snoozes.size() - 1; k >= 0; k--) if (n.snoozes.get(k).id == shown.id) n.snoozes.remove(k);
        Item i = shown.copy(); i.at = now + (mins > 0 && mins <= 60 ? mins : snoozeMin(shown.kind)) * 60000L; i.end = Long.MAX_VALUE;
        if (i.postedAt <= 0) i.postedAt = now;
        if (mergesInto(n, i) != null) return n; // the next alert of the same kind is within 5 min: that one alert is enough
        n.snoozes.add(i);
        return n;
    }
    /** The planned alert of the same kind (and the same reminder, for reminders and to-dos) within 5 min of a snooze. */
    static Item mergesInto(State n, Item sn) {
        for (Item i : n.list) {
            if (i.id == sn.id || !i.kind.equals(sn.kind)) continue;
            if (!sn.sip() && !i.tag().equals(sn.tag())) continue; // reminders: only the same reminder's next time
            if (Math.abs(i.at - sn.at) <= MERGE_MIN * 60000L) return i;
        }
        return null;
    }

    /** After a restart: drop what is stale, keep the rest. Due reminders fire on the next alarm. */
    static State boot(State s, long now) { return boot(s, now, java.util.TimeZone.getDefault()); }
    static State boot(State s, long now, java.util.TimeZone tz) {
        State n = s.copy();
        List<Item> l = new ArrayList<Item>(), gone = new ArrayList<Item>();
        for (Item i : n.list) if (i.end > now) l.add(i); else gone.add(i);
        n.list = l;
        roll(n, gone, now, tz);
        List<Item> sn = new ArrayList<Item>();
        for (Item i : n.snoozes) if (now - i.at <= LATE_SNOOZE_MS) sn.add(i);
        n.snoozes = sn;
        return n;
    }

    /** When the next alarm should ring (0 = nothing to schedule). Something already due rings at once. */
    static long nextAt(State s, long now) {
        long best = 0;
        for (Item i : s.list) if (i.end > now && (best == 0 || i.at < best)) best = i.at;
        for (Item i : s.snoozes) if (best == 0 || i.at < best) best = i.at;
        return best == 0 ? 0 : Math.max(best, now + 1000);
    }

    /** Snooze length: 10 min for every kind (water sips, bottle steps, reminders and to-dos). */
    static int snoozeMin(String kind) { return "water".equals(kind) || kind == null ? SNOOZE_MIN : BOTTLE_SNOOZE_MIN; }

    /** "Drank it" tapped: the step is done, so its snooze (if any) goes. */
    static State done(State s, int id) {
        State n = s.copy();
        for (int k = n.snoozes.size() - 1; k >= 0; k--) if (n.snoozes.get(k).id == id) n.snoozes.remove(k);
        for (int k = n.list.size() - 1; k >= 0; k--) if (n.list.get(k).id == id) { remember(n, n.list.get(k)); n.list.remove(k); }
        return n;
    }

    // ---------- Reject, and alerts that are over ----------
    static final int DONE = 1, REJECT = 2, REJECT_SIP = 3;
    static final int KEEP_ANSWERED = 40;
    /** Was this showing of the alert already rejected, done or drunk? (Snooze is not an answer: it comes back.) */
    static boolean answered(State s, Item shown) {
        for (long[] a : s.answered) if (a[0] == shown.id && a[1] == shown.postedAt) return true;
        return false;
    }
    private static void reopen(State n, int id) {
        for (int k = n.answered.size() - 1; k >= 0; k--) if (n.answered.get(k)[0] == id) n.answered.remove(k);
    }
    private static State answer(State s, Item shown, long now, int how) {
        State n = done(s, shown.id);
        reopen(n, shown.id);
        n.answered.add(new long[] { shown.id, shown.postedAt, now, how });
        while (n.answered.size() > KEEP_ANSWERED) n.answered.remove(0);
        if (!has(n.fired, shown.id)) remember(n, shown);
        return n;
    }
    /** "Drank it" or "Done": this alert is over. */
    static State done(State s, Item shown, long now) { return answered(s, shown) ? s : answer(s, shown, now, DONE); }
    /**
     * "Reject", like declining a call: this one alert is over. It has no snooze, never comes back (not after a restart,
     * not when the app sends its plan again) and logs nothing. Every other planned or snoozed alert stays, also the next
     * time of a daily reminder. A second tap changes nothing.
     */
    static State reject(State s, Item shown, long now) {
        if (answered(s, shown)) return s;
        return answer(s, shown, now, "water".equals(shown.kind) ? REJECT_SIP : REJECT);
    }
    /**
     * You rejected a sip and then opened the app: a plan that is behind can put its next sip a few minutes from now, which
     * is the same alert again. Such a new sip waits until 20 min after the Reject. Sips that were planned before stay.
     */
    private static void calm(State old, State n, long now) {
        long rej = 0;
        for (long[] a : old.answered) if (a[3] == REJECT_SIP && a[2] <= now) rej = Math.max(rej, a[2]);
        long until = rej + REJECT_CALM_MIN * 60000L;
        if (rej == 0 || now >= until) return;
        for (Item i : n.list) {
            if (!"water".equals(i.kind) || i.at >= until) continue;
            boolean planned = false;
            for (Item o : old.list) if (o.id == i.id && o.at == i.at) planned = true;
            if (planned) continue;
            i.at = until; i.end = Math.max(i.end, until + 30 * 60000L);
        }
    }
    /** Two alerts at once: the one to put on screen after the other was answered (the newest still waiting), or null. */
    static Item nextWaiting(List<Item> showing, List<Integer> skip, long now) {
        Item best = null;
        for (Item i : showing) {
            if (!i.call || skip.contains(i.id) || now < i.quietEnd || now - i.postedAt > WAITING_MIN * 60000L) continue;
            if (best == null || i.postedAt > best.postedAt || (i.postedAt == best.postedAt && i.at > best.at)) best = i;
        }
        return best;
    }
    /** A tap on the alert page counts only when that alert has been on screen for a moment. */
    static boolean tapCounts(long shownAt, long now) { return now - shownAt >= TAP_GUARD_MS; }

    // ---------- call-like alerts ----------
    /** How an alert shows. filter: NotificationManager interruption filter (1 = all allowed, else Do not disturb). */
    static final int SHOW_CALL = 2, SHOW_NORMAL = 1, SHOW_SILENT = 0;
    static int showAs(boolean call, int filter) {
        if (filter != 1) return SHOW_SILENT;   // Do not disturb: completely silent, a plain notification
        return call ? SHOW_CALL : SHOW_NORMAL;
    }
    /** As above, and "Quiet for today" makes it a silent plain notification until its end (4 AM); a snooze past 4 AM rings as usual. */
    static int showAs(Item it, int filter, long now) { return now < it.quietEnd ? SHOW_SILENT : showAs(it.call, filter); }
    /** Allowed call lengths in seconds (0 = until tapped). Anything else becomes the 2-minute default. */
    static int callSecs(int secs) { return secs == 30 || secs == 60 || secs == 120 || secs == 0 ? secs : CALL_SECS_DEFAULT; }
    /** Vibration for a call-like alert: 1 s on, 0.6 s off, filling the length. Until tapped repeats from the start. */
    static long[] callPattern(int secs) {
        int s = callSecs(secs);
        if (s == 0) return new long[] { 0, 1000, 600 };
        int beats = Math.max(1, (int) Math.round(s * 1000.0 / 1600.0));
        long[] p = new long[1 + beats * 2];
        p[0] = 0;
        for (int k = 0; k < beats; k++) { p[1 + k * 2] = 1000; p[2 + k * 2] = 600; }
        return p;
    }
    /** -1 = play once (timed), 0 = repeat until stopped. */
    static int callRepeat(int secs) { return callSecs(secs) == 0 ? 0 : -1; }

    // ---------- the Urine widget moves the next sip ----------
    /** Visits in the last 2 hours (visit times in ms). */
    static int recentVisits(long[] visits, long now) {
        int n = 0;
        for (long v : visits) if (v <= now && now - v <= URINE_FREQ_MS) n++;
        return n;
    }
    /**
     * The next sip or bottle step after a visit logged on the widget. level: 0 very light, 1 light, 2 yellow, 3 dark.
     * Darker (2 or 3): sooner, at most 15 min from now. Very light with 3 or more visits in 2 hours: 20 min later.
     * Otherwise unchanged. Never before now.
     */
    static long urineMove(long nextAt, int level, int recent, long now) {
        if (nextAt <= 0) return nextAt;
        if (level >= 2) return Math.max(now + 60000L, Math.min(nextAt, now + URINE_SOONER_MIN * 60000L));
        if (level == 0 && recent >= URINE_FREQ_VISITS) return nextAt + URINE_LATER_MIN * 60000L;
        return nextAt;
    }
    /** The short reason shown on the widget and Next sip: "Moved sooner: darker urine at 2:10 pm". Empty when unchanged. */
    static String urineWhy(int level, int recent, String hm) {
        if (level >= 2) return "Moved sooner: darker urine at " + hm;
        if (level == 0 && recent >= URINE_FREQ_VISITS) return "Spaced out: very light urine, " + recent + " visits in 2 hours";
        return "";
    }
    /** Move the planned sips (water and bottle) of the saved list after a visit: only the next one of each kind. */
    static State urineShift(State s, int level, int recent, long now) {
        State n = s.copy();
        Item nw = null, nb = null;
        for (Item i : n.list) {
            if (!i.sip() || i.end <= now) continue;
            if ("bottle".equals(i.kind)) { if (nb == null || i.at < nb.at) nb = i; } else if (nw == null || i.at < nw.at) nw = i;
        }
        for (Item i : new Item[] { nw, nb }) {
            if (i == null) continue;
            long at = urineMove(Math.max(i.at, now), level, recent, now);
            if (at != Math.max(i.at, now)) { i.at = at; if (i.end < at + 60000L) i.end = at + 30 * 60000L; }
        }
        return n;
    }
}
