package com.atharva.dailylog.next;

import java.util.ArrayList;
import java.util.List;

/** Run: bash tests/native/run.sh  (plain JDK, no Android needed) */
public class ReminderCoreTest {
    static int bad = 0;
    static void t(String name, boolean ok) { if (!ok) bad++; System.out.println((ok ? "PASS " : "FAIL ") + name); }
    static final long MIN = 60000L, H = 60 * MIN, T0 = 1_000_000_000_000L; // T0 = "10:00"
    static ReminderCore.Item item(int id, long at, int ml) { ReminderCore.Item i = new ReminderCore.Item(); i.id = id; i.at = at; i.end = at + 60 * MIN; i.ml = ml; i.title = "Water: " + ml + " ml"; return i; }
    static List<ReminderCore.Item> L(ReminderCore.Item... a) { List<ReminderCore.Item> l = new ArrayList<ReminderCore.Item>(); for (ReminderCore.Item i : a) l.add(i); return l; }
    static List<ReminderCore.Log> logs(long... a) { List<ReminderCore.Log> l = new ArrayList<ReminderCore.Log>(); for (int i = 0; i < a.length; i += 2) l.add(new ReminderCore.Log(a[i], (int) a[i + 1])); return l; }

    public static void main(String[] x) {
        ReminderCore.State s = new ReminderCore.State();
        s = ReminderCore.setList(s, L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170), item(3, T0 + 150 * MIN, 170)), T0);

        // 1. snooze: 10 minutes later, with the original post time kept
        ReminderCore.Item shown = item(1, T0 + 30 * MIN, 170);
        ReminderCore.State sn = ReminderCore.snooze(s, shown, T0 + 31 * MIN);
        t("1  snooze sets the alert 10 minutes from now", sn.snoozes.size() == 1 && sn.snoozes.get(0).at == T0 + 41 * MIN && ReminderCore.SNOOZE_MIN == 10);

        // 2. a schedule rebuild (app open, a log, a signal, a check-in) must not cancel or move it
        ReminderCore.State r1 = ReminderCore.setList(sn, L(item(2, T0 + 90 * MIN, 190), item(3, T0 + 150 * MIN, 190)), T0 + 40 * MIN);
        t("2a rebuild with a different plan: snooze still there, same time", r1.snoozes.size() == 1 && r1.snoozes.get(0).at == T0 + 41 * MIN && r1.snoozes.get(0).id == 1);
        ReminderCore.State r2 = ReminderCore.setList(sn, new ArrayList<ReminderCore.Item>(), T0 + 40 * MIN);
        t("2b rebuild with an EMPTY plan: snooze still there", r2.snoozes.size() == 1 && r2.snoozes.get(0).at == T0 + 41 * MIN);
        ReminderCore.State r3 = ReminderCore.setList(sn, L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170)), T0 + 32 * MIN);
        t("2c rebuild that still lists the snoozed slot: no second copy, not moved", r3.snoozes.size() == 1 && r3.snoozes.get(0).at == T0 + 41 * MIN && r3.list.size() == 2);
        ReminderCore.State r4 = sn;
        for (int k = 0; k < 20; k++) r4 = ReminderCore.setList(r4, L(item(2 + k % 2, T0 + 90 * MIN, 150 + k)), T0 + 35 * MIN);
        t("2d twenty rebuilds in a row: snooze untouched", r4.snoozes.size() == 1 && r4.snoozes.get(0).at == T0 + 41 * MIN);
        t("2e the next alarm is still the snooze (41 min) after rebuilds", ReminderCore.nextAt(r1, T0 + 40 * MIN) == T0 + 41 * MIN);

        // 3. the snooze fires at its time, not before
        ReminderCore.Fired early = ReminderCore.fire(r1, T0 + 40 * MIN, logs(), T0);
        ReminderCore.Fired on = ReminderCore.fire(r1, T0 + 41 * MIN, logs(), T0);
        t("3  snooze does not fire early, fires on time, then is gone", early.post.isEmpty() && on.post.size() == 1 && on.post.get(0).id == 1 && on.state.snoozes.isEmpty());

        // 4. you drank after the first alert: the snooze is dropped
        ReminderCore.Fired drank = ReminderCore.fire(r1, T0 + 41 * MIN, logs(T0 + 35 * MIN, 200), T0);
        t("4  water logged after the first alert cancels the snooze", drank.post.isEmpty() && drank.state.snoozes.isEmpty());

        // 5. already logged before the reminder time: skip it (50% of the planned ml within 15 min before the slot)
        ReminderCore.State c = ReminderCore.setList(new ReminderCore.State(), L(item(7, T0 + 60 * MIN, 200)), T0);
        ReminderCore.Fired sk = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 50 * MIN, 120), T0 + 10 * MIN);
        t("5a 120 ml logged 10 min before the 200 ml slot: reminder skipped", sk.post.isEmpty());
        ReminderCore.Fired no = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 50 * MIN, 60), T0 + 10 * MIN);
        t("5b only 60 ml logged: reminder still fires", no.post.size() == 1);
        ReminderCore.Fired old = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 20 * MIN, 500), T0 + 10 * MIN);
        t("5c 500 ml logged 40 min before (outside the 15 min cover): reminder still fires", old.post.size() == 1);
        ReminderCore.Fired pre = ReminderCore.fire(c, T0 + 60 * MIN, logs(T0 + 58 * MIN, 120), T0 + 59 * MIN);
        t("5d log made BEFORE the plan was pushed is already counted by the plan, so it does not skip twice", pre.post.size() == 1);

        // 6. stale plan after a restart
        ReminderCore.State b = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 + 30 * MIN, 170), item(2, T0 + 90 * MIN, 170), item(3, T0 + 150 * MIN, 170)), T0);
        ReminderCore.State bs = ReminderCore.snooze(b, item(1, T0 + 30 * MIN, 170), T0 + 31 * MIN);
        ReminderCore.State boot1 = ReminderCore.boot(bs, T0 + 110 * MIN);
        t("6a phone off, back after 1 h 50: the slot that is over is dropped, the current one is kept", boot1.list.size() == 2 && boot1.list.get(0).id == 2);
        ReminderCore.Fired bf = ReminderCore.fire(boot1, T0 + 110 * MIN, logs(), T0);
        t("6b fires once for the slot we are in (id 2), old snooze (1 h+ late) is dropped, slot 3 waits", bf.post.size() == 1 && bf.post.get(0).id == 2 && bf.state.snoozes.isEmpty() && bf.state.list.size() == 1);
        ReminderCore.State boot2 = ReminderCore.boot(bs, T0 + 400 * MIN);
        t("6c phone off all day: nothing left to fire", boot2.list.isEmpty() && boot2.snoozes.isEmpty() && ReminderCore.nextAt(boot2, T0 + 400 * MIN) == 0);
        ReminderCore.Fired none = ReminderCore.fire(ReminderCore.boot(b, T0 + 400 * MIN), T0 + 400 * MIN, logs(), T0);
        t("6d stale reminders never fire", none.post.isEmpty());

        // 7. several due at once (phone was asleep): only the newest one rings
        ReminderCore.State m = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 + 0, 170), item(2, T0 + 60 * MIN, 170)), T0 - 10 * MIN);
        ReminderCore.Fired two = ReminderCore.fire(m, T0 + 61 * MIN, logs(), T0 - 10 * MIN);
        t("7  two due reminders in different slots: slot 1 is over (stale), only slot 2 rings", two.post.size() == 1 && two.post.get(0).id == 2);

        // 8. a reminder is shown once, even if the website sends it again
        ReminderCore.State one = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(item(9, T0 + 10 * MIN, 170)), T0), T0 + 10 * MIN, logs(), T0).state;
        ReminderCore.State again = ReminderCore.setList(one, L(item(9, T0 + 10 * MIN, 170)), T0 + 11 * MIN);
        t("8  a reminder that already rang is not re-added by a later rebuild", again.list.isEmpty());

        // 9. snooze again from the snoozed alert
        ReminderCore.State s2 = ReminderCore.snooze(sn, sn.snoozes.get(0), T0 + 47 * MIN);
        t("9  snooze again: one snooze only, moved to +10, original post time kept", s2.snoozes.size() == 1 && s2.snoozes.get(0).at == T0 + 57 * MIN && s2.snoozes.get(0).postedAt == T0 + 31 * MIN);

        // 10. a rebuild drops reminders for slots that are over
        ReminderCore.State past = ReminderCore.setList(new ReminderCore.State(), L(item(1, T0 - 120 * MIN, 170), item(2, T0 + 60 * MIN, 170)), T0);
        t("10 slots already over are not stored", past.list.size() == 1 && past.list.get(0).id == 2);

        // 11. Next sip widget follows the open bottle
        long[][] st = { { T0 + 30 * MIN, 250, 1 }, { T0 + 60 * MIN, 500, 2 }, { T0 + 90 * MIN, 750, 3 } };
        long[] b1 = ReminderCore.bottleNext(st, 750, 0, logs(), T0, T0, T0 + 5 * MIN);
        t("11a bottle just opened: next is mark 1, 250 ml", b1 != null && b1[0] == T0 + 30 * MIN && b1[1] == 250 && b1[2] == 1);
        long[] b2 = ReminderCore.bottleNext(st, 750, 250, logs(T0 + 40 * MIN, 100), T0 + 35 * MIN, T0, T0 + 45 * MIN);
        t("11b a widget tap after the push counts: 350 drunk, next is mark 2 with 150 ml", b2 != null && b2[1] == 150 && b2[2] == 2);
        long[] b3 = ReminderCore.bottleNext(st, 750, 250, logs(T0 + 20 * MIN, 100), T0 + 35 * MIN, T0, T0 + 45 * MIN);
        t("11c water logged before the push is already in the drunk total", b3 != null && b3[1] == 250);
        long[] b4 = ReminderCore.bottleNext(st, 750, 500, logs(T0 + 70 * MIN, 250), T0 + 65 * MIN, T0, T0 + 75 * MIN);
        t("11d bottle drunk to the end: no step, the plan comes back", b4 == null);
        long[] b5 = ReminderCore.bottleNext(st, 750, 0, logs(T0 - 10 * MIN, 300), T0 - 20 * MIN, T0, T0 + 5 * MIN);
        t("11e water from before the bottle was opened does not count", b5 != null && b5[1] == 250);

        // 12. reminders still buzz on silent
        long[] keep = ReminderCore.buzzKeep(new long[] { T0 + 30 * MIN, T0 - 5 * MIN, T0 + 10 * MIN, T0 + 10 * MIN, T0 - 30 * 1000L }, T0);
        t("12a buzz times: past ones dropped (30 s grace), sorted, no repeats", keep.length == 3 && keep[0] == T0 - 30 * 1000L && keep[1] == T0 + 10 * MIN && keep[2] == T0 + 30 * MIN);
        t("12b next buzz is the first time after now", ReminderCore.nextBuzz(keep, T0) == T0 + 10 * MIN && ReminderCore.nextBuzz(keep, T0 + 10 * MIN) == T0 + 30 * MIN);
        t("12c nothing left: no alarm", ReminderCore.nextBuzz(keep, T0 + 31 * MIN) == 0 && ReminderCore.nextBuzz(new long[0], T0) == 0);
        t("12d buzz only on silent, not in vibrate or normal mode", ReminderCore.buzzInMode(0) && !ReminderCore.buzzInMode(1) && !ReminderCore.buzzInMode(2));
        long[] many = new long[100];
        for (int k = 0; k < 100; k++) many[k] = T0 + (k + 1) * MIN;
        t("12e at most 64 times are kept", ReminderCore.buzzKeep(many, T0).length == 64);

        // 13. kinds: bottle steps, reminders and to-dos next to the water plan
        ReminderCore.Item rA = item(201, T0, 0); rA.kind = "reminder"; rA.end = T0 + 3 * H;
        ReminderCore.Item rB = item(202, T0, 0); rB.kind = "todo"; rB.end = T0 + 3 * H;
        ReminderCore.Item w1 = item(203, T0 - 10 * MIN, 170), w2 = item(204, T0, 170);
        ReminderCore.Item kb1 = item(205, T0 - 5 * MIN, 250); kb1.kind = "bottle"; kb1.mark = 2;
        ReminderCore.State ks = ReminderCore.setList(new ReminderCore.State(), L(rA, rB, w1, w2, kb1), T0 - 20 * MIN);
        ReminderCore.Fired kf = ReminderCore.fire(ks, T0 + 1000, logs(), T0 - 20 * MIN);
        int nRem = 0, nW = 0, nB = 0;
        for (ReminderCore.Item i : kf.post) { if (i.sip()) { if ("bottle".equals(i.kind)) nB++; else nW++; } else nRem++; }
        t("13a two reminders due together: both shown; only the newest water sip; the bottle step too", nRem == 2 && nW == 1 && nB == 1 && kf.post.size() == 4);
        ReminderCore.Fired kf2 = ReminderCore.fire(ks, T0 + 1000, logs(T0 - 2 * MIN, 300), T0 - 20 * MIN);
        int rem2 = 0; for (ReminderCore.Item i : kf2.post) if (!i.sip()) rem2++;
        t("13b drinking water never hides a reminder or a to-do", rem2 == 2);
        t("13c snooze: 10 min for every kind (sips, bottle steps, reminders, to-dos)", ReminderCore.snoozeMin("water") == 10 && ReminderCore.snoozeMin("bottle") == 10 && ReminderCore.snoozeMin("reminder") == 10 && ReminderCore.snoozeMin("todo") == 10);
        ReminderCore.State kbs = ReminderCore.snooze(ks, kb1, T0);
        t("13d bottle step snoozed 10 min keeps its kind and mark", kbs.snoozes.get(0).at == T0 + 10 * MIN && "bottle".equals(kbs.snoozes.get(0).kind) && kbs.snoozes.get(0).mark == 2);
        ReminderCore.State bd = ReminderCore.done(kbs, kb1.id);
        t("13e Drank it removes the snoozed step", bd.snoozes.isEmpty());
        ReminderCore.Item rs = rA.copy(); ReminderCore.State rss = ReminderCore.snooze(new ReminderCore.State(), rs, T0); rss.snoozes.get(0).postedAt = T0;
        ReminderCore.Fired rsf = ReminderCore.fire(rss, T0 + 10 * MIN, logs(T0 + 5 * MIN, 300), T0);
        t("13f a snoozed reminder comes back even if you drank water", rsf.post.size() == 1);
        ReminderCore.State kb = ReminderCore.boot(ks, T0 + 4 * H);
        t("13g after a restart, reminders whose time is long past are dropped", kb.list.isEmpty());

        // 14. call-like alerts
        t("14a Do not disturb: always silent, never full screen", ReminderCore.showAs(true, 2) == ReminderCore.SHOW_SILENT && ReminderCore.showAs(false, 3) == ReminderCore.SHOW_SILENT && ReminderCore.showAs(true, 4) == ReminderCore.SHOW_SILENT);
        t("14b call-like when allowed, normal when chosen", ReminderCore.showAs(true, 1) == ReminderCore.SHOW_CALL && ReminderCore.showAs(false, 1) == ReminderCore.SHOW_NORMAL);
        t("14c lengths: 30 s, 1 min, 2 min, until tapped; anything else is 2 min", ReminderCore.callSecs(30) == 30 && ReminderCore.callSecs(60) == 60 && ReminderCore.callSecs(0) == 0 && ReminderCore.callSecs(45) == 120 && ReminderCore.callSecs(-1) == 120);
        long tot = 0; for (long v : ReminderCore.callPattern(120)) tot += v;
        t("14d 2 min pattern lasts about 2 minutes and plays once", Math.abs(tot - 120000) <= 1600 && ReminderCore.callRepeat(120) == -1);
        long tot30 = 0; for (long v : ReminderCore.callPattern(30)) tot30 += v;
        t("14e 30 s pattern lasts about 30 seconds", Math.abs(tot30 - 30000) <= 1600);
        t("14f until tapped repeats", ReminderCore.callRepeat(0) == 0 && ReminderCore.callPattern(0).length == 3);
        ReminderCore.Item cj = item(206, T0, 0); cj.call = true; cj.secs = 30; cj.kind = "todo";
        ReminderCore.Item cc = cj.copy();
        t("14g copy keeps call, length, kind and screen", cc.call && cc.secs == 30 && "todo".equals(cc.kind) && "water".equals(item(1, T0, 1).kind));

        // 15. the Urine widget moves the next sip
        long[] vis = { T0 - 100 * MIN, T0 - 60 * MIN, T0 - 10 * MIN, T0 - 200 * MIN };
        t("15a visits counted in the last 2 hours", ReminderCore.recentVisits(vis, T0) == 3);
        t("15b dark: next sip at most 15 min away", ReminderCore.urineMove(T0 + 40 * MIN, 3, 1, T0) == T0 + 15 * MIN && ReminderCore.urineMove(T0 + 40 * MIN, 2, 1, T0) == T0 + 15 * MIN);
        t("15c dark but the sip is already sooner: unchanged", ReminderCore.urineMove(T0 + 5 * MIN, 3, 1, T0) == T0 + 5 * MIN);
        t("15d very light with 3 visits in 2 hours: 20 min later", ReminderCore.urineMove(T0 + 30 * MIN, 0, 3, T0) == T0 + 50 * MIN);
        t("15e very light with fewer visits, or light: unchanged", ReminderCore.urineMove(T0 + 30 * MIN, 0, 2, T0) == T0 + 30 * MIN && ReminderCore.urineMove(T0 + 30 * MIN, 1, 5, T0) == T0 + 30 * MIN);
        t("15f reasons", ReminderCore.urineWhy(3, 0, "2:10 pm").equals("Moved sooner: darker urine at 2:10 pm") && ReminderCore.urineWhy(0, 3, "x").equals("Spaced out: very light urine, 3 visits in 2 hours") && ReminderCore.urineWhy(1, 4, "x").isEmpty());
        ReminderCore.Item uw = item(301, T0 + 40 * MIN, 170), uw2 = item(302, T0 + 100 * MIN, 170), ub = item(303, T0 + 50 * MIN, 250), ur = item(304, T0 + 30 * MIN, 0);
        ub.kind = "bottle"; ur.kind = "reminder";
        ReminderCore.State us = ReminderCore.urineShift(ReminderCore.setList(new ReminderCore.State(), L(uw, uw2, ub, ur), T0), 3, 1, T0);
        long aw = 0, aw2 = 0, ab = 0, ar = 0;
        for (ReminderCore.Item i : us.list) { if (i.id == 301) aw = i.at; if (i.id == 302) aw2 = i.at; if (i.id == 303) ab = i.at; if (i.id == 304) ar = i.at; }
        t("15g dark visit: next water sip and next bottle step move to 15 min, later sips and reminders stay", aw == T0 + 15 * MIN && ab == T0 + 15 * MIN && aw2 == T0 + 100 * MIN && ar == T0 + 30 * MIN);
        t("15h the next alarm follows the moved sip", ReminderCore.nextAt(us, T0) == T0 + 15 * MIN);

        // 16. Snooze for every kind: fire, snooze 10 min (15 for a sip), fire again; Drank it on the re-shown one still logs
        String[] kinds = { "water", "bottle", "reminder", "todo" };
        boolean allBack = true, allKept = true, notEarly = true, armed = true;
        for (int k = 0; k < kinds.length; k++) {
            ReminderCore.Item it = item(400 + k, T0, kinds[k].equals("water") || kinds[k].equals("bottle") ? 200 : 0);
            it.kind = kinds[k]; it.call = true; it.secs = 60; it.mark = kinds[k].equals("bottle") ? 3 : 0; it.end = T0 + 3 * H;
            ReminderCore.State sa = ReminderCore.setList(new ReminderCore.State(), L(it), T0 - MIN);
            ReminderCore.Fired f1 = ReminderCore.fire(sa, T0 + 1000, logs(), T0 - MIN);
            ReminderCore.Item sh = f1.post.get(0); sh.postedAt = T0 + 1000;
            ReminderCore.State sb = ReminderCore.snooze(f1.state, sh, T0 + 2 * MIN);
            long back = T0 + 2 * MIN + ReminderCore.snoozeMin(kinds[k]) * MIN;
            if (ReminderCore.nextAt(sb, T0 + 2 * MIN) != back) armed = false;
            if (!ReminderCore.fire(sb, back - 1000, logs(), T0 - MIN).post.isEmpty()) notEarly = false;
            // the app opens meanwhile and pushes the same plan again: the snooze stays
            ReminderCore.State sb2 = ReminderCore.setList(sb, L(it), T0 + 3 * MIN);
            ReminderCore.State sb3 = ReminderCore.boot(sb2, T0 + 4 * MIN);         // and the phone restarts
            ReminderCore.Fired f2 = ReminderCore.fire(sb3, back + 1000, logs(), T0 - MIN);
            if (f2.post.size() != 1) { allBack = false; continue; }
            ReminderCore.Item ag = f2.post.get(0);
            if (!(ag.call && ag.secs == 60 && kinds[k].equals(ag.kind) && ag.mark == it.mark && ag.ml == it.ml && ag.id == it.id)) allKept = false;
            if (!ReminderCore.done(f2.state, ag.id).snoozes.isEmpty()) allKept = false;
        }
        t("16a snooze sets the alarm to 10 min for every kind", armed);
        t("16b nothing comes back before then", notEarly);
        t("16c every kind comes back once, also after the app pushed the plan and after a restart", allBack);
        t("16d it comes back call-like with its kind, mark and water; Drank it or Done clears it", allKept);

        // 17. Quiet for today
        ReminderCore.Item q = item(500, T0, 0); q.call = true; q.quietEnd = T0 + 6 * H;
        t("17a covered: a silent notification until 4 AM, even when call-like", ReminderCore.showAs(q, 1, T0) == ReminderCore.SHOW_SILENT);
        t("17b after 4 AM (a late snooze) it alerts as usual", ReminderCore.showAs(q, 1, T0 + 6 * H) == ReminderCore.SHOW_CALL);
        t("17c not covered: as before", ReminderCore.showAs(item(501, T0, 0), 1, T0) == ReminderCore.SHOW_NORMAL);
        t("17d snooze and copy keep the quiet time", ReminderCore.snooze(new ReminderCore.State(), q, T0).snoozes.get(0).quietEnd == T0 + 6 * H);

        // 18. Edited or deleted reminders: their old alarm and their snooze never ring
        java.util.TimeZone IST = java.util.TimeZone.getTimeZone("Asia/Kolkata");
        ReminderCore.Item ra = item(600, T0, 0); ra.kind = "reminder"; ra.src = "cabc:v1"; ra.end = T0 + 3 * H;
        ReminderCore.State e1 = ReminderCore.setList(new ReminderCore.State(), L(ra), T0 - MIN);
        ReminderCore.Fired ef = ReminderCore.fire(e1, T0 + 1000, logs(), 0);
        ReminderCore.State e2 = ReminderCore.snooze(ef.state, ef.post.get(0), T0 + MIN);
        ReminderCore.State e3 = ReminderCore.setList(e2, new ArrayList<ReminderCore.Item>(), T0 + 2 * MIN, java.util.Arrays.asList("cother:v1"));
        t("18a deleted: its snooze is dropped and nothing rings later", e3.snoozes.isEmpty() && ReminderCore.nextAt(e3, T0 + 2 * MIN) == 0
            && ReminderCore.fire(e3, T0 + 20 * MIN, logs(), 0).post.isEmpty());
        ReminderCore.Item rb = ra.copy(); rb.src = "cabc:v2"; rb.at = T0 + 2 * H; rb.end = rb.at + 3 * H; rb.id = 601;
        ReminderCore.State e4 = ReminderCore.setList(e2, L(rb), T0 + 2 * MIN, java.util.Arrays.asList("cabc:v2"));
        t("18b edited (new time): the old snooze goes, only the new time is set", e4.snoozes.isEmpty() && e4.list.size() == 1 && ReminderCore.nextAt(e4, T0 + 2 * MIN) == T0 + 2 * H);
        ReminderCore.State e5 = ReminderCore.setList(e2, L(ra), T0 + 2 * MIN, java.util.Arrays.asList("cabc:v1"));
        t("18c unchanged: the snooze stays", e5.snoozes.size() == 1);
        ReminderCore.State e6 = ReminderCore.setList(e2, L(ra), T0 + 2 * MIN, null);
        t("18d an older app that does not say what exists: the snooze stays", e6.snoozes.size() == 1);
        ReminderCore.State e7 = ReminderCore.setList(new ReminderCore.State(), L(ra, ra.copy(), ra.copy()), T0 - MIN);
        t("18e oneOff reminder, oneOff alarm: the same id sent three times is kept once", e7.list.size() == 1);
        ReminderCore.State e8 = e7;
        for (int k = 0; k < 5; k++) e8 = ReminderCore.setList(e8, L(ra), T0 - MIN);
        t("18f pushed five times (app opens): still oneOff", e8.list.size() == 1 && ReminderCore.fire(e8, T0 + 1000, logs(), 0).post.size() == 1);

        // 19. A meal-linked reminder already shown is not shown again when the meal is logged later (its time moves)
        ReminderCore.Item ml1 = item(700, T0, 0); ml1.kind = "reminder"; ml1.src = "cmeal:v1"; ml1.once = "cmeal@2026-12-13"; ml1.end = T0 + 3 * H;
        ReminderCore.Fired mf = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(ml1), T0 - MIN), T0 + 1000, logs(), 0);
        ReminderCore.Item ml2 = ml1.copy(); ml2.id = 701; ml2.at = T0 + 40 * MIN; ml2.end = ml2.at + 3 * H; // lunch logged later: new time, new id
        ReminderCore.State ms2 = ReminderCore.setList(mf.state, L(ml2), T0 + 5 * MIN);
        t("19a shown once; the moved oneOff is not set again", mf.post.size() == 1 && ms2.list.isEmpty() && ReminderCore.fire(ms2, T0 + 41 * MIN, logs(), 0).post.isEmpty());
        ReminderCore.Item ml3 = ml1.copy(); ml3.id = 702; ml3.once = "cmeal@2026-12-14"; ml3.at = T0 + 24 * H; ml3.end = ml3.at + 3 * H;
        t("19b the next day it is set again", ReminderCore.setList(mf.state, L(ml3), T0 + 5 * MIN).list.size() == 1);

        // 20. A snooze that would land within 5 min of the next alert of the same kind merges into it
        ReminderCore.Item mw1 = item(800, T0, 200), mw2 = item(801, T0 + 13 * MIN, 200);
        ReminderCore.Fired wf = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(mw1, mw2), T0 - MIN), T0 + 1000, logs(), 0);
        ReminderCore.State ws = ReminderCore.snooze(wf.state, wf.post.get(0), T0 + 2 * MIN); // would come back at T0+12, next sip at T0+13
        t("20a water: no snooze, the next sip 1 min later is the oneOff alert", ws.snoozes.isEmpty() && ReminderCore.nextAt(ws, T0 + 2 * MIN) == T0 + 13 * MIN);
        ReminderCore.Item mw3 = item(802, T0 + 40 * MIN, 200);
        ReminderCore.Fired wf2 = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(mw1, mw3), T0 - MIN), T0 + 1000, logs(), 0);
        t("20b the next sip 28 min later: the snooze stays", ReminderCore.snooze(wf2.state, wf2.post.get(0), T0 + 2 * MIN).snoozes.size() == 1);
        ReminderCore.Item r1x = item(803, T0, 0); r1x.kind = "reminder"; r1x.src = "ca:v1";
        ReminderCore.Item r2x = item(804, T0 + 13 * MIN, 0); r2x.kind = "reminder"; r2x.src = "cb:v1";
        ReminderCore.Fired rf = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(r1x, r2x), T0 - MIN), T0 + 1000, logs(), 0);
        t("20c a different reminder near it: both stay (never lose oneOff)", ReminderCore.snooze(rf.state, rf.post.get(0), T0 + 2 * MIN).snoozes.size() == 1);
        ReminderCore.Item bt = item(805, T0 + 13 * MIN, 200); bt.kind = "bottle";
        ReminderCore.Fired mbf = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(mw1, bt), T0 - MIN), T0 + 1000, logs(), 0);
        t("20d a bottle step is another kind: the water snooze stays", ReminderCore.snooze(mbf.state, mbf.post.get(0), T0 + 2 * MIN).snoozes.size() == 1);

        // 21. Daily repeats keep going on the phone without the app, on the 4 AM day
        long mon9 = 1797219000000L; // Mon 2026-12-14 09:00 IST (03:30 UTC)
        t("21-0 test clock: Monday 9:00 in India", ReminderCore.appDow(mon9, IST) == 1);
        ReminderCore.Item dly = item(0, mon9, 0); dly.kind = "reminder"; dly.src = "cday:v1"; dly.rep = 127; dly.hm = 540; dly.end = mon9 + 3 * H;
        dly.id = ReminderCore.alertId(mon9, "cday");
        ReminderCore.State d0 = ReminderCore.setList(new ReminderCore.State(), L(dly), mon9 - H);
        ReminderCore.Fired d1 = ReminderCore.fire(d0, mon9 + 1000, logs(), 0, IST);
        t("21a after it rings, tomorrow 9:00 is set by the phone", d1.post.size() == 1 && ReminderCore.nextAt(d1.state, mon9 + MIN) == mon9 + 24 * H);
        ReminderCore.State dd = d1.state; long at = mon9 + 24 * H; boolean seven = true;
        for (int k = 0; k < 7; k++) {
            ReminderCore.Fired fk = ReminderCore.fire(dd, at + 1000, logs(), 0, IST);
            if (fk.post.size() != 1) seven = false;
            dd = fk.state; at += 24 * H;
        }
        t("21b a week without opening the app: it rings every day, oneOff alarm each", seven && dd.list.size() == 1);
        ReminderCore.State dp = ReminderCore.boot(d1.state, mon9 + 3 * 24 * H + 5 * H, IST); // phone off for 3 days
        t("21c after a long restart: the next 9:00 is set, nothing old rings", ReminderCore.nextAt(dp, mon9 + 3 * 24 * H + 5 * H) == mon9 + 4 * 24 * H
            && ReminderCore.fire(dp, mon9 + 3 * 24 * H + 5 * H, logs(), 0, IST).post.isEmpty());
        ReminderCore.Item wd = dly.copy(); wd.rep = 0b0111110; wd.src = "cwd:v1"; // weekdays
        long fri9 = mon9 + 4 * 24 * H;
        t("21d weekdays: after Friday comes Monday", ReminderCore.nextRepeat(fri9, 540, wd.rep, IST) == fri9 + 3 * 24 * H);
        long monNight = mon9 + 15 * H + 30 * MIN; // Tue 00:30, still Monday's app day
        t("21e 12:30 AM belongs to the day before (4 AM rule)", ReminderCore.appDow(monNight, IST) == 1);
        t("21f a Monday-only 12:30 AM reminder rings at 12:30 AM on Tuesday's date", ReminderCore.nextRepeat(mon9, 30, 1 << 1, IST) == monNight);
        t("21g ids match the app's (so the app's next list replaces it)", ReminderCore.alertId(mon9, "cday") == (int) (((mon9 / 60000L) * 7 + 1 + ReminderCore.alertId(0, "cday") - 1) % 2000000000L));

        // 22. Time zone or clock change: repeats move to their local time again
        java.util.TimeZone LON = java.util.TimeZone.getTimeZone("Europe/London");
        ReminderCore.State tz1 = ReminderCore.retime(d0, mon9 - H, LON);
        long lon9 = tz1.list.isEmpty() ? 0 : tz1.list.get(0).at;
        java.util.Calendar lc = java.util.Calendar.getInstance(LON); lc.setTimeInMillis(lon9);
        t("22a flew to London: the 9:00 reminder rings at 9:00 London time", tz1.list.size() == 1 && lc.get(java.util.Calendar.HOUR_OF_DAY) == 9 && lc.get(java.util.Calendar.MINUTE) == 0 && lon9 > mon9 - H);
        ReminderCore.Item oneOff = item(900, mon9 + 2 * H, 0); oneOff.kind = "todo";
        t("22b a oneOff-off keeps its moment (the app redoes it when opened)", ReminderCore.retime(ReminderCore.setList(new ReminderCore.State(), L(oneOff), mon9), mon9, LON).list.get(0).at == mon9 + 2 * H);
        java.util.TimeZone NY = java.util.TimeZone.getTimeZone("America/New_York");
        long mar7 = 1772895600000L - 24 * H; // Fri 2026-03-06 10:00 New York (EST); clocks go forward on Sunday Mar 8
        long n1 = ReminderCore.nextRepeat(mar7, 540, 127, NY), n2 = ReminderCore.nextRepeat(n1, 540, 127, NY);
        java.util.Calendar nc = java.util.Calendar.getInstance(NY); nc.setTimeInMillis(n2);
        t("22c daylight saving: still 9:00 local after the change (23 h apart, not 24)", n2 - n1 == 23 * H && nc.get(java.util.Calendar.HOUR_OF_DAY) == 9);

        // 23. Bottle steps with the app closed: a late "Drank it" never silences the next step
        for (int gap : new int[] { 15, 20 }) for (int late : new int[] { 1, 6, 10 }) {
            List<ReminderCore.Item> steps = new ArrayList<ReminderCore.Item>();
            for (int k = 1; k <= 7; k++) { ReminderCore.Item s1 = item(1000 + k, T0 + k * gap * MIN, 100); s1.kind = "bottle"; s1.end = s1.at + 30 * MIN; steps.add(s1); }
            ReminderCore.State qs = ReminderCore.setList(new ReminderCore.State(), steps, T0);
            List<ReminderCore.Log> qd = new ArrayList<ReminderCore.Log>(); int rang = 0;
            for (int k = 1; k <= 7; k++) {
                long qt = T0 + k * gap * MIN;
                ReminderCore.Fired qf = ReminderCore.fire(qs, qt, qd, T0); qs = qf.state;
                rang += qf.post.size();
                qd.add(new ReminderCore.Log(qt + late * MIN, 100));
            }
            t("23 bottle steps " + gap + " min apart, drunk " + late + " min late: all 7 ring", rang == 7);
        }

        // 24. Reject: like declining a call. Over at once, nothing logged, no snooze, never back; everything else stays
        boolean gone = true, others = true, twice = true, kept = true;
        for (String k : kinds) {
            ReminderCore.Item a1 = item(2000, T0, "water".equals(k) || "bottle".equals(k) ? 200 : 0), a2 = item(2001, T0 + 60 * MIN, a1.ml);
            a1.kind = a2.kind = k; a1.call = a2.call = true; a1.end = T0 + 3 * H; a1.src = "x1:v1"; a2.src = "x2:v1";
            ReminderCore.Fired fr = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(a1, a2), T0 - MIN), T0 + 1000, logs(), 0);
            ReminderCore.Item rj = fr.post.get(0); rj.postedAt = T0 + 1000;
            ReminderCore.State r = ReminderCore.reject(fr.state, rj, T0 + 2 * MIN);
            if (!r.snoozes.isEmpty() || !ReminderCore.answered(r, rj)) gone = false;
            // the app opens and sends the same plan again, five times, then the phone restarts
            for (int n = 0; n < 5; n++) r = ReminderCore.setList(r, L(a1, a2), T0 + (3 + n) * MIN);
            r = ReminderCore.boot(r, T0 + 10 * MIN);
            if (!ReminderCore.fire(r, T0 + 50 * MIN, logs(), 0).post.isEmpty()) gone = false;
            if (ReminderCore.nextAt(r, T0 + 10 * MIN) != T0 + 60 * MIN) others = false;
            ReminderCore.Fired f2 = ReminderCore.fire(r, T0 + 60 * MIN, logs(), 0);
            if (f2.post.size() != 1 || f2.post.get(0).id != 2001) others = false;
            ReminderCore.State rr2 = ReminderCore.reject(r, rj, T0 + 11 * MIN);
            if (rr2 != r || rr2.list.size() != 1) twice = false;
            if (!ReminderCore.snooze(r, rj, T0 + 11 * MIN).snoozes.isEmpty()) kept = false;
        }
        t("24a rejected: no snooze, not back after the app sends the plan again or after a restart (every kind)", gone);
        t("24b the next planned alert stays and rings", others);
        t("24c a second tap changes nothing", twice);
        t("24d a late Snooze tap does not bring a rejected alert back", kept);
        ReminderCore.Item o1 = item(2010, T0, 0), o2 = item(2011, T0, 0); o1.kind = o2.kind = "reminder"; o1.call = o2.call = true;
        o1.src = "o1:v1"; o2.src = "o2:v1"; o1.end = o2.end = T0 + 3 * H;
        ReminderCore.Fired of = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(o1, o2), T0 - MIN), T0, logs(), 0);
        ReminderCore.Item p1 = of.post.get(0), p2 = of.post.get(1); p1.postedAt = p2.postedAt = T0;
        ReminderCore.State os = ReminderCore.snooze(of.state, p2, T0 + MIN);
        os = ReminderCore.reject(os, p1, T0 + MIN);
        t("24e two alerts at once: rejecting one keeps the other's snooze", os.snoozes.size() == 1 && os.snoozes.get(0).id == 2011 && !ReminderCore.answered(os, p2));
        ReminderCore.State bk = ReminderCore.fire(os, T0 + 11 * MIN, logs(), 0).state;
        ReminderCore.Item again2 = p2.copy();
        t("24f snoozed, back, then rejected: over", !ReminderCore.answered(bk, again2) && ReminderCore.answered(ReminderCore.reject(bk, again2, T0 + 12 * MIN), again2)
            && ReminderCore.nextAt(ReminderCore.reject(bk, again2, T0 + 12 * MIN), T0 + 12 * MIN) == 0);
        t("24g rejecting an alert that was snoozed meanwhile drops that snooze", ReminderCore.reject(os, p2, T0 + 2 * MIN).snoozes.isEmpty());
        ReminderCore.Fired dr = ReminderCore.fire(d0, mon9 + 1000, logs(), 0, IST);
        ReminderCore.Item dp1 = dr.post.get(0); dp1.postedAt = mon9 + 1000;
        t("24h a daily reminder rejected today rings tomorrow", ReminderCore.nextAt(ReminderCore.reject(dr.state, dp1, mon9 + MIN), mon9 + MIN) == mon9 + 24 * H);
        t("24i rejected long after it timed out: still only this one goes", ReminderCore.nextAt(ReminderCore.reject(dr.state, dp1, mon9 + 5 * H), mon9 + 5 * H) == mon9 + 24 * H);
        t("24j Drank it tapped twice counts once", ReminderCore.answered(ReminderCore.done(of.state, p1, T0 + MIN), p1) && !ReminderCore.answered(of.state, p1));

        // 25. After a rejected sip the app opens: a plan that is behind wants a sip "in 5 minutes"
        ReminderCore.Item s1r = item(2100, T0, 200), later = item(2101, T0 + 90 * MIN, 200), soon = item(2102, T0 + 6 * MIN, 200);
        ReminderCore.Fired sf = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(s1r, later), T0 - MIN), T0, logs(), 0);
        ReminderCore.Item sr = sf.post.get(0); sr.postedAt = T0;
        ReminderCore.State rs1 = ReminderCore.setList(ReminderCore.reject(sf.state, sr, T0), L(soon, later), T0 + MIN);
        t("25a the new sip waits until 20 min after the Reject, the later one stays", ReminderCore.nextAt(rs1, T0 + MIN) == T0 + 20 * MIN && rs1.list.size() == 2 && rs1.list.get(1).at == T0 + 90 * MIN);
        ReminderCore.Item near = item(2103, T0 + 12 * MIN, 200);
        ReminderCore.Fired sf2 = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(s1r, near), T0 - MIN), T0, logs(), 0);
        t("25b a sip that was planned before the Reject keeps its time", ReminderCore.nextAt(ReminderCore.setList(ReminderCore.reject(sf2.state, sr, T0), L(near), T0 + MIN), T0 + MIN) == T0 + 12 * MIN);
        ReminderCore.Item bst = item(2104, T0 + 6 * MIN, 200); bst.kind = "bottle";
        t("25c a bottle step is not held back", ReminderCore.nextAt(ReminderCore.setList(ReminderCore.reject(sf.state, sr, T0), L(bst), T0 + MIN), T0 + MIN) == T0 + 6 * MIN);
        t("25d without a Reject nothing moves", ReminderCore.nextAt(ReminderCore.setList(sf.state, L(soon), T0 + MIN), T0 + MIN) == T0 + 6 * MIN);

        // 26. Two alerts on one page
        java.util.List<Integer> none1 = java.util.Arrays.asList(2010);
        t("26a the other alert comes on screen after one was answered", ReminderCore.nextWaiting(L(p1, p2), none1, T0 + MIN) == p2);
        ReminderCore.Item ncl = p2.copy(); ncl.call = false; ReminderCore.Item qt = p2.copy(); qt.quietEnd = T0 + H;
        t("26b not a normal or quiet one, not one you left with Back, not an old one", ReminderCore.nextWaiting(L(p1, ncl), none1, T0 + MIN) == null
            && ReminderCore.nextWaiting(L(p1, qt), none1, T0 + MIN) == null && ReminderCore.nextWaiting(L(p1, p2), java.util.Arrays.asList(2010, 2011), T0 + MIN) == null
            && ReminderCore.nextWaiting(L(p1, p2), none1, T0 + 31 * MIN) == null);
        t("26c the second tap of a double tap does not answer the next alert", !ReminderCore.tapCounts(1000, 1300) && ReminderCore.tapCounts(1000, 1600));

        // 27. The alert list audit
        List<String> liveD = java.util.Arrays.asList("cday:v1");
        ReminderCore.State late1 = ReminderCore.setList(d0, new ArrayList<ReminderCore.Item>(), mon9 + 2000, liveD);
        t("27a the app opens while an alarm is late: that alert still rings, once", ReminderCore.fire(late1, mon9 + 3000, logs(), 0, IST).post.size() == 1
            && ReminderCore.setList(d1.state, new ArrayList<ReminderCore.Item>(), mon9 + 2000, liveD).list.isEmpty());
        t("27b not when it was deleted meanwhile", ReminderCore.setList(d0, new ArrayList<ReminderCore.Item>(), mon9 + 2000, java.util.Arrays.asList("cother:v1")).list.isEmpty());
        ReminderCore.State ck = ReminderCore.retime(d1.state, mon9 + 30000, IST);
        t("27c the phone corrects its clock just after an alert rang: it does not ring again, tomorrow's stays", ck.list.size() == 1 && ck.list.get(0).at == mon9 + 24 * H);
        ReminderCore.Item mo = dly.copy(); mo.once = "cday@2026-12-14";
        ReminderCore.State mo1 = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(mo), mon9 - H), mon9, logs(), 0, IST).state;
        t("27d a meal reminder the phone repeats by itself keeps its once-a-day key", mo1.list.size() == 1 && "cday@2026-12-15".equals(mo1.list.get(0).once));
        ReminderCore.State mo2 = ReminderCore.fire(mo1, mon9 + 24 * H, logs(), 0, IST).state;
        ReminderCore.Item mv = mo.copy(); mv.id = 777; mv.at = mon9 + 25 * H; mv.end = mv.at + 3 * H; mv.once = "cday@2026-12-15";
        t("27e so lunch logged later that day does not ring it a second time", ReminderCore.setList(mo2, L(mv), mon9 + 24 * H + 30 * MIN).list.isEmpty());
        ReminderCore.Item gw = item(2200, T0, 200), gb = item(2201, T0, 200), gr = item(2202, T0, 0); gb.kind = "bottle"; gr.kind = "reminder";
        List<ReminderCore.Item> gp = ReminderCore.fire(ReminderCore.setList(new ReminderCore.State(), L(gw, gb, gr), T0 - MIN), T0, logs(), 0, IST, true).post;
        t("27f goal reached with the app closed: no water sip, the bottle step and the reminder still come", gp.size() == 2 && gp.get(0).id == 2202 && gp.get(1).id == 2201);
        ReminderCore.State ofs = ReminderCore.off(ReminderCore.snooze(d1.state, dly, mon9 + MIN));
        t("27g alerts turned off: planned and snoozed ones go", ofs.list.isEmpty() && ofs.snoozes.isEmpty() && ReminderCore.nextAt(ofs, mon9 + MIN) == 0);
        ReminderCore.Item shw = ra.copy(); shw.postedAt = T0;
        t("27h an alert still showing closes when its reminder was deleted or changed, not otherwise", ReminderCore.stale(shw, java.util.Arrays.asList("cabc:v2"), logs(), T0 + MIN)
            && !ReminderCore.stale(shw, java.util.Arrays.asList("cabc:v1"), logs(), T0 + MIN) && !ReminderCore.stale(shw, null, logs(), T0 + MIN));
        ReminderCore.Item shs = item(2203, T0, 200); shs.postedAt = T0;
        t("27i a sip alert closes when you drank after it", ReminderCore.stale(shs, null, logs(T0 + MIN, 100), T0 + 2 * MIN) && !ReminderCore.stale(shs, null, logs(T0 - MIN, 100), T0 + 2 * MIN));

        // 28. Clock or time zone change: nothing rings twice, moves back or gets lost
        ReminderCore.Item tm = dly.copy(); tm.at = mon9 + 24 * H; tm.end = tm.at + 3 * H; tm.once = "cday@2026-12-15";
        ReminderCore.State te = ReminderCore.setList(new ReminderCore.State(), L(tm), mon9 - 2 * H);
        t("28a a dose ticked early today does not ring again", ReminderCore.retime(te, mon9 - H, IST).list.get(0).at == mon9 + 24 * H);
        ReminderCore.Item pl = tm.copy(); pl.once = "";
        t("28b the same without a once-a-day key", ReminderCore.retime(ReminderCore.setList(new ReminderCore.State(), L(pl), mon9 - 2 * H), mon9 - H, IST).list.get(0).at == mon9 + 24 * H);
        ReminderCore.Item lunch = mo.copy(); lunch.at = mon9 + 2 * H; lunch.end = lunch.at + 3 * H;
        ReminderCore.State lm = ReminderCore.retime(ReminderCore.setList(new ReminderCore.State(), L(lunch), mon9 - H), mon9 + H, IST);
        t("28c a reminder moved later by a late lunch keeps its new time", lm.list.size() == 1 && lm.list.get(0).at == mon9 + 2 * H);
        ReminderCore.State du = ReminderCore.retime(d0, mon9 + 5 * MIN, IST);
        t("28d due but not rung yet: it still rings", du.list.size() == 1 && du.list.get(0).at == mon9 && ReminderCore.fire(du, mon9 + 5 * MIN, logs(), 0, IST).post.size() == 1);

        System.out.println(bad == 0 ? "ALL PASSED" : bad + " FAILED");
        System.exit(bad == 0 ? 0 : 1);
    }
}
