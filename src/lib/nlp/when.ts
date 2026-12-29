// Due days from words, ported 1:1 from the old index.html NLP block (~8542-8577):
// `parseWhen` (window.__nlpParse), `bucket`, window.__nlpFix, `friendly`. Also the to-do block's
// `dueFor` (window.__todoDueFor, ~7572) and `days`, because parseWhen needs them for "this week" /
// "this month". The to-do area may have its own copy; this one is the same rule.
import { getTodayKey, pad2, shiftDateKey, type DayKey, type HHMM } from '../time/day';
import { findTimes } from './times';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const MON_NICE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const MONTH_WORD =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_RE = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ' + MONTH_WORD + '\\b');
const WEEKDAY_RE =
  /\b(?:on|this|next|coming|by|before) (sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)\b/;

/** The next real date for "31 jan"; null for a date that does not exist ("31 feb"). */
function dateFrom(today: DayKey, day: number, month: string): DayKey | null {
  const mi = MONTHS.indexOf(month.slice(0, 3));
  const y = noonOf(today).getFullYear();
  for (const yy of [y, y + 1]) {
    const k = yy + '-' + pad2(mi + 1) + '-' + pad2(day);
    if (k >= today && day >= 1 && new Date(yy, mi, day, 12).getMonth() === mi) return k;
  }
  return null;
}

/** Old `dd`: a day key at local noon (so DST never moves the day). */
export function noonOf(k: DayKey): Date {
  return new Date(k + 'T12:00:00');
}
function dkey(d: Date): DayKey {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
/** Whole days from a to b (b - a). Old `dayDiff` / to-do `days`. */
export function dayDiff(a: DayKey, b: DayKey): number {
  return Math.round((noonOf(b).getTime() - noonOf(a).getTime()) / 864e5);
}
function toMin(t: unknown): number {
  const p = String(t || '0:0').split(':');
  return +p[0] * 60 + (+p[1] || 0);
}

export type TodoWhen = 'today' | 'daily' | 'tomorrow' | 'week' | '2weeks' | 'month';

/** Old to-do `dueFor(w)`: the due day for a "when" bucket. Anything unknown counts as "month". */
export function todoDueFor(w: string, now: Date = new Date()): DayKey {
  const t = getTodayKey(now);
  if (w === 'today' || w === 'daily') return t;
  if (w === 'tomorrow') return shiftDateKey(t, 1);
  if (w === 'week') {
    let add = (7 - noonOf(t).getDay()) % 7;
    if (add < 2) add += 7;
    return shiftDateKey(t, add);
  }
  if (w === '2weeks') return shiftDateKey(t, 14);
  const d = noonOf(t);
  let k = dkey(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  if (dayDiff(t, k) < 3) k = dkey(new Date(d.getFullYear(), d.getMonth() + 2, 0));
  return k;
}

export interface When {
  due: DayKey | null;
  time: HHMM | '';
  ambiguous: boolean;
}

/** Day and first clock time in a sentence. */
export function parseWhen(text: unknown, now: Date = new Date()): When {
  const t =
    ' ' +
    String(text || '')
      .toLowerCase()
      .replace(/[.,!?]/g, ' ') +
    ' ';
  const today = getTodayKey(now);
  const out: When = { due: null, time: '', ambiguous: false };
  let m: RegExpMatchArray | null;
  const ft = findTimes(text)[0];
  if (ft) {
    out.time = ft.time;
    out.ambiguous = ft.ambiguous;
  }
  if (/\bday after tomorrow\b/.test(t)) out.due = shiftDateKey(today, 2);
  else if (/\b(tomorrow|tmrw|tomo)\b/.test(t)) out.due = shiftDateKey(today, 1);
  else if ((m = t.match(/\bin (\d+|a|an|one|two|three|four|five|six|seven) (day|week|month)s?\b/))) {
    const n = NUM[m[1]] || +m[1];
    out.due =
      m[2] === 'day'
        ? shiftDateKey(today, n)
        : m[2] === 'week'
          ? shiftDateKey(today, 7 * n)
          : shiftDateKey(today, 30 * n);
  } else if ((m = t.match(DATE_RE))) {
    out.due = dateFrom(today, +m[1], m[2]);
  } else if (/\bnext week\b/.test(t)) {
    const d0 = noonOf(today).getDay();
    out.due = shiftDateKey(today, (8 - d0) % 7 || 7);
  } else if (/\b(this weekend|weekend)\b/.test(t)) {
    const ds = noonOf(today).getDay();
    out.due = shiftDateKey(today, ds === 6 ? 0 : (6 - ds + 7) % 7);
  } else if ((m = t.match(WEEKDAY_RE))) {
    const diff = (WD.indexOf(m[1].slice(0, 3)) - noonOf(today).getDay() + 7) % 7;
    out.due = shiftDateKey(today, diff || 7);
  } else if (/\bnext month\b/.test(t)) {
    const dn = noonOf(today);
    out.due = dkey(new Date(dn.getFullYear(), dn.getMonth() + 1, 1));
  } else if (/\b(this month|end of (the )?month)\b/.test(t)) out.due = todoDueFor('month', now);
  else if (/\bthis week\b/.test(t)) out.due = todoDueFor('week', now);
  else if (/\b(today|tonight|this (morning|afternoon|evening)|later)\b/.test(t)) out.due = today;
  return out;
}

/** Old `bucket(due)`: the to-do "when" for a due day. */
export function bucket(due: DayKey, now: Date = new Date()): TodoWhen {
  const n = dayDiff(getTodayKey(now), due);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 7 ? 'week' : n <= 14 ? '2weeks' : 'month';
}

/** The fields of a chat card that window.__nlpFix may touch. */
export interface NlpFixable {
  cat?: string;
  text?: string;
  time?: string;
  due?: string;
  when?: string;
  repeat?: string;
  once?: boolean;
}

/**
 * Old window.__nlpFix: the card's date and time are replaced with what the code finds in the part of the
 * user's sentence that matches the card's words. An ambiguous code time does not override an AI time with
 * the same 12-hour hour. Returns a new card (the old one mutated in place).
 */
export function nlpFix<T extends NlpFixable>(card: T, userText: unknown, n: number, now: Date = new Date()): T {
  const p: T = { ...card };
  const words = String(p.text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  let best: string | null = null;
  let bs = 0;
  String(userText || '')
    .split(/,|;|\band\b|\bthen\b|\balso\b/i)
    .forEach((cl) => {
      const c = cl.toLowerCase();
      const sc = words.filter((w) => c.indexOf(w) >= 0).length;
      if (sc > bs) {
        bs = sc;
        best = cl;
      }
    });
  const r = parseWhen(best || (n === 1 ? userText : p.text), now);
  if (r.due) {
    p.due = r.due;
    p.when = bucket(r.due, now);
    if (p.cat === 'reminder' && (p.repeat === 'today' || p.repeat === 'tomorrow')) {
      const dn = dayDiff(getTodayKey(now), r.due);
      p.repeat = dn <= 0 ? 'today' : dn === 1 ? 'tomorrow' : p.repeat;
      if (dn > 1) p.once = true;
    }
  }
  if (r.time) {
    const aiH = p.time ? (toMin(p.time) / 60) | 0 : -1;
    const codeH = ((toMin(r.time) / 60) | 0) % 12;
    if (r.ambiguous && (aiH < 0 || aiH % 12 === codeH)) {
      // Ask E: no am/pm said: the nearest time still ahead today that makes sense (never 1-5 at night)
      const today = getTodayKey(now);
      if (!p.due || p.due === today) p.time = nearestSensible(r.time, now);
      else if (aiH < 0) p.time = r.time;
    } else p.time = r.time;
  }
  return p;
}

/**
 * "at 8" with no am/pm: 08:00 or 20:00, whichever is next from now. Times from 1:00 to 5:59 at night are never
 * picked (a reminder at 3 means 3 pm). When both have passed today, the morning one (it rings tomorrow).
 */
export function nearestSensible(time: string, now: Date): string {
  const m = toMin(time);
  const h = ((m / 60) | 0) % 12;
  const mi = m % 60;
  const nowM = now.getHours() * 60 + now.getMinutes();
  const opts = [h * 60 + mi, (h + 12) * 60 + mi].filter((x) => !(x >= 60 && x < 360));
  const next = opts.find((x) => x > nowM);
  const pick = next !== undefined ? next : opts[0];
  return String((pick / 60) | 0).padStart(2, '0') + ':' + String(pick % 60).padStart(2, '0');
}

/** Old `friendly(due)`: "today", "tomorrow", a weekday within 6 days, else "12 Jan". */
export function friendlyDue(due: DayKey, now: Date = new Date()): string {
  const n = dayDiff(getTodayKey(now), due);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  const d = noonOf(due);
  return n <= 6 ? DAY_LONG[d.getDay()] : d.getDate() + ' ' + MON_NICE[d.getMonth()];
}
