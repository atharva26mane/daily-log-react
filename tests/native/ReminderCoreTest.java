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

        System.out.println(bad == 0 ? "ALL PASSED" : bad + " FAILED");
        System.exit(bad == 0 ? 0 : 1);
    }
}
