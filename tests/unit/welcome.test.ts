// Ports the old repo's tests/welcome-tests.js (PR #11, morning welcome logic) case by case, in the same order:
// hours across midnight, pre-fill, no-repeat lines, the AI line check, show-once / save / skip, the water plan
// shift, skip and the next day, reading back from storage, the AI message, the noon rule, and the morning check-in.
// Plus: the badge-toast gate (new in this port; the screen uses it) and a few edge cases.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cards, finishCheckin } from '../../src/lib/checkins';
import { store } from '../../src/lib/storage/store';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { input, planToday } from '../../src/lib/waterPlan/v2/ui';
import { plan as enginePlan } from '../../src/lib/waterPlan/v2/engine';
import {
  LINES,
  afterWelcome,
  cleanAiLine,
  fmtHours,
  hoursBetween,
  isWelcomeOpen,
  pickDefaults,
  pickLine,
  resetWelcomeGate,
  setWelcomeOpen,
  subscribeWelcomeOpen,
  welcome,
  welcomeCardShouldShow,
  welcomeSave,
  welcomeShouldShow,
  welcomeSkip,
  type WelcomeAi,
} from '../../src/lib/welcome';

const ent = (id: string, cat: string, text: string, time: string, extra?: Record<string, unknown>): Entry =>
  Object.assign({ id, text, cat, time, createdAt: 1765400000000 }, extra || {});
const SET = (o?: Partial<Settings>): Settings =>
  Object.assign(
    {
      onboarded: 'done',
      waterTarget: 2500,
      profile: { wake: '06:30', bed: '22:30', goals: [] },
      mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
      wp2: { on: true },
      todos: [],
      checkinCards: false,
    },
    o || {},
  ) as Settings;
const at = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo, d, h, mi);
const DEC12 = at(2026, 11, 12, 7, 10);

/** Old `open()`: seed localStorage the way the old test did, then start the store as the app does. */
function seed(data: AllData = {}, set: Settings = SET()): void {
  localStorage.clear();
  localStorage.setItem('daily_log_data_v1', JSON.stringify(data));
  localStorage.setItem('daily_log_settings_v1', JSON.stringify(set));
  localStorage.setItem('daily_log_theme_v1', 'forest');
  store.init();
}
const entriesOf = (key: string): Entry[] => (Array.isArray(store.data[key]) ? store.data[key] : []);
const dm = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  const x = h * 60 + m;
  return x < 240 ? x + 1440 : x;
};

beforeEach(() => resetWelcomeGate());
afterEach(() => localStorage.clear());

describe('hours across midnight', () => {
  it('22:30 to 06:30 is 8 h (across midnight)', () => expect(hoursBetween('22:30', '06:30')).toBe(8));
  it('23:45 to 07:15 is 7.5 h', () => expect(hoursBetween('23:45', '07:15')).toBe(7.5));
  it('01:00 to 08:00 (after midnight) is 7 h', () => expect(hoursBetween('01:00', '08:00')).toBe(7));
  it('the same time is not a night (null)', () => expect(hoursBetween('07:00', '07:00')).toBeNull());
  it('a nap 13:00 to 15:30 is 2.5 h', () => expect(hoursBetween('13:00', '15:30')).toBe(2.5));
  it('a bad time gives null', () => expect(hoursBetween('bad', '07:00')).toBeNull());
  it('hours text: 7h 30m, 8h, 6h 55m', () => {
    expect([fmtHours(7.5), fmtHours(8), fmtHours(6.92)]).toEqual(['7h 30m', '8h', '6h 55m']);
  });
});

describe('pre-fill choice', () => {
  const U = { wake: '06:30', bed: '22:30' };
  it('nothing logged yesterday -> usual times', () => {
    const d = pickDefaults({ usual: U, yesterday: null, now: dm('07:10') });
    expect([d.wake, d.bed, d.src.wake, d.src.bed, d.hours]).toEqual(['06:30', '22:30', 'usual', 'usual', 8]);
  });
  it('yesterday 07:00, opened 07:10 -> yesterday is the closer guess; its bedtime 23:00 (30 min off) is used', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '07:00', bed: '23:00' }, now: dm('07:10') });
    expect([d.wake, d.src.wake]).toEqual(['07:00', 'yesterday']);
    expect([d.bed, d.src.bed, d.hours]).toEqual(['23:00', 'yesterday', 8]);
  });
  it('opened 06:40, 07:00 has not happened yet -> usual 06:30', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '07:00', bed: '23:00' }, now: dm('06:40') });
    expect([d.wake, d.src.wake]).toEqual(['06:30', 'usual']);
  });
  it('both passed -> the one closest to now (usual 06:30 over yesterday 05:50)', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '05:50', bed: '22:00' }, now: dm('09:00') });
    expect([d.wake, d.src.wake]).toEqual(['06:30', 'usual']);
  });
  it('opened before any guess -> now, rounded down to 5 min', () => {
    const d = pickDefaults({ usual: U, yesterday: null, now: dm('05:12') });
    expect([d.wake, d.src.wake]).toEqual(['05:10', 'now']);
  });
  it('yesterday bedtime 02:00 is a one-off (3.5 h off) -> usual 22:30', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '09:30', bed: '02:00' }, now: dm('10:00') });
    expect([d.bed, d.src.bed, d.wake]).toEqual(['22:30', 'usual', '09:30']);
  });
  it('yesterday bedtime 00:15 is 1 h 45 m off, across midnight -> used', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '07:00', bed: '00:15' }, now: dm('07:30') });
    expect([d.bed, d.hours]).toEqual(['00:15', 6.75]);
  });
  it('no clock hint: yesterday wake is used when there is one', () => {
    const d = pickDefaults({ usual: U, yesterday: { wake: '07:20', bed: '23:00' } });
    expect([d.wake, d.src.wake]).toEqual(['07:20', 'yesterday']);
  });
});

describe('no-repeat lines', () => {
  const key = (i: number) => {
    const d = new Date(2026, 0, 1 + i);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  };
  const hist: { k: string; i: number }[] = [];
  const out: number[] = [];
  for (let i = 0; i < 400; i++) {
    const k = key(i);
    const p = pickLine(k, hist);
    hist.push({ k, i: p });
    out.push(p);
  }
  it('64 fixed morning lines (at least 60), all different', () => {
    expect(LINES.length).toBe(64);
    expect(new Set(LINES).size).toBe(LINES.length);
  });
  it('no emojis, sentence capitals', () => {
    expect(LINES.filter((l) => /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(l)).length).toBe(0);
    expect(LINES.filter((l) => !/^[A-Z]/.test(l)).length).toBe(0);
  });
  it('400 days in a row: no line repeats within 30 days', () => {
    let rep = 0;
    for (let i = 0; i < out.length; i++) for (let j = Math.max(0, i - 29); j < i; j++) if (out[i] === out[j]) rep++;
    expect(rep).toBe(0);
  });
  it('the same day always gets the same line', () => expect(pickLine(key(10), hist)).toBe(out[10]));
  it('the lines are spread over the whole list', () => expect(new Set(out).size).toBe(LINES.length));
  it('the first and last lines are the old ones, word for word', () => {
    expect(LINES[0]).toBe('Good morning. A new day, one small step at a time.');
    expect(LINES[63]).toBe('Good morning. Here is to good food, water and rest today.');
  });
});

describe('AI line check', () => {
  it('a plain line passes, quotes are removed', () => {
    expect(cleanAiLine('Good morning. Yesterday you hit your water goal, nice.')).toBe(
      'Good morning. Yesterday you hit your water goal, nice.',
    );
    expect(cleanAiLine('"Morning, keep going."')).toBe('Morning, keep going.');
  });
  it('emoji, medical advice, too long, empty and two lines are refused', () => {
    const bad = [
      cleanAiLine('Good morning \u{1F600}'),
      cleanAiLine('See a doctor if you feel tired.'),
      cleanAiLine('x'.repeat(200)),
      cleanAiLine(null),
      cleanAiLine('Line one\nline two'),
    ];
    expect(bad.every((x) => x === null)).toBe(true);
  });
});

describe('show-once, save, skip in the app (12 Dec 2026, 07:10)', () => {
  beforeEach(() => seed());
  it('runs the old sequence', async () => {
    expect(welcome.shouldShow(DEC12)).toBe(true); // first open after 4 AM: the welcome should show
    const msg1 = welcome.message(DEC12);
    const msg2 = welcome.message(DEC12);
    // the daily message is one of the fixed lines and stays the same
    expect(msg1).toBe(msg2);
    expect(LINES).toContain(msg1);
    // AI off: the async message is the fixed line
    expect(await welcome.messageAsync({ hasAi: () => false, generate: async () => 'never' }, DEC12)).toBe(msg1);
    // defaults with nothing logged: usual 22:30 and 06:30
    const d0 = welcome.defaults(DEC12);
    expect([d0.bed, d0.wake, d0.hours]).toEqual(['22:30', '06:30', 8]);
    expect(welcome.save({ bed: '25:00', wake: '07:00' }, DEC12).ok).toBe(false); // refuses a bad time
    expect(welcome.save({ bed: '07:00', wake: '07:00', quality: 3 }, DEC12).ok).toBe(false); // same bed and wake
    expect(welcome.save({ bed: '23:00', wake: '07:00', quality: 6 }, DEC12).ok).toBe(false); // quality 6
    // nothing was stored by the refused saves
    expect(welcome.shouldShow(DEC12) && entriesOf('2026-12-12').length === 0).toBe(true);
    const r = welcome.save({ bed: '23:00', wake: '07:00', quality: 4 }, DEC12);
    expect(r.ok).toBe(true); // save works and returns the record
    if (!r.ok) return;
    expect([r.record.hours, r.record.quality, r.record.skipped]).toEqual([8, 4, false]);
    let es = entriesOf('2026-12-12');
    // the record is a Sleep entry in today's diary with the new fields
    expect(es.length).toBe(1);
    expect([es[0].cat, es[0].time]).toEqual(['sleep', '07:00']);
    expect(es[0].sleep).toEqual({ bed: '23:00', wake: '07:00', hours: 8, quality: 4, skipped: false, src: 'welcome' });
    // the entry text reads like a sleep log
    expect(es[0].text).toBe('slept 23:00, woke 07:00 (8h, quality 4/5)');
    // the same keys, in the same order, as the old entry
    expect(Object.keys(es[0])).toEqual(['id', 'text', 'cat', 'time', 'createdAt', 'sleep']);
    expect(es[0].id).toMatch(new RegExp('^' + DEC12.getTime() + '-slp[0-9a-z]{0,4}$'));
    expect(es[0].createdAt).toBe(DEC12.getTime());
    // it is in the saved data (so in sync and backups)
    const saved = JSON.parse(localStorage.getItem('daily_log_data_v1') as string) as AllData;
    expect(saved['2026-12-12'].some((e) => (e.sleep as { wake: string }).wake === '07:00')).toBe(true);
    // and the show-once mark is in the saved settings
    const ss = JSON.parse(localStorage.getItem('daily_log_settings_v1') as string);
    expect(ss.welcome.days['2026-12-12']).toEqual({ s: 'done', at: DEC12.getTime() });
    expect(welcome.summaryLine('2026-12-12')).toBe('Slept well · 8h · up at 7:00');
    expect(welcome.shouldShow(DEC12)).toBe(false); // answered: it does not show again today
    const r2 = welcome.save({ bed: '23:30', wake: '07:00', quality: 5 }, at(2026, 11, 12, 7, 20));
    es = entriesOf('2026-12-12');
    // saving again changes the same entry, no second entry
    expect(r2.ok && es.length === 1).toBe(true);
    expect([(es[0].sleep as { hours: number }).hours, (es[0].sleep as { quality: number }).quality]).toEqual([7.5, 5]);
    expect(es[0].editedAt).toBe(at(2026, 11, 12, 7, 20).getTime());
    expect(es[0].createdAt).toBe(DEC12.getTime());
    expect(welcome.summaryLine('2026-12-12')).toBe('Slept great · 7h 30m · up at 7:00');
    // defaults show today's answer when opened again
    const d1 = welcome.defaults(DEC12);
    expect([d1.bed, d1.wake, d1.quality]).toEqual(['23:30', '07:00', 5]);
  });

  it('quality is optional (no "quality" in the text, null in the record)', () => {
    const r = welcome.save({ bed: '23:00', wake: '07:00' }, DEC12);
    expect(r.ok && r.record.quality).toBe(null);
    expect(entriesOf('2026-12-12')[0].text).toBe('slept 23:00, woke 07:00 (8h)');
    expect(welcome.summaryLine('2026-12-12')).toBe('Slept · 8h · up at 7:00');
  });
  it('error texts are the old ones', () => {
    expect(welcome.save({ bed: 'x', wake: '07:00' }, DEC12)).toEqual({ ok: false, err: 'Bedtime is not a time' });
    expect(welcome.save({ bed: '23:00', wake: '' }, DEC12)).toEqual({ ok: false, err: 'Wake time is not a time' });
    expect(welcome.save({ bed: '23:00', wake: '07:00', quality: 2.5 }, DEC12)).toEqual({
      ok: false,
      err: 'Sleep quality is 1 to 5',
    });
    expect(welcome.save({ bed: '07:00', wake: '07:00' }, DEC12)).toEqual({
      ok: false,
      err: 'Bedtime and wake time cannot be the same',
    });
    expect(welcome.save({ bed: '07:30', wake: '07:00' }, DEC12)).toEqual({
      ok: false,
      err: 'That is more than 20 hours',
    });
  });
  it('other entries of the day stay; the pure save does not change its inputs', () => {
    const data: AllData = { '2026-12-12': [ent('w', 'water', 'water 250ml', '06:50')] };
    const s = SET();
    const before = JSON.stringify([data, s]);
    const r = welcomeSave(data, s, { bed: '23:00', wake: '07:00', quality: 3 }, DEC12, () => 'abcd');
    expect(JSON.stringify([data, s])).toBe(before);
    expect(r.ok && r.data['2026-12-12'].map((e) => e.id)).toEqual(['w', DEC12.getTime() + '-slpabcd']);
  });
});

describe('water plan shift', () => {
  beforeEach(() => seed());
  const plan = (now = DEC12) => {
    const P = planToday({ data: store.data, settings: store.settings, now });
    return P && { wake: P.wake, first: P.slots[0].start };
  };
  it('logged wake 07:00 moves the whole plan (first slot 07:00); tomorrow still starts at the usual wake', () => {
    expect(plan()).toEqual({ wake: 390, first: 390 }); // before the welcome: usual 06:30
    welcome.save({ bed: '23:00', wake: '07:00', quality: 4 }, DEC12);
    expect(plan()).toEqual({ wake: 420, first: 420 });
    const T2 = enginePlan(input(store.data, store.settings, '2026-12-13', 300, true));
    expect(T2.on && T2.wake).toBe(390);
  });
  it('a wake time that leaves no room before bed falls back to the usual time', () => {
    expect(welcome.save({ bed: '04:30', wake: '20:30', quality: 2 }, DEC12).ok).toBe(true);
    expect(plan()?.wake).toBe(390);
  });
  it('planWake: no bedtime given -> the logged wake time', () => {
    welcome.save({ bed: '23:00', wake: '07:00', quality: 4 }, DEC12);
    expect(welcome.planWake('2026-12-12')).toBe(420);
    expect(welcome.planWake('2026-12-11')).toBeNull();
  });
});

describe('skip, and the next day', () => {
  const yesterday: AllData = {
    '2026-12-12': [
      ent('s', 'sleep', 'slept 23:00, woke 07:00 (8h, quality 4/5)', '07:00', {
        sleep: { bed: '23:00', wake: '07:00', hours: 8, quality: 4, skipped: false, src: 'welcome' },
      }),
    ],
  };
  beforeEach(() => seed(yesterday));
  it('runs the old sequence', () => {
    const t = at(2026, 11, 13, 6, 50);
    expect(welcome.shouldShow(t)).toBe(true); // next day: shows again
    // opened 06:50, yesterday 07:00 not passed -> usual wake 06:30; yesterday bed 23:00 used
    const dd = welcome.defaults(t);
    expect([dd.wake, dd.bed, dd.src.bed]).toEqual(['06:30', '23:00', 'yesterday']);
    expect(welcome.skip(t).ok).toBe(true);
    expect(welcome.shouldShow(t)).toBe(false); // skipped: it does not show again today
    // skipped: the day record says skipped, no diary entry, no summary
    expect(welcome.record('2026-12-13')).toEqual({ bed: null, wake: null, hours: null, quality: null, skipped: true });
    expect(entriesOf('2026-12-13').length).toBe(0);
    expect(welcome.summaryLine('2026-12-13')).toBe('');
    // skipped: the water plan uses the usual wake time (06:30)
    expect(planToday({ data: store.data, settings: store.settings, now: t })?.wake).toBe(390);
    // the same app open across the night: 03:30 is still the 13th, 04:05 is the 14th
    expect(welcome.shouldShow(at(2026, 11, 14, 3, 30))).toBe(false);
    expect(welcome.shouldShow(at(2026, 11, 14, 4, 5))).toBe(true);
    welcome.message(at(2026, 11, 14, 4, 5));
    const h = (store.settings.welcome as { hist: { k: string; i: number }[] }).hist;
    // each day keeps its line in the history (for no-repeat)
    expect(h.length).toBeGreaterThanOrEqual(1);
    expect(h.every((x) => typeof x.k === 'string' && x.i >= 0)).toBe(true);
    expect(h.some((x) => x.k === '2026-12-14')).toBe(true);
  });
  it('a skip after an answer keeps the answer', () => {
    const t = at(2026, 11, 13, 7, 0);
    welcome.save({ bed: '23:00', wake: '06:55', quality: 3 }, t);
    welcome.skip(t);
    expect(welcome.record('2026-12-13')?.skipped).toBe(false);
  });
  it('the marks keep the last 45 days and the history the last 35 days', () => {
    const days: Record<string, { s: string; at: number }> = {};
    const hist: { k: string; i: number }[] = [];
    for (let i = 0; i < 60; i++) {
      const d = new Date(2026, 9, 1 + i);
      const k =
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      days[k] = { s: 'skip', at: 1 };
      hist.push({ k, i: i % 64 });
    }
    const s = welcomeSkip(SET({ welcome: { days, hist } }), at(2026, 11, 13, 7, 0));
    const w = s.welcome as { days: Record<string, unknown>; hist: { k: string }[] };
    expect(Object.keys(w.days).length).toBe(45);
    expect(w.days['2026-12-13']).toBeTruthy();
    expect(w.hist.every((h) => h.k > '2026-11-08')).toBe(true);
  });
});

describe('the same day again after answering (data read back from storage)', () => {
  it('does not show, the answer is kept', () => {
    seed();
    welcome.save({ bed: '22:45', wake: '06:40', quality: 3 }, DEC12);
    store.init(); // the app starting again reads the saved data and settings
    expect(welcome.shouldShow(DEC12)).toBe(false);
    expect(welcome.summaryLine('2026-12-12')).toBe('Slept okay · 7h 55m · up at 6:40');
    expect(entriesOf('2026-12-12').length).toBe(1);
  });
  it('answered on another phone (synced entry, no mark here): does not show', () => {
    seed({
      '2026-12-12': [
        ent('s', 'sleep', 'slept 23:00, woke 07:00 (8h)', '07:00', {
          sleep: { bed: '23:00', wake: '07:00', hours: 8, quality: null, skipped: false, src: 'welcome' },
        }),
      ],
    });
    expect(welcome.shouldShow(DEC12)).toBe(false);
    expect(welcome.cardShouldShow(at(2026, 11, 12, 15, 0))).toBe(false);
  });
  it('a hand-typed Sleep entry (no welcome field) does not count as answered', () => {
    seed({ '2026-12-12': [ent('s', 'sleep', 'slept 23:00 woke 7', '07:00')] });
    expect(welcome.shouldShow(DEC12)).toBe(true);
  });
});

describe('AI message', () => {
  const fake = (answer: () => Promise<string | null>) => {
    const asked: string[] = [];
    const ai: WelcomeAi = {
      hasAi: () => true,
      generate: async (body: unknown, ms: number) => {
        asked.push((body as { contents: { parts: { text: string }[] }[] }).contents[0].parts[0].text + '|' + ms);
        return answer();
      },
    };
    return { ai, asked };
  };
  it("AI on: the AI writes the line, given yesterday's water and to-dos, and it is kept for the day", async () => {
    seed(
      { '2026-12-11': [ent('w', 'water', 'water 2000ml', '10:00')] },
      SET({
        todos: [
          {
            id: 't',
            text: 'buy milk',
            done: true,
            doneAt: new Date(2026, 11, 11, 18, 0).getTime(),
            due: '2026-12-11',
            when: 'today',
            time: '',
            created: 1,
          },
        ],
      }),
    );
    const f = fake(async () => '"Good morning. Two litres yesterday and your list done, nice."');
    const m = await welcome.messageAsync(f.ai, DEC12);
    expect(m).toBe('Good morning. Two litres yesterday and your list done, nice.');
    expect(f.asked[0]).toMatch(/Water: 2000 of 2500 ml/);
    expect(f.asked[0]).toMatch(/1 done yesterday/);
    expect(f.asked[0]).toMatch(/\|8000$/); // the old 8 s AI timeout
    expect(welcome.message(DEC12)).toBe(m);
    expect(await welcome.messageAsync(f.ai, DEC12)).toBe(m);
    expect(f.asked.length).toBe(1); // asked once per day
    expect((store.settings.welcome as { msg: unknown }).msg).toEqual({ k: '2026-12-12', text: m, ai: true });
  });
  it('the AI is told the request in the old words', async () => {
    seed();
    const f = fake(async () => null);
    await welcome.messageAsync(f.ai, DEC12);
    expect(f.asked[0]).toBe(
      'Write ONE warm, short good-morning line (at most 20 words) for the person who keeps this diary. ' +
        'You may gently mention one thing from yesterday. Plain words, sentence case, no emojis, no hashtags, no quotes, ' +
        'no health or medical advice, no numbers of calories. Yesterday: Water: 0 of 2500 ml. To-dos: 0 done yesterday, 0 open today.' +
        ' Reply with the line only.|8000',
    );
  });
  it('AI gives a bad line: the fixed list is used (and kept with its index)', async () => {
    seed();
    const f = fake(async () => 'Take a medicine dose before breakfast \u{1F600}');
    const m = await welcome.messageAsync(f.ai, DEC12);
    expect(LINES).toContain(m);
    const w = store.settings.welcome as {
      msg: { i: number; ai: boolean; text: string };
      hist: { k: string; i: number }[];
    };
    expect(w.msg.ai).toBe(false);
    expect(LINES[w.msg.i]).toBe(m);
    expect(w.hist).toEqual([{ k: '2026-12-12', i: w.msg.i }]);
  });
  it('AI fails: the fixed list is used', async () => {
    seed();
    const f = fake(async () => {
      throw new Error('down');
    });
    expect(LINES).toContain(await welcome.messageAsync(f.ai, DEC12));
  });
  it('no AI client: the fixed line', async () => {
    seed();
    expect(LINES).toContain(await welcome.messageAsync(null, DEC12));
  });
});

describe('noon rule: full screen until 12:00, then the small Home card', () => {
  beforeEach(() => seed());
  it('runs the old sequence', () => {
    const show = (t: Date) => [welcome.shouldShow(t), welcome.cardShouldShow(t)];
    expect(show(at(2026, 11, 12, 11, 59))).toEqual([true, false]); // 11:59 not answered
    expect(show(at(2026, 11, 12, 12, 0))).toEqual([false, true]); // 12:00 not answered
    expect(show(at(2026, 11, 13, 2, 30))).toEqual([false, true]); // 02:30, still the same day
    welcome.save({ bed: '23:00', wake: '07:00', quality: 3 }, at(2026, 11, 13, 2, 30));
    expect(show(at(2026, 11, 13, 2, 30))).toEqual([false, false]); // answered from the card
    expect(entriesOf('2026-12-12').length).toBe(1); // stored on the 12th (the 4 AM day)
    expect(show(at(2026, 11, 13, 4, 5))).toEqual([true, false]); // 04:05 the next day
    welcome.skip(at(2026, 11, 13, 4, 5));
    expect(show(at(2026, 11, 13, 15, 0))).toEqual([false, false]); // skipped in the morning: no Home card
  });
  it('pure versions agree', () => {
    expect(welcomeShouldShow({}, SET(), at(2026, 11, 12, 11, 59))).toBe(true);
    expect(welcomeCardShouldShow({}, SET(), at(2026, 11, 12, 12, 0))).toBe(true);
  });
});

describe('morning check-in: no second sleep question when the welcome was answered', () => {
  beforeEach(() => seed());
  const ids = () => cards('wake', store.settings, store.data, DEC12).map((c) => c.id);
  it('runs the old sequence', () => {
    expect(ids()).toContain('sleep'); // not answered: the check-in still asks about sleep
    welcome.skip(DEC12);
    expect(ids()).toContain('sleep'); // welcome skipped: still asks
    welcome.save({ bed: '23:00', wake: '07:00', quality: 2 }, DEC12);
    const after = ids();
    // welcome answered: no sleep card, the other morning cards stay
    expect(after).not.toContain('sleep');
    expect(after[0]).toBe('recovery');
    expect(after.length).toBe(7);
    // every card skipped: the welcome quality 2 reaches the water plan as poor sleep
    const r = finishCheckin({
      slot: 'wake',
      a: {},
      done: {},
      settings: store.settings,
      now: DEC12,
      wp2Available: true,
      data: store.data,
    });
    expect(r.wp2Ci).toEqual({ sleep: 2 });
    expect(r.out.sleep).toBeUndefined(); // the saved answers stay as given (old `out` was copied first)
  });
  it('quality 5 (great) -> face 0 -> plan sleep 0; 4 -> 0; 3 -> 1', () => {
    const plan = (q: number) => {
      seed();
      welcome.save({ bed: '23:00', wake: '07:00', quality: q }, DEC12);
      return finishCheckin({
        slot: 'wake',
        a: {},
        done: {},
        settings: store.settings,
        now: DEC12,
        wp2Available: true,
        data: store.data,
      }).wp2Ci;
    };
    expect([plan(5), plan(4), plan(3), plan(1)]).toEqual([{ sleep: 0 }, { sleep: 0 }, { sleep: 1 }, { sleep: 2 }]);
  });
  it('a sleep card answered in the deck wins over the welcome', () => {
    welcome.save({ bed: '23:00', wake: '07:00', quality: 2 }, DEC12);
    const r = finishCheckin({
      slot: 'wake',
      a: { sleep: 0 },
      done: {},
      settings: store.settings,
      now: DEC12,
      wp2Available: true,
      data: store.data,
    });
    expect(r.wp2Ci).toEqual({ sleep: 0 });
  });
  it('without data (old callers) nothing changes', () => {
    welcome.save({ bed: '23:00', wake: '07:00', quality: 2 }, DEC12);
    const r = finishCheckin({
      slot: 'wake',
      a: {},
      done: {},
      settings: store.settings,
      now: DEC12,
      wp2Available: true,
    });
    expect(r.wp2Ci).toBeNull();
  });
  it('a welcome with no quality: nothing is sent', () => {
    welcome.save({ bed: '23:00', wake: '07:00' }, DEC12);
    expect(ids()).not.toContain('sleep');
    const r = finishCheckin({
      slot: 'wake',
      a: {},
      done: {},
      settings: store.settings,
      now: DEC12,
      wp2Available: true,
      data: store.data,
    });
    expect(r.wp2Ci).toBeNull();
  });
});

describe('badge toasts wait until the welcome closes', () => {
  it('runs a job at once when closed, after closing when open, in order', () => {
    const got: string[] = [];
    afterWelcome(() => got.push('now'));
    expect(got).toEqual(['now']);
    setWelcomeOpen(true);
    expect(isWelcomeOpen()).toBe(true);
    afterWelcome(() => got.push('Badge earned: First log'));
    afterWelcome(() => got.push('second'));
    expect(got).toEqual(['now']);
    setWelcomeOpen(false);
    expect(got).toEqual(['now', 'Badge earned: First log', 'second']);
    afterWelcome(() => got.push('later'));
    expect(got.at(-1)).toBe('later');
  });
  it('tells listeners, and a failing job does not stop the others', () => {
    const seen: boolean[] = [];
    const off = subscribeWelcomeOpen((o: boolean) => seen.push(o));
    setWelcomeOpen(true);
    setWelcomeOpen(true); // no change, no call
    const got: number[] = [];
    afterWelcome(() => {
      throw new Error('x');
    });
    afterWelcome(() => got.push(1));
    setWelcomeOpen(false);
    off();
    setWelcomeOpen(true);
    expect(seen).toEqual([true, false]);
    expect(got).toEqual([1]);
  });
});
