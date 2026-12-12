// Ports tests/action-tests.js: every AI change card (good request -> one card; Apply changes the data;
// Undo restores it exactly; Skip changes nothing; bad values are refused with a plain reason), blocked
// actions, invented ids, site state, local change commands, AI name aliases and the refused-reply texts.
import { describe, expect, it } from 'vitest';
import { categoryState } from '../../src/lib/categories/categories';
import type { Settings } from '../../src/lib/storage/types';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';
import { AI_ACTIONS, checkActions, uiValue } from '../../src/lib/ai/actions';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { localCommand } from '../../src/lib/ai/command';
import { normalizeAction } from '../../src/lib/ai/normalize';
import { buildChatSystem, chatNeeds } from '../../src/lib/ai/prompt';
import { addAllPending, addProposal } from '../../src/lib/ai/proposals';
import { buildSiteState } from '../../src/lib/ai/siteState';
import { DEFAULT_UI, type AiWorld, type ChatMsg, type IdRef } from '../../src/lib/ai/types';
import { undoAll, undoPush, type UndoItem } from '../../src/lib/ai/undo';
import { waterTargetOf } from '../../src/lib/storage/store';

const NOW = new Date(2026, 2, 10, 10, 0);
const K = getTodayKey(NOW);
const Y = shiftDateKey(K, -1);

function seed(): AiWorld {
  return {
    data: {
      [K]: [
        { id: 'e1', text: 'water 250ml', cat: 'water', time: '07:00', createdAt: 1 },
        { id: 'e2', text: 'idli 3 sambar', cat: 'food', time: '08:10', createdAt: 2 },
        { id: 'e3', text: 'iron tablet', cat: 'medicines', time: '08:30', createdAt: 3 },
      ],
      [Y]: [{ id: 'e4', text: 'dal rice', cat: 'food', time: '13:00', createdAt: 4 }],
    },
    settings: {
      name: 'Asha',
      profile: { wake: '06:30', bed: '22:30' },
      mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
      waterTarget: 2500,
      todos: [
        { id: 't1', text: 'buy bananas', when: 'today', due: K, time: '', done: false, created: 1 },
        { id: 't2', text: 'pay bill', when: 'week', due: K, time: '18:00', done: false, created: 2 },
      ],
      reminders: {
        water: { on: true, mode: 'smart' },
        custom: [
          { id: 'r1', label: 'Vitamin C', time: '08:30', days: [], on: true },
          { id: 'r2', label: 'Stretch', time: '18:00', days: [1, 2, 3, 4, 5], on: true },
        ],
      },
    },
    ui: { ...DEFAULT_UI },
  };
}
const snap = (w: AiWorld) => JSON.stringify(w);

const setSignal = (s: Settings, kind: string, v: number, at: number): Settings => ({
  ...s,
  wp2: { ...(s.wp2 || {}), sig: [...((s.wp2 && s.wp2.sig) || []), { kind, v, at }] },
});

/** The id the AI would use for a log / to-do / reminder whose text contains `needle`. */
function A(w: AiWorld, kind: IdRef['t'], needle: string): string | undefined {
  const map = buildSiteState(w, NOW).idMap;
  return Object.keys(map).find((a) => {
    const r = map[a];
    if (r.t !== kind) return false;
    if (r.t === 'log') return (w.data[r.key] || []).some((e) => e.id === r.id && e.text.indexOf(needle) >= 0);
    if (r.t === 'todo') return (w.settings.todos || []).some((t) => t.id === r.id && t.text.indexOf(needle) >= 0);
    return ((w.settings.reminders && w.settings.reminders.custom) || []).some(
      (x) => x.id === r.id && x.label.indexOf(needle) >= 0,
    );
  });
}

type Make = (w: AiWorld) => object;
function makeDeps(answer: Make | null, w: AiWorld) {
  let calls = 0;
  const client = new AiClient({
    isOn: () => true,
    server: async () => {
      calls++;
      const o = {
        reply: 'I will change it. Okay?',
        action: 'propose',
        entries: [],
        todos: [],
        reminders: [],
        ...(answer ? answer(w) : { reply: 'I can only help with your Daily Log.', action: 'none' }),
      };
      return { text: JSON.stringify(o), provider: 'groq', model: 'mock' } as AiServerResult;
    },
    sleep: async () => {},
  });
  const d: ChatDeps = {
    client,
    now: NOW,
    dayKey: K,
    alertsOn: true,
    viewingPastDay: false,
    planMode: false,
    rand: () => 0.5,
    setSignal,
  };
  return { d, calls: () => calls };
}
async function say(w: AiWorld, user: string, make: Make | null = null) {
  const { d, calls } = makeDeps(make, w);
  const h: ChatMsg[] = [];
  await sendChat(user, h, w, d);
  const m = h[h.length - 1];
  return { h, d, calls: calls(), text: m.text, cards: m.proposals || [] };
}
const ask = (w: AiWorld, user: string, make: Make) => say(w, 'Hey assistant, ' + user, make);
const act = (name: string, args: Record<string, unknown>) => ({ name, args });

interface Case {
  n: string;
  user: string;
  make: Make;
  title: RegExp;
  check: (w: AiWorld) => boolean;
  bads: [string, Make][];
}
const CASES: Case[] = [
  {
    n: 'log_edit',
    user: 'change my idli entry to 2 idli with sambar',
    make: (w) => ({ actions: [act('log_edit', { id: A(w, 'log', 'idli'), text: '2 idli with sambar' })] }),
    title: /Change entry/,
    check: (w) => w.data[K].some((e) => e.text === '2 idli with sambar'),
    bads: [
      [
        'change my idli entry to category fitness',
        (w) => ({ actions: [act('log_edit', { id: A(w, 'log', 'idli'), category: 'fitness' })] }),
      ],
      [
        'change my water entry to 9000 ml',
        (w) => ({ actions: [act('log_edit', { id: A(w, 'log', 'water'), text: 'water 9000ml' })] }),
      ],
      [
        'change my idli entry time to 25:99',
        (w) => ({ actions: [act('log_edit', { id: A(w, 'log', 'idli'), time: '25:99' })] }),
      ],
      ['change entry L99', () => ({ actions: [act('log_edit', { id: 'L99', text: 'x' })] })],
    ],
  },
  {
    n: 'log_edit (time and category)',
    user: 'change the iron tablet to 9:15 am under food',
    make: (w) => ({ actions: [act('log_edit', { id: A(w, 'log', 'iron'), time: '09:15', category: 'food' })] }),
    title: /Change entry/,
    check: (w) => {
      const e = w.data[K].find((x) => x.id === 'e3')!;
      return e.time === '09:15' && e.cat === 'food';
    },
    bads: [],
  },
  {
    n: 'log_delete (yesterday)',
    user: 'delete yesterday dal rice entry',
    make: (w) => ({ actions: [act('log_delete', { id: A(w, 'log', 'dal rice') })] }),
    title: /Delete entry \(yesterday\)/,
    check: (w) => !w.data[Y],
    bads: [
      ['delete entry L77', () => ({ actions: [act('log_delete', { id: 'L77' })] })],
      ['delete my to-do T1 as a log', (w) => ({ actions: [act('log_delete', { id: A(w, 'todo', 'banana') })] })],
    ],
  },
  {
    n: 'todo_edit',
    user: 'move buy bananas to tomorrow',
    make: (w) => ({ actions: [act('todo_edit', { id: A(w, 'todo', 'banana'), when: 'tomorrow' })] }),
    title: /Change to-do/,
    check: (w) => {
      const t = w.settings.todos!.find((x) => x.id === 't1')!;
      return t.when === 'tomorrow' && t.due === shiftDateKey(K, 1);
    },
    bads: [
      [
        'move buy bananas to someday',
        (w) => ({ actions: [act('todo_edit', { id: A(w, 'todo', 'banana'), when: 'someday' })] }),
      ],
      [
        'change pay bill time to 99:00',
        (w) => ({ actions: [act('todo_edit', { id: A(w, 'todo', 'pay'), time: '99:00' })] }),
      ],
    ],
  },
  {
    n: 'todo_delete',
    user: 'delete the pay bill to-do',
    make: (w) => ({ actions: [act('todo_delete', { id: A(w, 'todo', 'pay') })] }),
    title: /Delete to-do/,
    check: (w) => !w.settings.todos!.some((t) => t.id === 't2'),
    bads: [
      ['delete to-do T9', () => ({ actions: [act('todo_delete', { id: 'T9' })] })],
      ['delete the to-do for my reminder', (w) => ({ actions: [act('todo_delete', { id: A(w, 'rem', 'Vitamin') })] })],
    ],
  },
  {
    n: 'reminder_edit',
    user: 'change my vitamin reminder to 9:15 am',
    make: (w) => ({ actions: [act('reminder_edit', { id: A(w, 'rem', 'Vitamin'), time: '09:15' })] }),
    title: /Change reminder/,
    check: (w) => w.settings.reminders!.custom!.find((r) => r.id === 'r1')!.time === '09:15',
    bads: [
      [
        'change my vitamin reminder to 31:00',
        (w) => ({ actions: [act('reminder_edit', { id: A(w, 'rem', 'Vitamin'), time: '31:00' })] }),
      ],
      [
        'change my vitamin reminder to every full moon',
        (w) => ({ actions: [act('reminder_edit', { id: A(w, 'rem', 'Vitamin'), repeat: 'fullmoon' })] }),
      ],
    ],
  },
  {
    n: 'reminder_edit (turn off)',
    user: 'turn off my stretch reminder',
    make: (w) => ({ actions: [act('reminder_edit', { id: A(w, 'rem', 'Stretch'), on: false })] }),
    title: /Change reminder/,
    check: (w) => w.settings.reminders!.custom!.find((r) => r.id === 'r2')!.on === false,
    bads: [],
  },
  {
    n: 'reminder_delete',
    user: 'delete my stretch reminder',
    make: (w) => ({ actions: [act('reminder_delete', { id: A(w, 'rem', 'Stretch') })] }),
    title: /Delete reminder/,
    check: (w) => !w.settings.reminders!.custom!.some((r) => r.id === 'r2'),
    bads: [['delete reminder R9', () => ({ actions: [act('reminder_delete', { id: 'R9' })] })]],
  },
  {
    n: 'set_times',
    user: 'change my wake time to 6:45 am and sleep at 11 pm',
    make: () => ({
      reply: 'I will set wake to 6:45 AM and sleep to 11:00 PM. Okay?',
      actions: [act('set_times', { wake: '06:45', bed: '23:00' })],
    }),
    title: /Change times/,
    check: (w) => w.settings.profile!.wake === '06:45' && w.settings.profile!.bed === '23:00',
    bads: [
      [
        'set my wake time to 10:30 pm',
        () => ({ reply: 'I will set wake to 10:30 PM. Okay?', actions: [act('set_times', { wake: '22:30' })] }),
      ],
      [
        'set breakfast to 3 pm',
        () => ({ reply: 'I will set breakfast to 3 PM. Okay?', actions: [act('set_times', { breakfast: '15:00' })] }),
      ],
      ['set my lunch time to 99:99', () => ({ actions: [act('set_times', { lunch: '99:99' })] })],
    ],
  },
  {
    n: 'set_water_goal',
    user: 'set my water goal to 3000',
    make: () => ({ actions: [act('set_water_goal', { ml: 3000 })] }),
    title: /Change water goal/,
    check: (w) => waterTargetOf(w.settings) === 3000 && w.settings.waterTarget === 3000,
    bads: [
      ['set my water goal to 9000', () => ({ actions: [act('set_water_goal', { ml: 9000 })] })],
      ['set my water goal to 100', () => ({ actions: [act('set_water_goal', { ml: 100 })] })],
      ['set my water goal to lots', () => ({ actions: [act('set_water_goal', { ml: 'lots' })] })],
    ],
  },
  {
    n: 'water_plan (off)',
    user: 'turn off the dynamic water plan',
    make: () => ({ actions: [act('water_plan', { on: false })] }),
    title: /Dynamic water plan/,
    check: (w) => !!w.settings.wp2 && w.settings.wp2.on === false,
    bads: [['turn on the dynamic water plan', () => ({ actions: [act('water_plan', { on: true })] })]],
  },
  {
    n: 'signal_save',
    user: 'save my thirst as a little thirsty',
    make: () => ({ actions: [act('signal_save', { kind: 'thirst', level: 1 })] }),
    title: /Save body signal/,
    check: (w) => ((w.settings.wp2 && w.settings.wp2.sig) || []).some((s) => s.kind === 'thirst' && s.v === 1),
    bads: [
      ['save thirst as extremely thirsty', () => ({ actions: [act('signal_save', { kind: 'thirst', level: 9 })] })],
      ['save my mood as happy', () => ({ actions: [act('signal_save', { kind: 'mood', level: 1 })] })],
    ],
  },
  {
    n: 'setting_set copy_button',
    user: 'turn off the Copy button',
    make: () => ({ actions: [act('setting_set', { key: 'copy_button', value: 'off' })] }),
    title: /Show Copy button/,
    check: (w) => w.ui.copy_button === 'off',
    bads: [
      [
        'turn the copy button purple',
        () => ({ actions: [act('setting_set', { key: 'copy_button', value: 'purple' })] }),
      ],
    ],
  },
  {
    n: 'setting_set theme',
    user: 'change the theme to volcano',
    make: () => ({ actions: [act('setting_set', { key: 'theme', value: 'volcano' })] }),
    title: /Theme/,
    check: (w) => w.ui.theme === 'volcano',
    bads: [['change the theme to neon', () => ({ actions: [act('setting_set', { key: 'theme', value: 'neon' })] })]],
  },
  {
    n: 'setting_set text_size',
    user: 'change the text size to large',
    make: () => ({ actions: [act('setting_set', { key: 'text_size', value: 'large' })] }),
    title: /Text size/,
    check: (w) => w.ui.text_size === 'large',
    bads: [
      ['change the text size to huge', () => ({ actions: [act('setting_set', { key: 'text_size', value: 'huge' })] })],
    ],
  },
  {
    n: 'setting_set vibration',
    user: 'turn off vibration',
    make: () => ({ actions: [act('setting_set', { key: 'vibration', value: 'off' })] }),
    title: /Vibration/,
    check: (w) => w.ui.vibration === 'off',
    bads: [],
  },
  {
    n: 'setting_set water_sound',
    user: 'turn on the water sound',
    make: () => ({ actions: [act('setting_set', { key: 'water_sound', value: 'on' })] }),
    title: /Water sound/,
    check: (w) => w.ui.water_sound === 'on',
    bads: [],
  },
  {
    n: 'setting_set your_name',
    user: 'change my name to Meera',
    make: () => ({ actions: [act('setting_set', { key: 'your_name', value: 'Meera' })] }),
    title: /Your name/,
    check: (w) => w.settings.name === 'Meera',
    bads: [
      [
        'change my name to ' + 'x'.repeat(40),
        () => ({ actions: [act('setting_set', { key: 'your_name', value: 'x'.repeat(40) })] }),
      ],
    ],
  },
  {
    n: 'setting_set bottle_size',
    user: 'set my bottle to 650 ml',
    make: () => ({ actions: [act('setting_set', { key: 'bottle_size', value: '650' })] }),
    title: /My water bottle/,
    check: (w) => !!w.settings.bottle && w.settings.bottle.size === 650,
    bads: [
      ['set my bottle to 90000 ml', () => ({ actions: [act('setting_set', { key: 'bottle_size', value: '90000' })] })],
    ],
  },
  {
    n: 'setting_set water_size_glass',
    user: 'set my glass to 220 ml',
    make: () => ({ actions: [act('setting_set', { key: 'water_size_glass', value: '220' })] }),
    title: /Water size: glass/,
    check: (w) => !!w.settings.waterSizes && w.settings.waterSizes.glass === 220,
    bads: [
      ['set my glass to 5 ml', () => ({ actions: [act('setting_set', { key: 'water_size_glass', value: '5' })] })],
    ],
  },
  {
    n: 'category_rename',
    user: 'rename the food category to Meals',
    make: () => ({ actions: [act('category_rename', { id: 'food', name: 'Meals' })] }),
    title: /Rename category/,
    check: (w) => categoryState(w.settings).categories.find((c) => c.id === 'food')!.name === 'Meals',
    bads: [
      [
        'rename the food category to Water',
        () => ({ actions: [act('category_rename', { id: 'food', name: 'Water' })] }),
      ],
      ['rename the category zzz to Meals', () => ({ actions: [act('category_rename', { id: 'zzz', name: 'Meals' })] })],
    ],
  },
  {
    n: 'category_hide',
    user: 'hide the fibre category',
    make: () => ({ actions: [act('category_hide', { id: 'fibre', hide: true })] }),
    title: /Hide category/,
    check: (w) => categoryState(w.settings).categories.find((c) => c.id === 'fibre')!.hidden === true,
    bads: [['hide the water category', () => ({ actions: [act('category_hide', { id: 'water', hide: true })] })]],
  },
  {
    n: 'category_add',
    user: 'add a new category Coffee for coffee and espresso',
    make: () => ({ actions: [act('category_add', { name: 'Coffee', keywords: ['coffee', 'espresso'] })] }),
    title: /New category/,
    check: (w) => categoryState(w.settings).categories.some((c) => c.name === 'Coffee' && c.custom),
    bads: [['add a new category Food', () => ({ actions: [act('category_add', { name: 'Food' })] })]],
  },
];

describe('every AI change (old action-tests.js)', () => {
  for (const c of CASES) {
    describe(c.n, () => {
      it('a correct request shows one card; Apply changes; Undo puts it back exactly', async () => {
        const w0 = seed();
        const before = snap(w0);
        const r = await ask(w0, c.user, c.make);
        expect(r.calls).toBe(1);
        expect(r.cards.length).toBe(1);
        expect(r.cards[0].cat).toBe('action');
        expect(r.cards[0].title).toMatch(c.title);
        expect(snap(w0)).toBe(before); // the card alone changes nothing
        const ap = addProposal(r.cards[0], w0, r.d);
        expect(r.cards[0].status).toBe('added');
        expect(c.check(ap.world)).toBe(true);
        expect(snap(ap.world)).not.toBe(before);
        const pushed = undoPush([], r.cards[0], ap.undo);
        expect(pushed!.label).toBe('Done: ' + r.cards[0].title);
        const u = undoAll(pushed!.batch, ap.world);
        expect(u.toast).toBe('Undone');
        expect(snap(u.world)).toBe(before);
        expect(r.cards[0].status).toBe('undone');
      });
      it('a skipped card changes nothing', async () => {
        const w0 = seed();
        const before = snap(w0);
        const r = await ask(w0, c.user, c.make);
        r.cards[0].status = 'skipped';
        expect(snap(w0)).toBe(before);
      });
      for (const [user, make] of c.bads) {
        it('refused: ' + user.slice(0, 40), async () => {
          const w0 = seed();
          const before = snap(w0);
          const r = await ask(w0, user, make);
          expect(r.cards.length).toBe(0);
          expect(snap(w0)).toBe(before);
          expect(r.text).toMatch(/did not change anything|Not possible/);
          expect(r.text).not.toContain('undefined');
        });
      }
    });
  }
});

describe('what the AI can never do', () => {
  const BLOCKED = [
    'sign_out',
    'delete_account',
    'delete_data',
    'backup_import',
    'groq_key',
    'gemini_key',
    'ai_keys',
    'sync',
    'push',
    'leaderboard',
    'alerts',
  ];
  for (const k of BLOCKED) {
    it('blocked: ' + k, async () => {
      const w0 = seed();
      const before = snap(w0);
      const r1 = await ask(w0, 'change my ' + k, () => ({ actions: [{ name: k, args: {} }] }));
      const r2 = await ask(w0, 'change the setting ' + k, () => ({
        actions: [{ name: 'setting_set', args: { key: k, value: 'on' } }],
      }));
      expect(r1.cards.length + r2.cards.length).toBe(0);
      expect(snap(w0)).toBe(before);
      expect(r1.text + r2.text).toMatch(/cannot/);
    });
  }
  it('an invented id with a made-up target is refused', async () => {
    const w0 = seed();
    const r = await ask(w0, 'delete entry L99', () => ({
      actions: [{ name: 'log_delete', args: { id: 'L99', ref: { t: 'log', key: K, id: 'e1' } } }],
    }));
    expect(r.cards.length).toBe(0);
  });
  it('water plan: refuses to turn on without wake and sleep times', async () => {
    const w0 = seed();
    w0.settings = { ...w0.settings, wp2: { on: false } };
    delete w0.settings.profile;
    const r = await ask(w0, 'turn on the dynamic water plan', () => ({
      actions: [{ name: 'water_plan', args: { on: true } }],
    }));
    expect(r.cards.length).toBe(0);
    expect(r.text).toMatch(/wake-up and sleep times first/);
  });
  it('signal_save without the water plan helper says so', () => {
    const r = AI_ACTIONS.signal_save.plan({ kind: 'thirst', level: 1 }, seed(), { now: NOW });
    expect(r).toEqual({ err: 'Body signals are not available right now.' });
  });
  it('an older entry (outside the edit window) cannot be changed', () => {
    const w = seed();
    const res = checkActions([{ name: 'log_delete', args: { id: 'L1' } }], { L1: { t: 'log', key: K, id: 'e1' } }, w, {
      now: NOW,
      canEdit: () => false,
    });
    expect(res.refused).toEqual(['I could not find that. Ask me again.']);
  });
  it('Apply after the target is gone: refused with the "changed in the meantime" toast or the plan error', () => {
    const w = seed();
    const res = checkActions([{ name: 'todo_delete', args: { id: 'T1' } }], { T1: { t: 'todo', id: 't1' } }, w, {
      now: NOW,
    });
    const w2: AiWorld = { ...w, settings: { ...w.settings, todos: [] } };
    const a = addProposal(res.cards[0], w2, { now: NOW, dayKey: K, alertsOn: true });
    expect(res.cards[0].status).toBe('refused');
    expect(a.toast).toBe('I could not find that. Ask me again.');
  });
});

describe('several cards, Apply all, one Undo', () => {
  it('two changes in one answer give two cards; Apply all applies both; one Undo puts both back', async () => {
    const w0 = seed();
    const before = snap(w0);
    const r = await ask(w0, 'change my theme to volcano and set my water goal to 3200', () => ({
      actions: [
        { name: 'setting_set', args: { key: 'theme', value: 'volcano' } },
        { name: 'set_water_goal', args: { ml: 3200 } },
      ],
    }));
    expect(r.cards.length).toBe(2);
    const all = addAllPending(r.h, w0, r.d);
    expect(all.n).toBe(2);
    expect(all.world.ui.theme).toBe('volcano');
    expect(all.world.settings.waterTarget).toBe(3200);
    let batch: UndoItem[] = [];
    let label = '';
    all.undos.forEach((x) => {
      const p = undoPush(batch, x.p, x.undo)!;
      batch = p.batch;
      label = p.label;
    });
    expect(label).toBe('2 changes made');
    expect(snap(undoAll(batch, all.world).world)).toBe(before);
  });
  it('undoPush ignores a missing undo; undoAll of nothing has no toast', () => {
    expect(undoPush([], { cat: 'food', text: '', time: '', day: 'today', status: 'added' }, undefined)).toBeNull();
    expect(undoAll([], seed()).toast).toBeNull();
  });
});

describe('site state and prompt size', () => {
  it('site state lists settings, times, plan, reminders, to-dos and logs, and stays short', () => {
    const w = seed();
    const s = buildSiteState(w, NOW).text;
    expect(s).toMatch(/wake 06:30/);
    expect(s).toMatch(/water goal 2500/);
    expect(s).toMatch(/dynamic water plan: on/);
    expect(s).toMatch(/R1 "Vitamin C"/);
    expect(s).toMatch(/T1 "buy bananas"/);
    expect(s).toMatch(/L\d today .*idli/);
    expect(s).toMatch(/yesterday .*dal rice/);
    expect(s.length).toBeLessThan(3000);
  });
  const ctx = { now: NOW, dayKey: K, viewingPastDay: false, planMode: false };
  it('a change request gets SITE STATE and rule 26', () => {
    const sys = buildChatSystem(chatNeeds([{ role: 'user', text: 'change my wake time' }], false), seed(), ctx);
    expect(sys.text).toContain('SITE STATE');
    expect(sys.text).toContain('26. CHANGES');
    expect(Object.keys(sys.site.idMap)).toContain('L1');
  });
  it('a plain logging request does not get the site state or the change rules', () => {
    const sys = buildChatSystem(chatNeeds([{ role: 'user', text: 'had poha and an iron tablet' }], false), seed(), ctx);
    expect(sys.text).not.toContain('SITE STATE');
    expect(sys.text).not.toContain('26. CHANGES');
  });
  it('OLD-BUG: rule 14 is never sent and rule 15 is always sent', () => {
    const sys = buildChatSystem(chatNeeds([{ role: 'user', text: 'had poha' }], false), seed(), ctx);
    expect(sys.text).not.toContain('14. If you are unsure');
    expect(sys.text).toContain('15. Water needs differ by person.');
  });
});

describe('local change commands (no AI call)', () => {
  const TIMES: [string, Record<string, string>][] = [
    ['change my wake time to 6:45 am', { wake: '06:45' }],
    ['change my wake time to 6:45', { wake: '06:45' }],
    ['change my wake time to 06:45', { wake: '06:45' }],
    ['set my wake time to 6.45 am', { wake: '06:45' }],
    ['change wake time to 6:45 AM', { wake: '06:45' }],
    ['Please change my wake time to 7 am', { wake: '07:00' }],
    ['change my sleep time to 10:45 pm', { bed: '22:45' }],
    ['set my sleep time to 10:45', { bed: '22:45' }],
    ['change my bedtime to 23:15', { bed: '23:15' }],
    ['set breakfast to 8:15', { breakfast: '08:15' }],
    ['set my dinner time to 8:45', { dinner: '20:45' }],
    ['set lunch to 1:15 pm', { lunch: '13:15' }],
    ['change my wake time to 6:45 am and sleep at 11 pm', { wake: '06:45', bed: '23:00' }],
  ];
  for (const [user, want] of TIMES) {
    for (const mode of ['wake already set', 'wake empty']) {
      it(mode + ': ' + user, async () => {
        const w0 = seed();
        if (mode === 'wake empty') w0.settings = { ...w0.settings, profile: {} };
        const r = await say(w0, user);
        expect(r.calls).toBe(0);
        if (mode === 'wake empty' && !(want.wake && want.bed)) {
          expect(r.cards.length).toBe(0);
          if (!want.wake) {
            expect(r.text).toMatch(/I did not change anything/);
            expect(r.text).toMatch(/wake-up time and a sleep time/);
          } else {
            expect(r.text).toMatch(/sleep time/);
            expect(r.text).not.toMatch(/I will/);
          }
          return;
        }
        expect(r.cards.length).toBe(1);
        const ap = addProposal(r.cards[0], w0, r.d);
        const pj: Record<string, unknown> = { ...ap.world.settings.profile, ...ap.world.settings.mealTimes };
        Object.keys(want).forEach((k) => expect(pj[k]).toBe(want[k]));
      });
    }
  }

  const AIFORMS: [string, Record<string, unknown>][] = [
    ['set_times', { wake: '6:45 am' }],
    ['set_times', { wake: '6:45' }],
    ['set_times', { wake: '06:45' }],
    ['set_times', { wake: '6.45 am' }],
    ['set_wake_time', { time: '6:45 am' }],
    ['change_wake_time', { value: '06:45' }],
    ['wake_time', { wake_time: '6:45 am' }],
    ['setting_set', { key: 'wake_time', value: '6:45 am' }],
    ['setting_set', { key: 'wake', value: '06:45' }],
    ['Set-Times', { wake_time: '6:45 am' }],
  ];
  for (const [name, args] of AIFORMS) {
    it('AI wrote ' + name + ' ' + JSON.stringify(args) + ' -> wake 06:45', async () => {
      const w0 = seed();
      const r = await say(w0, 'Hey assistant, change my wake time to 6:45 am', () => ({
        reply: 'I will change your wake time to 6:45 am. Okay?',
        actions: [{ name, args }],
      }));
      expect(r.calls).toBe(1);
      expect(r.cards.length).toBe(1);
      expect(r.text).not.toMatch(/Not possible/);
      expect(addProposal(r.cards[0], w0, r.d).world.settings.profile!.wake).toBe('06:45');
    });
  }

  it('delete my last idli entry -> a delete card; Apply deletes; Undo brings it back', async () => {
    const w0 = seed();
    const r = await say(w0, 'delete my last idli entry');
    expect(r.calls).toBe(0);
    expect(r.cards.length).toBe(1);
    expect(r.cards[0].title).toMatch(/Delete entry \(today\)/);
    expect(r.cards[0].text).toMatch(/idli/);
    expect(r.text).toBe('I will delete: [food] 08:10 idli 3 sambar. Okay?');
    const ap = addProposal(r.cards[0], w0, r.d);
    expect(ap.world.data[K].length).toBe(2);
    expect(undoAll([{ p: r.cards[0], undo: ap.undo! }], ap.world).world.data[K].length).toBe(3);
  });
  it('delete the water I just logged -> the water entry', async () => {
    const w0 = seed();
    const r = await say(w0, 'delete the water I just logged');
    expect(r.cards.length).toBe(1);
    expect(r.cards[0].text).toMatch(/water 250ml/);
    expect(addProposal(r.cards[0], w0, r.d).world.data[K].every((e) => e.cat !== 'water')).toBe(true);
  });
  it('two idli entries and no "last" -> asks which one; "last" picks the newest', async () => {
    const w0 = seed();
    w0.data[K] = w0.data[K].concat([{ id: 'e9', text: 'idli 2', cat: 'food', time: '09:30', createdAt: 9 }]);
    const r = await say(w0, 'delete idli');
    expect(r.cards.length).toBe(0);
    expect(r.text).toBe(
      'Which entry do you mean? "idli 2" (09:30, today); "idli 3 sambar" (08:10, today). Say "last" for the newest one.',
    );
    const r2 = await say(w0, 'delete my last idli entry');
    expect(r2.cards[0].text).toMatch(/idli 2/);
  });
  it('edit the time of my breakfast to 8:15 -> 08:15', async () => {
    const w0 = seed();
    w0.data[K] = w0.data[K].concat([{ id: 'e8', text: 'breakfast: oats', cat: 'food', time: '08:05', createdAt: 8 }]);
    const r = await say(w0, 'edit the time of my breakfast to 8:15');
    expect(r.calls).toBe(0);
    expect(addProposal(r.cards[0], w0, r.d).world.data[K].find((e) => e.id === 'e8')!.time).toBe('08:15');
  });
  it('no entry called breakfast: the AI picks idli and the card edits it', async () => {
    const w0 = seed();
    const r = await say(w0, 'edit the time of my breakfast to 8:15', (w) => ({
      reply: 'I will change the time of idli 3 sambar to 8:15 AM. Okay?',
      actions: [act('log_edit', { id: A(w, 'log', 'idli'), time: '08:15' })],
    }));
    expect(r.calls).toBe(1);
    expect(addProposal(r.cards[0], w0, r.d).world.data[K].find((e) => e.id === 'e2')!.time).toBe('08:15');
  });
  it('no matching entry -> "I could not find that entry today or yesterday."', async () => {
    const w0 = seed();
    const r = await say(w0, 'delete my last pizza entry');
    expect(r.calls).toBe(1);
    expect(r.cards.length).toBe(0);
    expect(r.text).toBe('I could not find that entry today or yesterday.');
    const r2 = await say(w0, 'remove what I ate for the first meal', () => ({
      reply: 'I can only help with your Daily Log.',
      action: 'none',
    }));
    expect(r2.text).toBe('I could not find that entry today or yesterday.');
    const r3 = await say(w0, 'remove what I ate for the first meal', (w) => ({
      reply: 'I will delete idli 3 sambar. Okay?',
      actions: [act('log_delete', { id: A(w, 'log', 'idli') })],
    }));
    expect(r3.cards[0].title).toMatch(/Delete entry/);
  });
  it('a refused request shows only the plain reason, with no Open button', async () => {
    const w0 = seed();
    const r = await say(w0, 'set my water goal to 9000');
    expect(r.text).toBe('I did not change anything. 9000 ml is too high. The goal can be 500 to 6000 ml.');
    const r2 = await say(w0, 'Hey assistant, set my water goal to 9000', () => ({
      reply: 'I will set your water goal to 9000 ml. Okay?',
      open: 'settings',
      plan: {},
      actions: [act('set_water_goal', { ml: 9000 })],
    }));
    const m = r2.h[r2.h.length - 1];
    expect(r2.text).toBe('I did not change anything. 9000 ml is too high. The goal can be 500 to 6000 ml.');
    expect(m.open).toBe('');
    const r3 = await say(w0, 'Hey assistant, change the volume to 11', () => ({
      reply: 'I will change the volume. Okay?',
      actions: [{ name: 'set_volume', args: { level: 11 } }],
    }));
    expect(r3.text).toBe('I did not change anything. I cannot do that from chat.');
  });
  it('a refused action next to a good card is added in brackets', async () => {
    const w0 = seed();
    const r = await ask(w0, 'theme volcano and goal 9000', () => ({
      reply: 'I will change it. Okay?',
      actions: [act('setting_set', { key: 'theme', value: 'volcano' }), act('set_water_goal', { ml: 9000 })],
    }));
    expect(r.cards.length).toBe(1);
    expect(r.text).toBe('I will change it. Okay? (Not possible: 9000 ml is too high. The goal can be 500 to 6000 ml.)');
  });
  it('display settings without on/off ask which', () => {
    expect(localCommand('turn the vibration', seed(), { now: NOW })).toEqual({
      msg: 'Do you want Vibration on or off?',
    });
  });
  it('not a command -> null', () => {
    expect(localCommand('had poha', seed(), { now: NOW })).toBeNull();
    expect(localCommand('delete my vitamin reminder', seed(), { now: NOW })).toBeNull();
  });
  it('water goal in litres', () => {
    const r = localCommand('set my water goal to 3 l', seed(), { now: NOW });
    expect(r && 'cards' in r && r.cards[0].text).toBe('2500 ml → 3000 ml');
  });
});

describe('normalizeAction and uiValue', () => {
  it('aliases never widen what is allowed', () => {
    expect(normalizeAction({ name: 'Set Water Target', args: { value: 3000 } })).toEqual({
      name: 'set_water_goal',
      args: { ml: 3000, value: 3000 },
    });
    expect(normalizeAction({ name: 'setting_set', args: { key: 'water plan', value: 'off' } })).toEqual({
      name: 'water_plan',
      args: { on: false },
    });
    expect(normalizeAction({ name: 'signal_save', args: { signal: 'lips', value: 1 } }).args).toMatchObject({
      kind: 'lips',
      level: 1,
    });
    expect(normalizeAction(null)).toEqual({ name: '', args: {} });
  });
  it('uiValue', () => {
    expect(uiValue('text_size', 'Extra Large')).toBe('xlarge');
    expect(uiValue('text_size', 'big')).toBe('large');
    expect(uiValue('vibration', 'disabled')).toBe('off');
    expect(uiValue('theme', 'Volcano')).toBe('volcano');
    expect(uiValue('theme', 'on')).toBeNull();
  });
});
