// The alert schedule for the next 24 hours (pure). Ports `toMin`, `context`, `R`, `atMin`, `buildSchedule`
// (window.__buildSchedule) and `goFor` from the reminders block (index.html ~6524-6634, 6644).
// Water plan / bottle plan alerts belong to other modules: pass them in as functions of the horizon.
import { dosesOn, isLow, medDue, meds, type Med } from '../track/meds';
import type { AllData, CustomReminder, Settings } from '../storage/types';
import { getTodayKey, keyToDate, shiftDateKey, sortEntries } from '../time/day';
import { todoDays } from '../todos/dates';
import { getWaterTotal, extractWaterMl } from '../history/water';
import { BOTTLE_OPEN_MS } from '../water/bottlePace';
import { mealFire, mealOf, mealReason } from './meal';
import { modeGap, type GapCtx } from './waterGap';

export interface ScheduleItem {
  at: number;
  title: string;
  body: string;
  tag: string;
  channel?: string;
  [k: string]: unknown;
}

/** "HH:MM" -> minutes since midnight (no 4 AM shift). Junk gives NaN, as in the old code. */
export function remToMin(t: unknown): number {
  const p = String(t || '').split(':');
  return +p[0] * 60 + (+p[1] || 0);
}

export interface SchedCtx extends GapCtx {
  goals: string[];
  /** minutes of the last water entry today (sorted 4 AM order), or null */
  lastWater: number | null;
}

/** Old `context()`: this person's state from the log. `waterMl` / `waterTotal` default to the local copies. */
export function schedContext(
  settings: Settings,
  data: AllData,
  now: Date,
  target: number,
  waterMl: (text: string) => number = extractWaterMl,
  waterTotal = getWaterTotal,
): SchedCtx {
  const pr = settings.profile || {};
  const key = getTodayKey(now);
  const day = (k: string) => (Array.isArray(data[k]) ? data[k] : []);
  const es = day(key);
  const texts = day(shiftDateKey(key, -1))
    .concat(es)
    .map((e) => e.text || '');
  const waters = sortEntries(es.filter((e) => e.cat === 'water' && waterMl(e.text) > 0));
  return {
    now: now.getHours() * 60 + now.getMinutes(),
    wake: remToMin(pr.wake || '06:30'),
    bed: remToMin(pr.bed || '23:00'),
    target,
    total: waterTotal(es),
    activity: pr.activity || 'moderate',
    goals: pr.goals || [],
    texts,
    lastWater: waters.length ? remToMin(waters[waters.length - 1].time) : null,
  };
}

/** Old `R()`: the reminder settings with defaults filled in (does not change `settings`). */
export function remSettings(settings: Settings): { water: { on: boolean; mode: string }; custom: CustomReminder[] } {
  const r = settings.reminders || {};
  return { water: r.water || { on: true, mode: 'smart' }, custom: r.custom || [] };
}

/** How far ahead alerts are set. The phone keeps daily repeats going by itself after that (ReminderCore.roll). */
export const SCHED_HORIZON_MS = 24 * 3600000;
/** An alert this close is left as it is: the phone or the server is ringing it. Any later one must be in the list,
 * because the list replaces what was set before (an app opened in the last minute used to silence that alert). */
export const SOON_MS = 5000;
/** The phone (one alarm, its own list): reminders, medicines and dated to-dos are set this far ahead. */
export const FAR_DAYS = 60;
export const PHONE_MAX = 200;
/** Never more alerts than this at once (Android allows about 500 alarms per app; one per reminder is plenty). */
export const SCHED_MAX = 60;
/** The app day starts at 4 AM: a 1:00 AM reminder belongs to the day before. */
export const DAY_START_MIN = 240;

/** Day of the week (0 = Sunday) of the 4 AM day a time belongs to: 1:00 AM on Tuesday counts as Monday. */
export function appDow(at: number): number {
  return new Date(at - DAY_START_MIN * 60000).getDay();
}
/** A time on a 4 AM day: minutes before 4 AM fall on the next calendar date ("Monday 1:00 AM" is Tuesday's date). */
export function appAt(key: string, minutes: number): number {
  const d = keyToDate(key);
  if (minutes < DAY_START_MIN) d.setDate(d.getDate() + 1);
  d.setHours(0, minutes, 0, 0);
  return d.getTime();
}
/** The 4 AM day ("YYYY-MM-DD") of a time. */
export function appDayKey(at: number): string {
  return getTodayKey(new Date(at));
}
/** Days as a bit mask for the phone (bit 0 = Sunday); no days chosen = every day. */
export function daysMask(days: readonly number[] | undefined): number {
  if (!days || !days.length) return 127;
  return days.reduce((m, d) => (d >= 0 && d <= 6 ? m | (1 << d) : m), 0) || 127;
}
/** Short, stable fingerprint of what makes a reminder ring when it does. A change gives a new one. */
export function ver(parts: readonly unknown[]): string {
  const t = JSON.stringify(parts);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
export function customSrc(x: CustomReminder): string {
  return 'c' + x.id + ':' + ver([x.time, x.label, x.days || [], x.meal || null, x.on !== false, x.alert || '']);
}
export function todoSrc(t: { id: string; text: string; due?: string; time?: string }): string {
  return 't' + t.id + ':' + ver([t.text, t.due || '', t.time || '']);
}
export function dailySrc(d: { id: string; text: string; time: string }): string {
  return 'td' + d.id + ':' + ver([d.text, d.time]);
}
/** One dose time of a medicine (tag "m<id>-<HHMM>"). */
export function medSrc(m: Med, time: string): string {
  return 'm' + m.id + '-' + time.replace(':', '') + ':' + ver([m.name, m.dose || '', time, m.days || []]);
}
/**
 * Every reminder that exists right now, as the phone knows it ("<tag>:<version>"). A snooze whose reminder is not
 * in here (deleted, turned off or changed) is dropped on the phone, so it never rings again.
 */
export function liveSources(settings: Settings, now: Date = new Date()): string[] {
  const out: string[] = [];
  remSettings(settings).custom.forEach((x) => {
    if (x && x.on !== false) out.push(customSrc(x));
  });
  (settings.todos || []).forEach((t) => {
    if (t && !t.done && t.due && t.time) out.push(todoSrc(t));
  });
  (settings.todoDaily || []).forEach((d) => {
    if (d && d.time) out.push(dailySrc(d));
  });
  // a dose already ticked today: its snooze and its alert are not needed any more
  const ticked = dosesOn(settings, getTodayKey(now)).filter((x) => x.at);
  meds(settings).forEach((m) => {
    if (m.on !== false)
      (m.times || []).forEach((t) => {
        if (!ticked.some((x) => x.med.id === m.id && x.time === t)) out.push(medSrc(m, t));
      });
  });
  return out;
}

/** Old `atMin`: local midnight of today (calendar day of `nowMs`) + dayOffset days + minutes. */
export function atMin(nowMs: number, dayOffset: number, minutes: number): number {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime() + dayOffset * 86400000 + minutes * 60000;
}

export interface ScheduleInput {
  now: Date;
  settings: Settings;
  ctx: SchedCtx;
  /** water plan v1 on (`__wp.on()`) */
  wpOn?: boolean;
  /** water plan v2 on (`__wp2ui.on()`) */
  wp2On?: boolean;
  /** `__wp2ui.reminders(horizon)` / `__wp.reminders(horizon)` (whichever is on) */
  planReminders?: (horizon: number) => ScheduleItem[];
  /** `__bottlePace.alerts(horizon)` */
  bottleAlerts?: (horizon: number) => ScheduleItem[];
  /**
   * For the phone's own list (app level 6): also the next time of every reminder, medicine and dated to-do that is
   * further away than 24 hours, so "Monday 9:00" rings when the app was last opened on Thursday.
   */
  phone?: boolean;
  /** Today's logs, so meal-linked reminders follow when a meal was really eaten. */
  data?: AllData;
}

const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const tasks = (n: number) => n + (n === 1 ? ' task is' : ' tasks are');

/** Custom reminders, to-dos, to-do nudges, bottle, water plan or the older smart water alerts. Max 14 (60 with a water plan). */
/** The phone's notification channel of your own reminders and meal reminders: high, with vibration. */
export const REMINDER_CHANNEL = 'reminders';

export function buildSchedule(i: ScheduleInput): ScheduleItem[] {
  const r = remSettings(i.settings);
  let out: ScheduleItem[] = [];
  const nowMs = i.now.getTime();
  const c = i.ctx;
  const horizon = nowMs + SCHED_HORIZON_MS;
  const A = (d: number, m: number) => atMin(nowMs, d, m);
  // the days to look at for a repeating alert, and its next time when that is further than 24 hours away (phone only)
  const days = i.phone ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [0, 1];
  const DAY = (d: number, m: number) =>
    d < 2 ? A(d, m) : new Date(i.now.getFullYear(), i.now.getMonth(), i.now.getDate() + d, 0, m).getTime();
  const tooFar = (at: number, found: boolean) => at > horizon && (!i.phone || found);
  // custom reminders
  r.custom.forEach((x) => {
    if (x.on === false) return;
    const ml = mealOf(x);
    if (ml) {
      // linked to a meal: today's real meal time moves it (cancelled and set again on each rebuild)
      let found = false;
      for (const d of days) {
        const f = mealFire(ml, i.data || {}, i.settings, i.now, d);
        if (f.at == null || f.at <= nowMs + SOON_MS || tooFar(f.at, found)) continue;
        if (x.days && x.days.length && x.days.indexOf(appDow(f.at)) < 0) continue;
        found = true;
        out.push({
          at: f.at,
          title: x.label || 'Reminder',
          body: cap1(mealReason(ml, f)),
          tag: 'c' + x.id,
          channel: REMINDER_CHANNEL,
          src: customSrc(x),
          // the phone repeats it at the usual time when the app is not opened for a day
          rep: daysMask(x.days),
          hm: Math.round(((f.planned - atMin(f.planned, 0, 0)) / 60000) % 1440),
          // shown once a day: logging the meal later moves its time, but it does not ring a second time
          once: 'c' + x.id + '@' + appDayKey(f.at),
        });
      }
      return;
    }
    const hm = remToMin(x.time);
    let found = false;
    for (const d of days) {
      const at = DAY(d, hm);
      if (at <= nowMs + SOON_MS || tooFar(at, found)) continue;
      // the 4 AM day decides the weekday: "Monday 1:00 AM" rings in the night after Monday
      if (x.days && x.days.length && x.days.indexOf(appDow(at)) < 0) continue;
      found = true;
      out.push({
        at,
        title: x.label || 'Reminder',
        body: 'Your reminder for ' + x.time,
        tag: 'c' + x.id,
        channel: REMINDER_CHANNEL,
        src: customSrc(x),
        rep: daysMask(x.days),
        hm,
      });
    }
  });
  // medicines: each dose at its time on its days, unless it is already ticked that day
  meds(i.settings).forEach((m) => {
    if (m.on === false) return;
    (m.times || []).forEach((t) => {
      const hm = remToMin(t);
      let found = false;
      for (const d of days) {
        const at = DAY(d, hm);
        if (at <= nowMs + SOON_MS || tooFar(at, found)) continue;
        const k = appDayKey(at);
        if (!medDue(m, k)) continue;
        if (dosesOn(i.settings, k).some((x) => x.med.id === m.id && x.time === t && x.at)) continue;
        found = true;
        out.push({
          at,
          title: m.name,
          body:
            (m.dose ? m.dose + ', ' : '') +
            'your dose for ' +
            t +
            (isLow(m) ? '. Running low: ' + m.stock + ' left.' : '.'),
          tag: 'm' + m.id + '-' + t.replace(':', ''),
          channel: REMINDER_CHANNEL,
          src: medSrc(m, t),
          rep: daysMask(m.days),
          hm,
          // a dose ticked in the app before its time is not rung; one ring per dose per day
          once: 'm' + m.id + '-' + t.replace(':', '') + '@' + k,
        });
      }
    });
  });
  // to-dos: alerts at their time, plus a morning and an evening nudge for open tasks
  try {
    const tk = getTodayKey(i.now);
    const todos = (i.settings.todos || []).filter((t) => t && !t.done && t.due);
    todos.forEach((t) => {
      if (!t.time) return;
      const off = todoDays(tk, t.due);
      if (off < 0 || off > (i.phone ? FAR_DAYS : 1)) return;
      const at = appAt(t.due, remToMin(t.time)); // on its 4 AM day: a 1:00 AM to-do is in the night after its day
      if (at > nowMs + SOON_MS && (i.phone || at <= horizon))
        out.push({ at, title: 'To-do', body: t.text, tag: 't' + t.id, src: todoSrc(t) });
    });
    // every-day to-dos: tomorrow's copy does not exist yet, so its alert is set from the saved pattern
    (i.settings.todoDaily || []).forEach((d) => {
      if (!d || !d.time) return;
      const hm = remToMin(d.time);
      const at = appAt(shiftDateKey(tk, 1), hm);
      if (at > nowMs + SOON_MS && (i.phone || at <= horizon))
        out.push({ at, title: 'To-do', body: d.text, tag: 'td' + d.id, src: dailySrc(d), rep: 127, hm });
    });
    // between midnight and 4 AM the coming morning already belongs to the next app day
    const night = i.now.getHours() < DAY_START_MIN / 60;
    const nT = todos.filter((t) => t.due <= (night ? shiftDateKey(tk, 1) : tk)).length;
    const nM = night ? 0 : todos.filter((t) => t.due === shiftDateKey(tk, 1)).length;
    const amT = A(0, c.wake + 45);
    const pmT = A(0, 18 * 60 + 30);
    if (nT && amT > nowMs + SOON_MS)
      out.push({
        at: amT,
        title: 'Your to-do today',
        body: tasks(nT) + ' waiting. Open Daily Log to see them.',
        tag: 'todo-am',
      });
    if (nT && pmT > nowMs + SOON_MS)
      out.push({ at: pmT, title: 'Still to do today', body: tasks(nT) + ' still open.', tag: 'todo-pm' });
    if (nM) {
      const amM = A(1, c.wake + 45);
      if (amM <= horizon + 3600000)
        out.push({ at: amM, title: 'Your to-do today', body: tasks(nM) + ' planned for today.', tag: 'todo-am' });
    }
  } catch {
    /* as the old code: a broken to-do list skips the to-do alerts */
  }
  // an open bottle: one nudge to log it, and no water reminders while you are drinking it. They come back after its
  // last step: this list is all the phone has until the app is opened again.
  const bo = i.settings.bottleOpen;
  const bottleOn = !!(bo && bo.start && nowMs - bo.start < BOTTLE_OPEN_MS);
  if (bottleOn && bo) {
    const nb = bo.start + 3 * 3600000;
    if (nb > nowMs + SOON_MS && nb <= horizon)
      out.push({ at: nb, title: 'Your water bottle', body: 'Finished it? Tap to log it.', tag: 'bottle' });
  }
  if (bottleOn) {
    try {
      if (i.bottleAlerts) out = out.concat(i.bottleAlerts(horizon));
    } catch {
      /* ignored as before */
    }
  }
  const lastStep = out.reduce((m, x) => (isWaterAlert(x) === 'bottle' ? Math.max(m, x.at) : m), 0);
  const waterFrom = bottleOn && lastStep ? lastStep : 0;
  const sips = (list: ScheduleItem[]) => list.filter((x) => x.at > waterFrom);
  // water plan (when it is on) or the older smart water reminders
  const wp2On = !!i.wp2On;
  const wpOn = !!i.wpOn || wp2On;
  if (wpOn) {
    try {
      if (i.planReminders) out = out.concat(sips(i.planReminders(horizon)));
    } catch {
      /* ignored as before */
    }
  } else if (r.water.on !== false && c.total < c.target) {
    const water: ScheduleItem[] = [];
    const plan = modeGap(c, r.water.mode);
    const gap = plan.gap;
    const amt = Math.min(300, Math.max(150, Math.round((c.target - c.total) / 6 / 50) * 50));
    const last = Number.isFinite(c.lastWater) ? c.lastWater : null;
    let t = last === null ? Math.max(c.now + 5, c.wake + 30) : Math.max(c.now + 5, last + gap);
    const mt0 = i.settings.mealTimes || {};
    const DEF = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } as const;
    const meals = (['breakfast', 'lunch', 'dinner'] as const).map((k) => remToMin(mt0[k] || DEF[k]));
    let n = 0;
    const bed = c.bed > c.wake ? c.bed : c.bed + 1440; // bedtime after midnight
    while (t < bed && n < 7) {
      const mt = meals.filter((m) => t > m - 35 && t < m)[0];
      if (mt !== undefined) t = mt + 30;
      if (t >= bed) break;
      water.push({
        at: A(0, t),
        title: last === null && n === 0 ? 'No water yet today' : 'Time for water',
        body:
          'About ' +
          amt +
          ' ml now.' +
          (plan.reasons.length && n === 0
            ? ' ' + plan.reasons[0].charAt(0).toUpperCase() + plan.reasons[0].slice(1) + '.'
            : ''),
        tag: 'water',
      });
      t += gap;
      n++;
    }
    // tomorrow morning
    const tm = A(1, c.wake + 30);
    if (tm < horizon + 3600000)
      water.push({ at: tm, title: 'Good morning', body: 'Start the day with a glass of water.', tag: 'water' });
    out = out.concat(sips(water));
  }
  return waterGuards(
    out.filter((x) => x.at > nowMs).sort((a, b) => a.at - b.at),
    c,
    nowMs,
  ).slice(0, i.phone ? PHONE_MAX : wpOn ? SCHED_MAX : 14);
}

/** Water and bottle alerts are kept apart by at least this long (one buzz every 15 minutes at most). */
export const WATER_MIN_GAP_MS = 15 * 60000;
/** No sip alert this soon after water was logged. */
export const WATER_RECENT_MS = 20 * 60000;

/** Is this a water sip alert (plan / smart water) or a bottle step? The bottle's "Finished it?" note is neither. */
export function isWaterAlert(x: Pick<ScheduleItem, 'tag'> & { wp2?: unknown }): 'water' | 'bottle' | '' {
  const t = String(x.tag || '');
  if (/^bp\d/.test(t)) return 'bottle';
  if (x.wp2 || t === 'water' || t.indexOf('water') === 0 || t.indexOf('wp') === 0) return 'water';
  return '';
}

/**
 * Last rules for water alerts, after every kind is in the list (sorted by time):
 * 1. no water alert between bedtime and wake time. Bottle steps are not held back by the wake time (you opened the
 *    bottle, so you are up) and stop by themselves 2 hours before bed;
 * 2. no sip alert within 20 minutes after the last water log (bottle steps keep their own pace);
 * 3. at most one water or bottle alert every 15 minutes: when two fall closer, the earlier one stays.
 * Other alerts (reminders, to-dos, medicines) are never touched.
 */
export function waterGuards(list: ScheduleItem[], c: SchedCtx, nowMs: number): ScheduleItem[] {
  const wake = Number.isFinite(c.wake) ? c.wake : 390;
  const bed = Number.isFinite(c.bed) ? c.bed : 1380;
  const asleep = (at: number) => {
    const d = new Date(at);
    const m = d.getHours() * 60 + d.getMinutes();
    return bed > wake ? m >= bed || m < wake : m >= bed && m < wake;
  };
  const lastAt = c.lastWater === null || c.lastWater === undefined ? null : atMin(nowMs, 0, c.lastWater);
  let prev = -Infinity;
  return list.filter((x) => {
    const k = isWaterAlert(x);
    if (!k) return x.tag !== 'bottle' || !asleep(x.at); // no "Finished it?" in the night
    if (k !== 'bottle' && asleep(x.at)) return false;
    if (k === 'water' && lastAt !== null && lastAt <= nowMs && x.at - lastAt < WATER_RECENT_MS) return false;
    if (x.at - prev < WATER_MIN_GAP_MS) return false;
    prev = x.at;
    return true;
  });
}

/**
 * Which screen a tapped alert opens.
 * OLD-BUG: real to-do and custom reminder ids are base-36 times that start with a letter ("mj3k..."), so tags like
 * "tmj3k..." / "cmj3k..." do not match /^t\d/ or /^c\d/ and give '' (nothing opens); only "todo-am"/"todo-pm" work.
 */
export function goFor(tag: unknown): '' | 'water' | 'todo' | 'reminders' {
  const t = String(tag || '');
  return t === 'water' || t === 'bottle'
    ? 'water'
    : t.indexOf('todo') === 0 || /^t\d/.test(t)
      ? 'todo'
      : /^c\d/.test(t)
        ? 'reminders'
        : '';
}

/** What `pushSchedule` compares to skip a resend: [at, title, body] of each item (+ the alerts flag on Android). */
export function scheduleSig(list: readonly ScheduleItem[]): string {
  return JSON.stringify(list.map((r) => [r.at, r.title, r.body]));
}
