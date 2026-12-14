// Ports tests/ai-tests.js: the KEYWORDS match on the sample backup, ~57 real sentences (local, local asks
// and mocked AI answers), busy / wrong-shape texts, water sizes, chat history size, "yes", quick sort.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { categoryState, detectCategory, localCat } from '../../src/lib/categories/categories';
import type { AllData, Settings } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { sortOnSave } from '../../src/lib/ai/classify';
import { localParse } from '../../src/lib/ai/local';
import { chatContents } from '../../src/lib/ai/prompt';
import { DEFAULT_UI, type AiWorld, type ChatMsg } from '../../src/lib/ai/types';
import { extractWaterMl } from '../../src/lib/ai/water';

const NOW = new Date(2026, 2, 10, 10, 0);
const TODAY = getTodayKey(NOW);

function fakeClient(answer: () => string | null, on = true) {
  const calls: unknown[] = [];
  const client = new AiClient({
    isOn: () => on,
    server: async (body) => {
      calls.push(body);
      const a = answer();
      return (
        a == null ? { why: 'busy', detail: 'x' } : { text: a, provider: 'groq', model: 'mock' }
      ) as AiServerResult;
    },
    sleep: async () => {},
  });
  return { client, calls };
}
function deps(client: AiClient, extra: Partial<ChatDeps> = {}): ChatDeps {
  return {
    client,
    now: NOW,
    dayKey: TODAY,
    alertsOn: true,
    viewingPastDay: false,
    planMode: false,
    rand: () => 0.5,
    ...extra,
  };
}
const world = (settings: Settings = {}, data: AllData = {}): AiWorld => ({ data, settings, ui: { ...DEFAULT_UI } });

async function run(text: string, ans: string | null, settings: Settings = {}) {
  const { client, calls } = fakeClient(() => ans);
  const history: ChatMsg[] = [];
  await sendChat(text, history, world(settings), deps(client));
  const last = history[history.length - 1];
  return {
    calls: calls.length,
    text: last.text,
    cards: (last.proposals || []).map((p) => ({ cat: p.cat, text: p.text, time: p.time })),
    debug: last.debug || '',
  };
}

// ---- mocked AI answers ----
const J = (o: object) =>
  JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...o });
const E = (text: string, category: string, time?: string, day?: string) => ({
  text,
  category,
  time: time || '08:00',
  day: day || 'today',
});

type Exp =
  | { local: { cat: string; text?: string; time?: string }[] }
  | { ask: string }
  | { mock: { ai: string; cards?: string[]; ask?: string; shape?: true; text0?: string } };

const SENTENCES: [string, Exp][] = [
  ['water 200', { local: [{ cat: 'water', text: 'water 200ml' }] }],
  ['water 250ml', { local: [{ cat: 'water', text: 'water 250ml' }] }],
  ['2 glass water', { local: [{ cat: 'water', text: 'water 400ml' }] }],
  ['1 katori water', { local: [{ cat: 'water', text: 'water 100ml' }] }],
  ['1 cup water', { local: [{ cat: 'water', text: 'water 250ml' }] }],
  ['1 bottle water', { ask: 'bottle size' }],
  ['half litre water', { local: [{ cat: 'water', text: 'water 500ml' }] }],
  ['1.5 litre water', { local: [{ cat: 'water', text: 'water 1500ml' }] }],
  ['water 300 at 8:30 am', { local: [{ cat: 'water', text: 'water 300ml', time: '08:30' }] }],
  ['wter 200', { local: [{ cat: 'water', text: 'water 200ml' }] }],
  ['water', { ask: 'How much water' }],
  ['drank water', { ask: 'How much water' }],
  ['drank some water', { ask: 'How much water' }],
  ['water 9000', { ask: 'too much or too little' }],
  ['water 5', { ask: 'How much water' }],
  ['water bottle', { ask: 'bottle size' }],
  ['idli 3 sambar', { local: [{ cat: 'food', text: 'idli 3 sambar' }] }],
  ['2 chapati with dal', { local: [{ cat: 'food', text: '2 chapati with dal' }] }],
  ['poha', { local: [{ cat: 'food', text: 'poha' }] }],
  // Ask G: every thing in one message is its own card
  [
    'dal katori and chapati',
    {
      local: [
        { cat: 'food', text: 'dal katori' },
        { cat: 'food', text: 'chapati' },
      ],
    },
  ],
  ['paratha with curd', { local: [{ cat: 'food', text: 'paratha with curd' }] }],
  ['took vitamin', { local: [{ cat: 'medicines', text: 'took vitamin' }] }],
  ['dosa at 9:15 am', { local: [{ cat: 'food', text: 'dosa', time: '09:15' }] }],
  ['curd rice', { local: [{ cat: 'food', text: 'curd rice' }] }],
  ['ice cream', { local: [{ cat: 'food', text: 'ice cream' }] }],
  ['lunch dal rice sabzi', { local: [{ cat: 'food', text: 'lunch dal rice sabzi' }] }],
  ['iron tablet', { local: [{ cat: 'medicines', text: 'iron tablet' }] }],
  ['vitamin d at 9 pm', { local: [{ cat: 'medicines', text: 'vitamin d', time: '21:00' }] }],
  ['sunfiber 1 scoop', { local: [{ cat: 'fibre', text: 'sunfiber 1 scoop' }] }],
  ['gudlax 10 ml at 10 pm', { local: [{ cat: 'gudlax', text: 'gudlax 10 ml', time: '22:00' }] }],
  ['headache', { local: [{ cat: 'symptoms', text: 'headache' }] }],
  ['slept at 11 pm', { local: [{ cat: 'sleep', text: 'slept at 11 pm', time: '23:00' }] }],
  ['weight 64.5 kg', { local: [{ cat: 'weight', text: 'weight 64.5 kg' }] }],
  ['stool normal', { local: [{ cat: 'stool', text: 'stool normal' }] }],
  ['buy bananas tomorrow', { local: [{ cat: 'todo', text: 'buy bananas' }] }],
  ['need to pay electricity bill', { local: [{ cat: 'todo', text: 'pay electricity bill' }] }],
  ['todo: call mom at 3:45 pm', { local: [{ cat: 'todo', text: 'call mom', time: '15:45' }] }],
  ['remind me to take iron at 8 pm', { local: [{ cat: 'reminder', text: 'take iron', time: '20:00' }] }],
  [
    'had poha and iron tablet',
    {
      mock: {
        ai: J({
          reply: 'I will add poha to Food and iron tablet to Medicines.',
          entries: [E('poha', 'food'), E('iron tablet', 'medicines')],
        }),
        cards: ['food', 'medicines'],
      },
    },
  ],
  [
    'iron tablet NOT taken',
    {
      mock: {
        ai: J({
          reply: 'I will add iron tablet NOT taken to Medicines.',
          entries: [E('iron tablet NOT taken', 'medicines')],
        }),
        cards: ['medicines'],
      },
    },
  ],
  [
    'skipped lunch',
    {
      mock: {
        ai: J({ reply: 'I will add skipped lunch to Food.', entries: [E('skipped lunch', 'food')] }),
        cards: ['food'],
      },
    },
  ],
  [
    '2 glasses milk',
    {
      mock: {
        ai: J({ reply: 'I will add 2 glasses milk to Food.', entries: [E('2 glasses milk', 'food')] }),
        cards: ['food'],
      },
    },
  ],
  [
    'paani 2 katori',
    {
      mock: {
        ai: J({ reply: 'I will add water 200ml.', entries: [E('2 katori water', 'water')] }),
        cards: ['water'],
        text0: 'water 200ml',
      },
    },
  ],
  [
    'kal raat 11 baje soya',
    {
      mock: {
        ai: J({ reply: 'I will add sleep at 11 PM yesterday.', entries: [E('slept', 'sleep', '23:00', 'yesterday')] }),
        cards: ['sleep'],
      },
    },
  ],
  [
    'slept at 11 last night',
    {
      mock: {
        ai: J({ reply: 'I will add slept at 11 PM last night.', entries: [E('slept', 'sleep', '23:00', 'yesterday')] }),
        cards: ['sleep'],
      },
    },
  ],
  [
    'how much water should I drink now?',
    { mock: { ai: J({ reply: 'About 250 ml now.', action: 'none' }), cards: [] } },
  ],
  [
    'chai and biscuit at 4 pm',
    {
      mock: {
        ai: J({
          reply: 'I will add chai and biscuit to Food at 16:00.',
          entries: [E('chai and biscuit', 'food', '16:00')],
        }),
        cards: ['food'],
      },
    },
  ],
  [
    'call mom at 3.45 pm, add it to the to-do list and add a reminder',
    {
      mock: {
        ai: J({
          reply: 'I will add call mom at 3:45 PM to your to-do and set a reminder.',
          todos: [{ text: 'call mom', when: 'today', time: '15:45' }],
          reminders: [{ label: 'Call mom', time: '15:45', repeat: 'today', replaces: '' }],
        }),
        cards: ['todo', 'reminder'],
      },
    },
  ],
  [
    'had poha at 8',
    {
      mock: {
        ai: J({ reply: 'I will add poha to Food at 8:00.', entries: [E('poha', 'food', '14:00')] }),
        ask: 'not sure about the time',
      },
    },
  ],
  [
    'had a lot to drink today',
    {
      mock: {
        ai: J({ reply: 'I will add 9000 ml.', entries: [E('water 9000ml', 'water')] }),
        ask: 'too much or too little',
      },
    },
  ],
  [
    'had something to drink',
    {
      mock: {
        ai: J({ reply: 'I will add water 250ml.', entries: [E('water 250ml', 'water')] }),
        ask: 'How much water',
      },
    },
  ],
  [
    'around 300 ml of nimbu paani',
    {
      mock: {
        ai: J({ reply: 'I will add water 250ml.', entries: [E('water 250ml', 'water')] }),
        ask: 'How much water',
      },
    },
  ],
  [
    'did yoga',
    { mock: { ai: J({ reply: 'I will add yoga.', entries: [E('yoga', 'fitness')] }), ask: 'which category' } },
  ],
  ['felt weird', { mock: { ai: '{"reply": "ok", "entries": "none"}', shape: true } }],
  ['felt dizzy after lunch', { mock: { ai: 'Sure! I added it.', shape: true } }],
  ['tummy feels heavy', { mock: { ai: J({ action: 'maybe' }), shape: true } }],
];

describe('KEYWORDS match on the sample backup', () => {
  it('localParse / localCat give the same category as detectCategory on every handled line', () => {
    const backup = JSON.parse(readFileSync(resolve(__dirname, '../fixtures/sample-backup.json'), 'utf8')) as {
      data: AllData;
    };
    const st = categoryState({});
    const texts: string[] = [];
    Object.values(backup.data).forEach((arr) => arr.forEach((e) => texts.push(e.text)));
    expect(texts.length).toBeGreaterThan(0);
    const disagree: string[] = [];
    let handled = 0;
    texts.forEach((t) => {
      const det = detectCategory(t, st);
      const lp = localParse(t, { st, settings: {}, now: NOW });
      const lc = localCat(t, st);
      if (lc) {
        handled++;
        if (lc !== det) disagree.push(t + ': localCat ' + lc + ' vs ' + det);
      }
      if (lp.sure && lp.items[0] && ['todo', 'reminder'].indexOf(lp.items[0].cat) < 0) {
        handled++;
        if (lp.items[0].cat !== det) disagree.push(t + ': localParse ' + lp.items[0].cat + ' vs ' + det);
      }
    });
    expect(handled).toBeGreaterThan(0);
    expect(disagree).toEqual([]);
  });
});

describe('sentences (old ai-tests.js)', () => {
  SENTENCES.forEach(([text, exp], i) => {
    it(String(i + 1).padStart(2, '0') + ' ' + text, async () => {
      const r = await run(text, 'mock' in exp ? exp.mock.ai : null);
      if ('local' in exp) {
        expect(r.calls).toBe(0);
        expect(r.cards.length).toBe(exp.local.length);
        exp.local.forEach((c, j) => {
          expect(r.cards[j].cat).toBe(c.cat);
          if (c.text) expect(r.cards[j].text).toBe(c.text);
          if (c.time) expect(r.cards[j].time).toBe(c.time);
        });
      } else if ('ask' in exp) {
        expect(r.calls).toBe(0);
        expect(r.cards.length).toBe(0);
        expect(r.text).toContain(exp.ask);
      } else if (exp.mock.ask) {
        expect(r.calls).toBe(1);
        expect(r.cards.length).toBe(0);
        expect(r.text).toContain(exp.mock.ask);
      } else if (exp.mock.shape) {
        expect(r.calls).toBe(1);
        expect(r.cards.length).toBe(0);
        expect(r.text).toBe("Didn't get that. Try again.");
      } else {
        expect(r.calls).toBe(1);
        expect(r.cards.map((c) => c.cat)).toEqual(exp.mock.cards);
        if (exp.mock.text0) expect(r.cards[0].text).toBe(exp.mock.text0);
      }
    });
  });
});

describe('more chat checks', () => {
  it('busy server -> "AI is busy, try again in a minute." and the detail only in the debug line', async () => {
    const r = await run('had poha and iron tablet', null);
    expect(r.calls).toBe(1);
    expect(r.text).toBe('AI is busy, try again in a minute.');
    expect(r.debug).toMatch(/server: x/);
  });
  it('wrong shape says "Didn\'t get that", not busy', async () => {
    const r = await run('had poha and iron tablet', J({ entries: 'oops' }));
    expect(r.text).toBe("Didn't get that. Try again.");
  });
  it('named water sizes come from Settings and My water bottle', () => {
    const st = categoryState({});
    const s: Settings = {
      waterSizes: { glass: 180, cup: 300, katori: 150 },
      bottle: { size: 750 },
      quickMl: [500, 250, 200, 100],
    };
    const o = ['1 katori water', '1 glass water', '1 cup water', '1 bottle water', '2 glass water'].map((t) => {
      const r = localParse(t, { st, settings: s, now: NOW });
      return r.sure ? r.items[0].text : '';
    });
    expect(o.join('|')).toBe('water 150ml|water 180ml|water 300ml|water 750ml|water 360ml');
    const nb = localParse('1 bottle water', {
      st,
      settings: { bottle: null as unknown as Settings['bottle'] },
      now: NOW,
    });
    expect(!nb.sure && nb.ask).toMatch(/bottle size/);
    const bad = localParse('1 glass water', {
      st,
      settings: { waterSizes: { glass: 5, cup: 'x' as unknown as number } },
      now: NOW,
    });
    expect(bad.sure && bad.items[0].text).toBe('water 200ml');
  });
  it('old entries like "2 glass water" still count 200 each', () => {
    expect(extractWaterMl('2 glass water')).toBe(400);
  });
  it('AI "2 glass" is stored as 2 x my glass size', async () => {
    const r = await run(
      'I drank 2 glass of paani at 9 am',
      JSON.stringify({
        reply: 'I will add 2 glass water.',
        action: 'propose',
        entries: [{ text: '2 glass water', category: 'water', time: '09:00', day: 'today' }],
        todos: [],
        reminders: [],
      }),
      { waterSizes: { glass: 250, cup: 250, katori: 100 } },
    );
    expect(r.cards[0].text).toBe('water 500ml');
  });
  it('chat history sends 11-12 messages', () => {
    const h: ChatMsg[] = [];
    for (let i = 0; i < 20; i++) {
      h.push({ role: 'user', text: 'u' + i });
      h.push({ role: 'model', text: 'm' + i });
    }
    const c = chatContents(h);
    expect(c.length).toBeLessThanOrEqual(12);
    expect(c.length).toBeGreaterThanOrEqual(11);
    expect(c[0].role).toBe('user');
  });
  it('"yes" adds the waiting card with no AI call', async () => {
    const { client, calls } = fakeClient(() => null);
    const h: ChatMsg[] = [];
    let w = world();
    w = (await sendChat('water 200', h, w, deps(client))).world;
    const r = await sendChat('yes', h, w, deps(client));
    expect(calls.length).toBe(0);
    expect(h.filter((m) => m.proposals).map((m) => m.proposals![0].status)).toEqual(['added']);
    expect(r.world.data[TODAY].map((e) => e.text)).toEqual(['water 200ml']);
    expect(r.toasts).toEqual(['Added 1 item']);
    expect(h[h.length - 1].text).toBe('Done. Added 1.');
  });
  it('a skipped card changes nothing', async () => {
    const { client } = fakeClient(() => null);
    const h: ChatMsg[] = [];
    const w = world();
    const r = await sendChat('idli 3 sambar', h, w, deps(client));
    h[h.length - 1].proposals![0].status = 'skipped';
    expect(r.world).toBe(w);
  });
  it('AI off for the account: no server call and a plain message; local parsing still works', async () => {
    const { client, calls } = fakeClient(() => '{}', false);
    const h: ChatMsg[] = [];
    await sendChat('had poha and an iron tablet', h, world(), deps(client));
    expect(calls.length).toBe(0);
    expect(h[h.length - 1].text).toMatch(/not switched on for your account/);
    await sendChat('water 250', h, world(), deps(client));
    expect(h[h.length - 1].proposals![0].text).toBe('water 250ml');
  });
  it('refresh access is awaited at most 7 s when AI looks off', async () => {
    const { client } = fakeClient(() => '{}', false);
    let asked = 0;
    const h: ChatMsg[] = [];
    await sendChat(
      'had poha and an iron tablet',
      h,
      world(),
      deps(client, { refreshAccess: async () => asked++, aiWhy: () => 'Waiting for approval.' }),
    );
    expect(asked).toBe(1);
    expect(h[h.length - 1].text).toBe('Waiting for approval.');
  });
  it('the bottle area may answer first', async () => {
    const { client, calls } = fakeClient(() => null);
    const h: ChatMsg[] = [];
    await sendChat('started bottle', h, world(), deps(client, { bottleChat: () => 'Bottle started.' }));
    expect(calls.length).toBe(0);
    expect(h[1]).toEqual({ role: 'model', local: true, text: 'Bottle started.' });
  });
  it('remember facts are noted, bad ones dropped', async () => {
    const { client } = fakeClient(() =>
      J({ reply: 'Got it.', action: 'none', remember: ['I wake up at 6', 'I have diabetes'] }),
    );
    const h: ChatMsg[] = [];
    const r = await sendChat('i usually wake at 6, note that', h, world(), deps(client));
    expect(h[h.length - 1].noted).toEqual(['I wake up at 6']);
    expect(r.world.settings.aiNotes).toEqual(['I wake up at 6']);
  });
});

describe('quick sort on Save (old ai-tests.js part 4)', () => {
  const s: Settings = {
    catCustom: [{ id: 'c_coffee', name: 'Coffee', keywords: ['coffee', 'espresso'], color: '#aa7744' }],
  };
  const st = categoryState(s);
  async function save(t: string, answer: string | null) {
    const { client, calls } = fakeClient(() => answer);
    const r = await sortOnSave({
      text: t,
      editing: false,
      manualLocked: false,
      selectedCat: detectCategory(t, st),
      st,
      client,
    });
    return { calls, r };
  }
  it('local rules first, my own keywords too', async () => {
    const a = await save('idli 3 sambar', '{"category":"notes"}');
    expect(a.calls.length).toBe(0);
    expect(a.r).toMatchObject({ save: true, cat: 'food' });
    const b = await save('espresso shot', '{"category":"notes"}');
    expect(b.calls.length).toBe(0);
    expect(b.r).toMatchObject({ save: true, cat: 'c_coffee' });
  });
  it('an unclear line goes to the AI, which sees MY categories', async () => {
    const a = await save('went to the gym', '{"category":"notes"}');
    expect(a.calls.length).toBe(1);
    expect(a.r).toMatchObject({ save: true, cat: 'notes', toastAfter: 'AI sorted into Notes' });
    const prompt = (a.calls[0] as { contents: { parts: { text: string }[] }[] }).contents[0].parts[0].text;
    expect(prompt).toMatch(/c_coffee: Coffee/);
    expect(prompt).toMatch(/espresso/);
    expect(prompt).toMatch(/notes: Notes/);
  });
  it('unsure, unknown category or plain text -> nothing saved, asks me to pick', async () => {
    for (const ans of ['{"category":"unsure"}', '{"category":"banana"}', 'food']) {
      const a = await save('xyz abc', ans);
      expect(a.r).toEqual({ save: false, lock: true, toast: "Didn't get that. Pick a category, then Save." });
    }
  });
  it('AI down: logging still works with keyword sorting', async () => {
    const a = await save('went to the gym', null);
    expect(a.calls.length).toBe(1);
    expect(a.r).toMatchObject({
      save: true,
      cat: detectCategory('went to the gym', st),
      toastBefore: 'AI not available, used keyword sorting',
    });
  });
});
