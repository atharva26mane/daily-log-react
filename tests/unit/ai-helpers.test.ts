// Logic parts of tests/ai-ui-tests.js (suggested chips, greeting, auto water, action card text) and own
// tests for memory, plans, reminders, to-dos made by the AI, AI context, the AI client and copy text.
import { describe, expect, it } from 'vitest';
import type { AllData, Settings } from '../../src/lib/storage/types';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';
import { AiClient, aiFriendly, AI_PAUSE_MS, type AiServerResult } from '../../src/lib/ai/client';
import { aiCtx, propLabel } from '../../src/lib/ai/context';
import { memAdd, memCountText, memCtx, openLabel } from '../../src/lib/ai/memory';
import {
  autoWaterOn,
  autoWaterText,
  chips,
  hello,
  meal,
  propListHint,
  propStateLabel,
  propTextParts,
  shouldAutoWater,
  statusLine,
  t12,
} from '../../src/lib/ai/page';
import { niceDate, planAdd, planClean, planCtx, propLabelPlan } from '../../src/lib/ai/plans';
import { addProposal } from '../../src/lib/ai/proposals';
import { remAdd, remSkip, remSuggest, remSuggestMessage } from '../../src/lib/ai/reminders';
import { aiSuggest, type SuggestCtx } from '../../src/lib/ai/suggest';
import { todoAdd, todoSummary } from '../../src/lib/ai/todoAdd';
import { DEFAULT_UI, type ChatMsg, type Proposal } from '../../src/lib/ai/types';

const NOW = new Date(2026, 2, 10, 10, 0); // Tue
const K = getTodayKey(NOW);
const env = { now: NOW, rand: () => 0.123456 };
const P = (o: Partial<Proposal>): Proposal => ({
  cat: 'food',
  text: 'x',
  time: '',
  day: 'today',
  status: 'pending',
  ...o,
});

describe('suggested chips (aiSuggest)', () => {
  const ctx = (o: Partial<SuggestCtx> = {}): SuggestCtx => ({
    now: NOW,
    planMode: false,
    data: {},
    settings: {},
    dayKey: K,
    ...o,
  });
  it('empty chat: 1 to 3 chips, no duplicates', () => {
    const c = aiSuggest([], ctx());
    expect(c.length).toBeGreaterThanOrEqual(1);
    expect(c.length).toBeLessThanOrEqual(3);
    expect(new Set(c.map((x) => x.label)).size).toBe(c.length);
    expect(c.map((x) => x.label)).toEqual(['Log water 250', 'Add a reminder', 'How is my plan?']);
  });
  it('sip due: first chip is "Log 180 ml"', () => {
    const c = aiSuggest([], ctx({ wp2Plan: () => ({ next: { now: true, ml: 180 } }) }));
    expect(c[0]).toEqual({ label: 'Log 180 ml', text: 'water 180' });
    expect(c.length).toBe(3);
  });
  it('cards waiting: "Yes, add it" / "Yes, add all" / "Yes, apply" and "Skip"', () => {
    expect(aiSuggest([{ role: 'model', text: '', proposals: [P({})] }], ctx()).map((x) => x.label)).toEqual([
      'Yes, add it',
      'Skip',
    ]);
    expect(aiSuggest([{ role: 'model', text: '', proposals: [P({}), P({})] }], ctx()).map((x) => x.label)).toEqual([
      'Yes, add all',
      'Skip',
    ]);
    const a = aiSuggest([{ role: 'model', text: '', proposals: [P({ cat: 'action' })] }], ctx());
    expect(a).toEqual([
      { label: 'Yes, apply', text: 'yes' },
      { label: 'Skip', text: '', skip: true },
    ]);
  });
  it('time question: "Now (10:00 am)"; amount question: "250 ml" and "500 ml"', () => {
    expect(aiSuggest([{ role: 'model', local: true, text: 'What time should I use?' }], ctx())[0]).toEqual({
      label: 'Now (10:00 am)',
      text: '10:00 am',
    });
    const c = aiSuggest([{ role: 'model', local: true, text: 'How much water was it?' }], ctx());
    expect(c.slice(0, 2).map((x) => x.label)).toEqual(['250 ml', '500 ml']);
  });
  it('plan mode: three plan suggestions', () => {
    const c = aiSuggest([], ctx({ planMode: true }));
    expect(c.map((x) => x.label)).toEqual(['Gain 3 kg in 3 months', 'Sleep before 11 pm', 'Water goal for a month']);
  });
  it('water logged less than 2 hours ago: no water chip; at night: none', () => {
    const data: AllData = { [K]: [{ id: 'a', text: 'water 250ml', cat: 'water', time: '09:00', createdAt: 1 }] };
    expect(aiSuggest([], ctx({ data })).map((x) => x.label)).not.toContain('Log water 250');
    expect(aiSuggest([], ctx({ now: new Date(2026, 2, 10, 23, 0) })).map((x) => x.label)).not.toContain(
      'Log water 250',
    );
  });
  it('water plan on before 11 with no check-in: "Change wake time"', () => {
    const c = aiSuggest([], ctx({ wp2Plan: () => ({ next: null }) }));
    expect(c.map((x) => x.label)).toEqual(['Log water 250', 'Change wake time', 'Add a reminder']);
  });
});

describe('AI page text', () => {
  it('greeting with your name', () => {
    expect(hello(new Date(2026, 2, 10, 9), 'Badshah', false)).toEqual({
      h: 'Good morning, Badshah',
      p: 'What happened today?',
    });
    expect(hello(new Date(2026, 2, 10, 13), '', false).h).toBe('Good afternoon');
    expect(hello(new Date(2026, 2, 10, 20), ' ', true)).toEqual({
      h: 'Good evening',
      p: 'Tell me a big goal, and I will plan the steps.',
    });
    expect(hello(new Date(2026, 2, 10, 2), 'A', false).h).toBe('Still up, A');
  });
  it('meal name, 12-hour time and food chips', () => {
    expect(meal('08:00', NOW)).toBe('Breakfast');
    expect(meal('13:00', NOW)).toBe('Lunch');
    expect(meal('17:30', NOW)).toBe('Snack');
    expect(meal('20:00', NOW)).toBe('Dinner');
    expect(meal('', NOW)).toBe('Breakfast'); // no time: the hour now (10)
    expect(t12('13:05')).toBe('1:05 pm');
    expect(t12('00:10')).toBe('12:10 am');
    expect(t12('x')).toBe('');
    expect(chips('idli, sambar and chutney with tea + coffee & cake, jam')).toEqual([
      'idli',
      'sambar',
      'chutney',
      'tea',
      'coffee',
      'cake',
    ]);
  });
  it('action card shows "old → new" and the state words', () => {
    expect(propTextParts({ cat: 'action', text: '2500 ml → 3000 ml' })).toEqual(['2500 ml', '3000 ml']);
    expect(propTextParts({ cat: 'food', text: 'a → b' })).toBeNull();
    expect(propStateLabel({ cat: 'action', status: 'added' })).toBe('✓ Done');
    expect(propStateLabel({ cat: 'food', status: 'added' })).toBe('✓ Added');
    expect(propStateLabel({ cat: 'food', status: 'refused' })).toBe('Not done');
    expect(propStateLabel({ cat: 'food', status: 'replaced' })).toBe('Replaced');
    expect(propListHint([P({})])).toBe('Tap a line to fix it before adding.');
    expect(propListHint([P({ cat: 'action' })])).toBe('Nothing changes until you tap Apply.');
    expect(statusLine(false, false, [{ role: 'model', text: '', proposals: [P({})] }])).toBe('Tap Apply or Skip');
    expect(statusLine(true, false, [])).toBe('Thinking...');
  });
  it('water saves by itself only for one water card for today', () => {
    const o = { autoOn: true, chatOpen: true, pastDay: false, busy: false };
    const m = (p: Partial<Proposal>[]): ChatMsg => ({ role: 'model', text: '', proposals: p.map(P) });
    expect(shouldAutoWater(m([{ cat: 'water', text: 'water 250ml' }]), o)).toBe(true);
    expect(shouldAutoWater(m([{ cat: 'water' }, { cat: 'water' }]), o)).toBe(false);
    expect(shouldAutoWater(m([{ cat: 'water', day: 'yesterday' }]), o)).toBe(false);
    expect(shouldAutoWater(m([{ cat: 'food' }]), o)).toBe(false);
    expect(shouldAutoWater(m([{ cat: 'water' }]), { ...o, autoOn: false })).toBe(false);
    expect(shouldAutoWater(m([{ cat: 'water' }]), { ...o, pastDay: true })).toBe(false);
    expect(autoWaterOn(undefined)).toBe(true);
    expect(autoWaterOn(false)).toBe(false);
    expect(autoWaterText({ text: 'water 1500ml' })).toBe('Saved 1,500 ml of water.');
  });
});

describe('memory', () => {
  it('keeps 4-80 letter facts, no duplicates, nothing sensitive, at most 20', () => {
    let s: Settings = {};
    const r = memAdd(s, [
      'I wake at 6',
      'i wake at 6',
      'abc',
      'I have diabetes',
      'my password is x',
      '  bottle   is 750 ml  ',
    ]);
    expect(r.added).toEqual(['I wake at 6', 'bottle is 750 ml']);
    s = r.settings;
    expect(memCtx(s)).toBe(
      'WHAT THE USER TOLD YOU BEFORE (use it, do not repeat it back): I wake at 6; bottle is 750 ml.',
    );
    for (let i = 0; i < 25; i++) s = memAdd(s, ['fact number ' + i]).settings;
    expect(s.aiNotes!.length).toBe(20);
    expect(s.aiNotes![19]).toBe('fact number 24');
    expect(memAdd(s, 'not a list').added).toEqual([]);
    expect(memCountText({})).toBe('Nothing yet');
    expect(memCountText({ aiNotes: ['a'] })).toBe('1 thing');
    expect(memCtx({})).toBe('');
  });
  it('Open buttons', () => {
    expect(openLabel('waterplan')).toBe('Open my water plan');
    expect(openLabel('nope')).toBe('');
    expect(openLabel('__proto__')).toBe('');
  });
});

describe('to-dos made by the AI', () => {
  it('adds with the right due date and keeps old ones', () => {
    const r = todoAdd({}, ' buy milk ', 'tomorrow', '9:00', '', env);
    expect(r.todo).toMatchObject({
      text: 'buy milk',
      when: 'tomorrow',
      due: shiftDateKey(K, 1),
      time: '09:00',
      done: false,
    });
    expect(r.settings.todos!.length).toBe(1);
    expect(todoAdd({}, '   ', 'today', '', '', env).todo).toBeNull();
  });
  it('a due date picks the when', () => {
    expect(todoAdd({}, 'a', 'today', '', shiftDateKey(K, 5), env).todo!.when).toBe('week');
    expect(todoAdd({}, 'a', 'today', '', shiftDateKey(K, 10), env).todo!.when).toBe('2weeks');
    expect(todoAdd({}, 'a', 'today', '', shiftDateKey(K, 30), env).todo!.when).toBe('month');
  });
  it('"every day" makes a daily to-do, once', () => {
    const r = todoAdd({}, 'walk every day', 'today', '', '', env);
    expect(r.settings.todoDaily!.map((d) => d.text)).toEqual(['walk']);
    expect(r.todo).toMatchObject({ text: 'walk', when: 'today', due: K, daily: r.settings.todoDaily![0].id });
    const again = todoAdd(r.settings, 'walk daily', 'today', '', '', env);
    expect(again.settings).toBe(r.settings);
    expect(again.todo!.id).toBe(r.todo!.id);
  });
  it('done to-dos older than 14 days are dropped when saving', () => {
    const old = {
      id: 'o',
      text: 'old',
      when: 'today',
      due: K,
      time: '',
      done: true,
      created: 1,
      doneAt: NOW.getTime() - 15 * 864e5,
    };
    expect(todoAdd({ todos: [old] }, 'new', 'today', '', '', env).settings.todos!.map((t) => t.text)).toEqual(['new']);
  });
  it('summary for the AI', () => {
    const s: Settings = {
      todos: [
        { id: '1', text: 'b', when: 'week', due: shiftDateKey(K, 3), time: '', done: false, created: 2 },
        { id: '2', text: 'a', when: 'today', due: shiftDateKey(K, -1), time: '09:00', done: false, created: 1 },
        { id: '3', text: 'c', when: 'today', due: K, time: '', done: true, created: 3 },
      ],
    };
    expect(todoSummary(s, NOW)).toBe('- [overdue] a at 09:00\n- [week] b');
    expect(todoSummary({}, NOW)).toBe('(none)');
  });
});

describe('reminders made by the AI', () => {
  const base: Settings = {
    reminders: { custom: [{ id: 'r1', label: 'Vitamin C', time: '08:30', days: [], on: true }] },
  };
  it('new daily reminder', () => {
    const r = remAdd({}, { text: 'Stretch', time: '18:00', repeat: 'weekdays' }, { ...env, alertsOn: true });
    expect(r.toast).toBe('Reminder added');
    expect(r.settings.reminders!.custom![0]).toMatchObject({
      label: 'Stretch',
      time: '18:00',
      days: [1, 2, 3, 4, 5],
      on: true,
      src: 'ai',
    });
    expect(r.settings.reminders!.water).toEqual({ on: true, mode: 'smart' });
    expect(remAdd({}, { text: 'X', time: '18:00', repeat: 'daily' }, { ...env, alertsOn: false }).toast).toBe(
      'Added. Turn on alerts in Settings > Reminders to get notified',
    );
  });
  it('changes one with the same name (OLD-BUG: names match when one contains the other)', () => {
    const r = remAdd(
      base,
      { text: 'Vitamin C', time: '09:00', repeat: 'daily', replaces: 'Vitamin' },
      { ...env, alertsOn: true },
    );
    expect(r.toast).toBe('Reminder updated');
    expect(r.settings.reminders!.custom).toEqual([{ id: 'r1', label: 'Vitamin C', time: '09:00', days: [], on: true }]);
  });
  it('removes one', () => {
    expect(remAdd(base, { text: 'vitamin', time: '', remove: true }, { ...env, alertsOn: true })).toMatchObject({
      toast: 'Reminder removed',
    });
    expect(remAdd(base, { text: 'yoga', time: '', remove: true }, { ...env, alertsOn: true }).toast).toBe(
      'No reminder with that name',
    );
  });
  it('one-time reminders become a to-do with a time', () => {
    const r = remAdd({}, { text: 'Call mom', time: '18:00', repeat: 'tomorrow' }, { ...env, alertsOn: true });
    expect(r.toast).toBe('Reminder set for 18:00');
    expect(r.settings.todos![0]).toMatchObject({
      text: 'Call mom',
      time: '18:00',
      due: shiftDateKey(K, 1),
      when: 'tomorrow',
    });
    expect(remAdd({}, { text: 'Call mom', time: '18:00', repeat: 'today' }, { ...env, alertsOn: false }).toast).toBe(
      'Saved. Turn on alerts in Settings > Reminders to get notified',
    );
  });
  it('habit spotting: a medicine on 3 of the last 7 days', () => {
    const data: AllData = {};
    [0, 1, 2].forEach((i) => {
      data[shiftDateKey(K, -i)] = [
        {
          id: 'm' + i,
          text: 'took vitamin d3 1000 iu',
          cat: 'medicines',
          time: ['08:58', '09:02', '09:10'][i],
          createdAt: i,
        },
      ];
    });
    const sg = remSuggest(data, {}, null, NOW)!;
    expect(sg).toEqual({ key: 'vitamin d', label: 'Vitamin D', time: '09:00' });
    expect(remSuggestMessage(sg).text).toBe(
      'I noticed you take Vitamin D around 09:00 on most days. Want a daily reminder for it?',
    );
    const skip = remSkip(null, remSuggestMessage(sg).proposals![0], NOW.getTime());
    expect(remSuggest(data, {}, skip, NOW)).toBeNull();
    expect(remSuggest(data, {}, skip, new Date(NOW.getTime() + 15 * 864e5))).toBeNull(); // the entries are now too old
    expect(
      remSuggest(
        data,
        { reminders: { custom: [{ id: 'x', label: 'Vitamin D', time: '09:00', days: [], on: true }] } },
        null,
        NOW,
      ),
    ).toBeNull();
    expect(remSkip(null, { suggest: undefined }, 1)).toBeNull();
  });
});

describe('plans made by the AI', () => {
  const raw = {
    title: '  Gain 3 kg  ',
    why: 'feel stronger',
    how: 'eat more',
    due: '2026-06-10',
    steps: [
      { text: 'Add a banana shake', due: K },
      { text: 'Gym 3 times a week', due: shiftDateKey(K, 1) },
      { text: 'Weigh in', due: shiftDateKey(K, 7) },
      { text: '  ', due: K },
    ],
  };
  it('planClean needs a title and 2 steps', () => {
    const c = planClean(raw, env)!;
    expect(c.title).toBe('Gain 3 kg');
    expect(c.steps.length).toBe(3);
    expect(planClean({ title: 'x', steps: [{ text: 'one' }] }, env)).toBeNull();
    expect(planClean({ steps: [] }, env)).toBeNull();
  });
  it('planAdd adds the plan and puts today and tomorrow steps in the to-dos', () => {
    const r = planAdd({}, raw, env);
    expect(r.toast).toBe('Plan added and 2 steps in your to-dos');
    expect(r.settings.plans!.length).toBe(1);
    expect(r.settings.todos!.length).toBe(2);
    expect(r.plan!.steps.filter((s) => s.todoId).length).toBe(2);
    expect(planCtx(r.settings)).toBe(
      'PLANS:\n- "Gain 3 kg" 0/3 steps done, goal date 2026-06-10. Next: Add a banana shake',
    );
    expect(planCtx({})).toBe('PLANS: (none)');
  });
  it('replaces keeps done steps', () => {
    const first = planAdd({}, { ...raw, steps: raw.steps.map((s) => ({ ...s, due: '' })) }, env);
    const pl = first.settings.plans![0];
    pl.steps[0].done = true;
    const r = planAdd(
      first.settings,
      { title: 'Gain 4 kg', replaces: 'gain 3 KG', steps: [{ text: 'add a banana shake' }, { text: 'Sleep 8 h' }] },
      env,
    );
    expect(r.settings.plans!.length).toBe(1);
    expect(r.settings.plans![0].title).toBe('Gain 4 kg');
    expect(r.settings.plans![0].steps[0]).toMatchObject({ id: pl.steps[0].id, done: true });
    expect(r.toast).toBe('Plan added');
  });
  it('card label and nice dates', () => {
    const c = planClean(raw, env)!;
    expect(propLabelPlan({ plan: c }, NOW)).toBe('Plan · 3 steps · by 10 Jun');
    expect(propLabelPlan({ plan: { ...c, replaces: 'Old' } }, NOW)).toBe('Plan · 3 steps · by 10 Jun · changes "Old"');
    expect(niceDate(shiftDateKey(K, 3), NOW)).toBe('Friday');
    expect(niceDate(shiftDateKey(K, -1), NOW)).toBe('yesterday');
    expect(niceDate('bad', NOW)).toBe('');
  });
});

describe('card labels and AI context', () => {
  it('propLabel', () => {
    expect(propLabel(P({ cat: 'todo', text: 'walk', when: 'tomorrow', time: '07:00' }), NOW)).toBe(
      'To-do · Tomorrow · 7:00 am',
    );
    expect(propLabel(P({ cat: 'todo', text: 'walk every day', when: 'today' }), NOW)).toBe('To-do · Every day');
    expect(propLabel(P({ cat: 'todo', text: 'x', when: 'today', due: shiftDateKey(K, 1) }), NOW)).toBe(
      'To-do · tomorrow',
    );
    expect(propLabel(P({ cat: 'reminder', text: 'Vit', time: '08:30', repeat: 'weekdays' }), NOW)).toBe(
      'Reminder · 8:30 am · weekdays',
    );
    expect(propLabel(P({ cat: 'reminder', text: 'Vit', time: '08:30', repeat: 'today', replaces: 'Old' }), NOW)).toBe(
      'Reminder · 8:30 am · today only · changes "Old"',
    );
    expect(propLabel(P({ cat: 'reminder', text: 'Vit', remove: true }), NOW)).toBe('Remove reminder · "Vit"');
  });
  it('aiCtx: usual items (2+ times), reminders, plans, memory', () => {
    const data: AllData = {
      [K]: [{ id: '1', text: 'Poha', cat: 'food', time: '08:00', createdAt: 1 }],
      [shiftDateKey(K, -1)]: [{ id: '2', text: 'poha ', cat: 'food', time: '08:00', createdAt: 2 }],
    };
    const s: Settings = {
      reminders: { custom: [{ id: 'r', label: 'Vit', time: '08:30', days: [1, 3], on: false }] },
      aiNotes: ['I wake at 6'],
    };
    expect(aiCtx(data, s, NOW, { bottleCtx: () => 'BOTTLE: none' })).toBe(
      "USUAL ITEMS (the user's own words, reuse these names): food: poha\nREMINDERS SET:\n- Vit at 08:30 Mon,Wed (off)\nBOTTLE: none\nPLANS: (none)\nWHAT THE USER TOLD YOU BEFORE (use it, do not repeat it back): I wake at 6.",
    );
  });
});

describe('addProposal for entries', () => {
  it('saves to the open day (or the day before), unknown category -> notes, no time -> now', () => {
    const w = { data: {}, settings: {}, ui: { ...DEFAULT_UI } };
    const p = P({ cat: 'zzz', text: 'hello', time: '' });
    const r = addProposal(p, w, { now: NOW, dayKey: K, alertsOn: true, rand: () => 0.5 });
    expect(p.status).toBe('added');
    expect(r.world.data[K][0]).toMatchObject({ text: 'hello', cat: 'notes', time: '10:00', createdAt: NOW.getTime() });
    const p2 = P({ cat: 'food', text: 'dal', time: '8:05', day: 'yesterday' });
    const r2 = addProposal(p2, r.world, { now: NOW, dayKey: K, alertsOn: true });
    expect(r2.world.data[shiftDateKey(K, -1)][0]).toMatchObject({ text: 'dal', cat: 'food', time: '08:05' });
    expect(w.data).toEqual({});
  });
});

describe('AI client', () => {
  it('friendly error texts', () => {
    expect(aiFriendly('busy')).toBe('AI is busy, try again in a minute.');
    expect(aiFriendly('offline', false)).toBe('No internet.');
    expect(aiFriendly('offline')).toBe('No internet, or AI cannot be reached. Try again.');
    expect(aiFriendly('whatever')).toBe('AI could not answer. Try again.');
    expect(aiFriendly('__proto__')).toBe('AI could not answer. Try again.');
  });
  it('pauses for 2 minutes after 3 failures; retries once when offline', async () => {
    let t = 0;
    let calls = 0;
    let why = 'busy';
    const c = new AiClient({
      isOn: () => true,
      server: async () => {
        calls++;
        return { why, detail: 'd', status: 503 } as AiServerResult;
      },
      nowMs: () => t,
      sleep: async () => {},
    });
    for (let i = 0; i < 3; i++) expect(await c.generate({}, 1000)).toBeNull();
    expect(calls).toBe(3);
    expect(c.lastError).toBe('server: d (HTTP 503)');
    expect(await c.generate({}, 1000)).toBeNull();
    expect(calls).toBe(3);
    expect(c.lastRoute).toBe('server paused');
    expect(c.lastWhy).toBe('busy');
    t = AI_PAUSE_MS + 1;
    why = 'offline';
    await c.generate({}, 1000);
    expect(calls).toBe(5);
  });
  it('AI off: no call, reason nokey', async () => {
    const c = new AiClient({ isOn: () => false, server: async () => ({ text: 'x' }) as AiServerResult });
    expect(await c.generate({}, 1)).toBeNull();
    expect(c.lastWhy).toBe('nokey');
  });
});
