// Ask G regression tests: the AI chat understands follow-ups and corrections. Each conversation runs through the
// real chat turn (src/lib/ai/chat sendChat) with the real parsers; the AI is mocked where it is called, and a
// mock that must not be called fails the test. The final saved data is checked.
import { describe, expect, it } from 'vitest';
import { sendChat, missingDrinks, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { ASK_MEAL_MSG, ASK_WHAT_MSG, KEPT_MSG, understandFix } from '../../src/lib/ai/fix';
import { drinkOf, looksLikeComplaint, mealByTime, mealNamedWrong, mealParse, mealWord } from '../../src/lib/ai/meals';
import { addAllPending } from '../../src/lib/ai/proposals';
import { undoAll, type UndoItem } from '../../src/lib/ai/undo';
import { categoryState } from '../../src/lib/categories/categories';
import { mealToday } from '../../src/lib/reminders/meal';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';
import { DEFAULT_UI, type AiWorld, type ChatMsg, type Proposal } from '../../src/lib/ai/types';

// 14 Dec, 11:32 am: when the owner typed the real chat
const NOW = new Date(2026, 11, 14, 11, 32);
const TODAY = getTodayKey(NOW);

function mockAi(answers: (string | null)[] = []) {
  const calls: unknown[] = [];
  const client = new AiClient({
    isOn: () => true,
    server: async (body) => {
      calls.push(body);
      const a = answers.length ? answers.shift()! : null;
      if (a === undefined) throw new Error('AI called more times than the test expects');
      return (
        a == null ? { why: 'busy', detail: 'x' } : { text: a, provider: 'groq', model: 'mock' }
      ) as AiServerResult;
    },
    sleep: async () => {},
  });
  return { client, calls };
}
const J = (o: object) =>
  JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...o });

/** A chat with its own world, like the AI page. */
function chat(settings: Settings = {}, now = NOW, answers: (string | null)[] = []) {
  const { client, calls } = mockAi(answers);
  const history: ChatMsg[] = [];
  let world: AiWorld = { data: {} as AllData, settings, ui: { ...DEFAULT_UI } };
  const undos: UndoItem[] = [];
  let seed = 0.1;
  const d: ChatDeps = {
    client,
    now,
    dayKey: getTodayKey(now),
    alertsOn: true,
    viewingPastDay: false,
    planMode: false,
    rand: () => (seed = (seed + 0.137) % 1),
  };
  return {
    history,
    calls,
    get world() {
      return world;
    },
    async say(text: string) {
      const before = history.length;
      const r = await sendChat(text, history, world, d);
      world = r.world;
      r.undos.forEach((u) => undos.push(u));
      const added = history.slice(before);
      return { added, reply: added[added.length - 1] };
    },
    addAll() {
      const r = addAllPending(history, world, d);
      world = r.world;
      return r.n;
    },
    undo() {
      world = undoAll(undos.splice(0), world).world;
    },
    saved(): Entry[] {
      return world.data[getTodayKey(now)] || [];
    },
    /** every card shown so far, in order */
    cards(): Proposal[] {
      return history.flatMap((m) => m.proposals || []);
    },
    live(): Proposal[] {
      return this.cards().filter((p) => p.status === 'pending' || p.status === 'added');
    },
  };
}

describe("the owner's chat of 14 Dec", () => {
  it('1. "i had 2 idlis at 11pm today and adrak chai also": 2 cards, Dinner 23:00 and 1 cup adrak chai, no question', async () => {
    const c = chat();
    const r = await c.say('i had 2 idlis at 11pm today and adrak chai also');
    expect(c.calls.length).toBe(0);
    expect(r.added.length).toBe(2); // the user's line and one reply
    const P = r.reply.proposals || [];
    expect(P.length).toBe(2);
    expect(P[0]).toMatchObject({ cat: 'food', text: '2 idlis', time: '23:00', mealTag: 'dinner' });
    expect(P[1]).toMatchObject({ cat: 'food', text: '1 cup adrak chai', time: '23:00', caf: 'chai', cups: 1 });
    expect(r.reply.text).toBe('I will add 2 idlis as Dinner and 1 cup adrak chai at 11:00 pm. Okay?');
    expect(r.reply.text).not.toMatch(/how many/i); // no question about the chai
  });

  it('the whole chat: the same 2 cards change, nothing new is added, and Add all saves exactly them', async () => {
    const c = chat();
    await c.say('i had 2 idlis at 11pm today and adrak chai also');
    const first = c.cards();

    // 2. "sorry 11 am as midday snack": same cards, 11:00, food label Snack
    let r = await c.say('sorry 11 am as midday snack');
    expect(r.reply.proposals).toBeUndefined();
    expect(c.cards()).toEqual(first); // the same card objects, no new ones
    expect(first.map((p) => p.time)).toEqual(['11:00', '11:00']);
    expect(first[0].mealTag).toBe('snack');
    expect(first[1]).toMatchObject({ text: '1 cup adrak chai', cups: 1 }); // the rest of the card stays
    expect(r.reply.text).toBe('Changed to Snack at 11:00 am.');

    // 3. "not lunch but snack": label stays Snack, nothing new
    r = await c.say('not lunch but snack');
    expect(c.cards().length).toBe(2);
    expect(first[0].mealTag).toBe('snack');
    expect(r.reply.text).toBe('Changed to Snack.');

    // 4. "You are adding it as Lunch": nothing new; it says what it is
    r = await c.say('You are adding it as Lunch');
    expect(c.cards().length).toBe(2);
    expect(first[0].mealTag).toBe('snack');
    expect(r.reply.text).toBe("It's set as Snack at 11:00 am. Nothing new was added.");

    // no question asked at all, the AI was never needed, and one reply per message
    expect(c.calls.length).toBe(0);
    expect(c.history.filter((m) => m.role === 'user').length).toBe(4);
    expect(c.history.filter((m) => m.role === 'model').length).toBe(4);
    expect(c.history.some((m) => m.role === 'model' && /\?/.test(m.text))).toBe(true); // the first "Okay?"
    expect(c.history.filter((m) => m.role === 'model' && /how many|which meal/i.test(m.text)).length).toBe(0);

    // the saved data
    expect(c.addAll()).toBe(2);
    const saved = c.saved();
    expect(saved.length).toBe(2);
    expect(saved[0]).toMatchObject({ cat: 'food', text: '2 idlis', time: '11:00', meal: 'snack' });
    expect(saved[1]).toMatchObject({ cat: 'food', text: '1 cup adrak chai', time: '11:00', caf: 'chai' });
    expect(saved.some((e) => /you are|lunch/i.test(e.text))).toBe(false);
  });

  it('if the cards say Lunch and the user complains about Lunch, the meal they said before is used', async () => {
    const c = chat();
    await c.say('i had 2 idlis at 11pm today and adrak chai also');
    await c.say('sorry make it snack');
    const card = c.cards()[0];
    card.mealTag = 'lunch'; // as the old app did
    const r = await c.say('You are adding it as Lunch');
    expect(card.mealTag).toBe('snack');
    expect(r.reply.text).toBe('Changed to Snack.');
    expect(c.cards().length).toBe(2);
  });

  it('a complaint with nothing to go on asks one short question, and never twice', async () => {
    const c = chat();
    await c.say('i had 2 idlis at 11pm today and adrak chai also');
    let r = await c.say('wrong');
    expect(r.reply.text).toBe(ASK_WHAT_MSG);
    r = await c.say("that's not right");
    expect(r.reply.text).toBe(KEPT_MSG);
    expect(c.cards().length).toBe(2);
    expect(c.calls.length).toBe(0);
  });

  it('a complaint about Lunch with no meal said before asks which meal once', async () => {
    const c = chat({}, new Date(2026, 11, 14, 13, 5));
    await c.say('had dal rice and roti');
    expect(c.cards()[0].mealTag).toBe('lunch');
    let r = await c.say('you are adding it as lunch');
    expect(r.reply.text).toBe(ASK_MEAL_MSG);
    r = await c.say('you are adding it as lunch');
    expect(r.reply.text).toBe(KEPT_MSG);
    expect(c.cards().length).toBe(2);
  });
});

describe('corrections of cards that were already added (undo still works)', () => {
  it('"sorry 11 am as midday snack" after Add all changes the saved entries, no new ones; Undo puts them back', async () => {
    const c = chat();
    await c.say('i had 2 idlis at 11pm today and adrak chai also');
    c.addAll();
    const ids = c.saved().map((e) => e.id);
    await c.say('sorry 11 am as midday snack');
    let saved = c.saved();
    expect(saved.map((e) => e.id)).toEqual(ids);
    expect(saved[0]).toMatchObject({ text: '2 idlis', time: '11:00', meal: 'snack' });
    expect(saved[1]).toMatchObject({ text: '1 cup adrak chai', time: '11:00', caf: 'chai' });
    expect(c.cards().every((p) => p.status === 'added')).toBe(true);
    c.undo();
    saved = c.saved();
    expect(saved.map((e) => e.id)).toEqual(ids);
    expect(saved[0]).toMatchObject({ time: '23:00', meal: 'dinner' });
    expect(saved[1]).toMatchObject({ time: '23:00' });
    expect(c.cards()[0]).toMatchObject({ time: '23:00', mealTag: 'dinner', status: 'added' });
  });

  it('"make it 2" changes the drink cups; "no, coffee" changes the drink', async () => {
    const c = chat();
    await c.say('i had 2 idlis at 11pm today and adrak chai also');
    await c.say('make it 2');
    expect(c.cards()[1]).toMatchObject({ text: '2 cups adrak chai', cups: 2 });
    const r = await c.say('no, coffee');
    expect(c.cards()[1]).toMatchObject({ text: '2 cups coffee', caf: 'coffee' });
    expect(r.reply.text).toBe('Changed to coffee.');
    expect(c.cards().length).toBe(2);
  });
});

describe('the other regression lines', () => {
  it('"had poha for breakfast at 9" -> Breakfast, 09:00', async () => {
    const c = chat();
    const r = await c.say('had poha for breakfast at 9');
    expect(c.calls.length).toBe(0);
    const P = r.reply.proposals || [];
    expect(P.length).toBe(1);
    expect(P[0]).toMatchObject({ cat: 'food', time: '09:00', mealTag: 'breakfast' });
    c.addAll();
    expect(c.saved()[0]).toMatchObject({ time: '09:00', meal: 'breakfast' });
  });

  it('"2 cups coffee at 4" -> coffee x2, 16:00 (a guess, shown), caffeine', async () => {
    const c = chat();
    const r = await c.say('2 cups coffee at 4');
    expect(c.calls.length).toBe(0);
    const P = r.reply.proposals || [];
    expect(P.length).toBe(1);
    expect(P[0]).toMatchObject({ text: '2 cups coffee', time: '16:00', caf: 'coffee', cups: 2, guess: true });
    expect(r.reply.text).toContain('I guessed 4:00 pm');
    c.addAll();
    expect(c.saved()[0]).toMatchObject({ cat: 'food', text: '2 cups coffee', time: '16:00', caf: 'coffee' });
  });

  it('"ate dal rice" with no time -> now, meal from the user\'s own meal times', async () => {
    // usual times 08:30 / 13:00 / 20:30: 13:10 is lunch, 11:00 a snack, 21:15 dinner
    for (const [h, m, want] of [
      [13, 10, 'lunch'],
      [11, 0, 'snack'],
      [21, 15, 'dinner'],
      [8, 15, 'breakfast'],
    ] as const) {
      const c = chat({}, new Date(2026, 11, 14, h, m));
      const r = await c.say('ate dal rice');
      const p = (r.reply.proposals || [])[0];
      expect(p.time).toBe(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'));
      expect(p.mealTag).toBe(want);
    }
    // the user's own lunch at 15:00: 15:20 is lunch, not a snack
    const late = chat(
      { mealTimes: { breakfast: '10:00', lunch: '15:00', dinner: '22:30' } },
      new Date(2026, 11, 14, 15, 20),
    );
    const r = await late.say('ate dal rice');
    expect((r.reply.proposals || [])[0].mealTag).toBe('lunch');
  });

  it('one send -> exactly one AI reply and one set of cards', async () => {
    const c = chat();
    const r = await c.say('i had 2 idlis at 11pm today and adrak chai also');
    expect(r.added.map((m) => m.role)).toEqual(['user', 'model']);
    expect(c.history.filter((m) => m.proposals && m.proposals.length).length).toBe(1);
  });
});

describe('when the AI answers (mocked)', () => {
  it('a complaint the AI turns into food is never saved; one short question instead', async () => {
    const bad = J({
      reply: 'I will add You are adding it as Lunch to Food. Okay?',
      entries: [{ text: 'You are adding it as Lunch', category: 'food', time: '11:32', day: 'today' }],
    });
    const c = chat({}, NOW, [bad, bad]);
    let r = await c.say('You are adding it as Lunch');
    expect(c.calls.length).toBe(1);
    expect(r.reply.proposals).toBeUndefined();
    expect(r.reply.text).toBe(ASK_WHAT_MSG);
    r = await c.say('You are adding it as Lunch');
    expect(r.reply.text).toBe(KEPT_MSG);
    expect(c.addAll()).toBe(0);
    expect(c.saved().length).toBe(0);
  });

  it('a drink the AI left out to ask about still gets its 1 cup card', async () => {
    const ans = J({
      reply: 'I will add 2 idlis. How many cups of adrak chai?',
      entries: [{ text: '2 idlis', category: 'food', time: '23:00', day: 'today' }],
    });
    const c = chat({}, NOW, [ans]);
    const r = await c.say('felt full after 2 idlis at 11pm and adrak chai also');
    const P = r.reply.proposals || [];
    expect(P.map((p) => p.text)).toEqual(['2 idlis', '1 cup adrak chai']);
    expect(P[0].mealTag).toBe('dinner');
    expect(P[1]).toMatchObject({ caf: 'chai', cups: 1, time: '23:00' });
  });

  it('the same question from the AI is not asked twice: the default stays', async () => {
    const q = J({ reply: 'How many cups of adrak chai?', action: 'none' });
    const c = chat({}, NOW, [q, q]);
    let r = await c.say('felt sleepy so had something warm');
    expect(r.reply.text).toBe('How many cups of adrak chai?');
    r = await c.say('felt better after it');
    expect(r.reply.text).toBe(KEPT_MSG);
  });

  it('a food card from the AI gets its meal from the words ("as midday snack")', async () => {
    const ans = J({
      reply: 'I will add upma. Okay?',
      entries: [{ text: 'upma', category: 'food', time: '11:00', day: 'today' }],
    });
    const c = chat({}, NOW, [ans]);
    const r = await c.say('had upma at 11 am as midday snack because I was hungry');
    expect((r.reply.proposals || [])[0].mealTag).toBe('snack');
  });
});

describe('helpers', () => {
  it('mealWord: words first, "not X but Y", Hindi words, none', () => {
    expect(mealWord('sorry 11 am as midday snack')).toBe('snack');
    expect(mealWord('not lunch but snack')).toBe('snack');
    expect(mealWord('had nashta')).toBe('breakfast');
    expect(mealWord('tiffin at 4')).toBe('snack');
    expect(mealWord('evening snack')).toBe('snack');
    expect(mealWord('dinner')).toBe('dinner');
    expect(mealWord('2 idlis')).toBeNull();
  });
  it('mealNamedWrong: the meal a complaint says is wrong', () => {
    expect(mealNamedWrong('You are adding it as Lunch')).toBe('lunch');
    expect(mealNamedWrong('not lunch but snack')).toBe('lunch');
    expect(mealNamedWrong('make it snack')).toBeNull();
  });
  it('mealByTime uses the meal times, with Snack in between', () => {
    expect(mealByTime('23:00', {})).toBe('dinner');
    expect(mealByTime('01:30', {})).toBe('dinner');
    expect(mealByTime('11:00', {})).toBe('snack');
    expect(mealByTime('16:30', {})).toBe('snack');
    expect(mealByTime('07:00', {})).toBe('breakfast');
    expect(mealByTime('14:00', {})).toBe('lunch');
  });
  it('drinkOf: 1 cup unless a number is said; not a drink -> null', () => {
    expect(drinkOf('adrak chai')).toMatchObject({ name: 'adrak chai', cups: 1, caf: 'chai', counted: false });
    expect(drinkOf('2 cups coffee')).toMatchObject({ name: 'coffee', cups: 2, caf: 'coffee', counted: true });
    expect(drinkOf('a cup of tea')).toMatchObject({ name: 'tea', cups: 1, caf: 'tea' });
    expect(drinkOf('coffee x3')).toMatchObject({ name: 'coffee', cups: 3 });
    expect(drinkOf('green tea free')).toBeNull();
    expect(drinkOf('2 idlis')).toBeNull();
  });
  it("looksLikeComplaint: the user's sentence about the app is not food", () => {
    expect(looksLikeComplaint('You are adding it as Lunch', 'You are adding it as Lunch')).toBe(true);
    expect(looksLikeComplaint('not lunch', 'not lunch but snack')).toBe(true);
    expect(looksLikeComplaint('it is wrong', 'it is wrong')).toBe(true);
    expect(looksLikeComplaint('2 idlis', 'i had 2 idlis')).toBe(false);
    expect(looksLikeComplaint('upma', 'had upma at 11 as snack')).toBe(false);
  });
  it('mealParse leaves lines it should not take', () => {
    const st = categoryState({});
    for (const t of [
      'ate dal rice',
      'had poha at 8',
      'water 200',
      'remind me to drink chai at 5',
      'need to buy coffee',
      'had a headache and chai',
      'no chai today',
      'chai after lunch',
      'how much coffee did I have?',
    ])
      expect(mealParse(t, st, {}, NOW)).toBeNull();
  });
  it('missingDrinks adds only drinks that have no card yet', () => {
    const base: Proposal = { cat: 'food', text: '2 idlis', time: '23:00', day: 'today', status: 'pending' };
    expect(missingDrinks('2 idlis and adrak chai', [base]).map((p) => p.text)).toEqual(['1 cup adrak chai']);
    expect(
      missingDrinks('2 idlis and adrak chai', [base, { ...base, text: '1 cup adrak chai', drink: 'adrak chai' }]),
    ).toEqual([]);
  });
  it('understandFix is not a correction without recent cards, or for new food', () => {
    const w: AiWorld = { data: {}, settings: {}, ui: { ...DEFAULT_UI } };
    expect(understandFix('sorry 11 am', [{ role: 'user', text: 'sorry 11 am' }], w)).toBeNull();
    const h: ChatMsg[] = [
      { role: 'user', text: 'had 2 idlis' },
      {
        role: 'model',
        text: 'ok',
        proposals: [{ cat: 'food', text: '2 idlis', time: '09:00', day: 'today', status: 'pending' }],
      },
      { role: 'user', text: 'oh and also had a banana' },
    ];
    expect(understandFix('oh and also had a banana', h, w)).toBeNull();
  });
  it('a snack saved at 11 is not taken as lunch by meal reminders', () => {
    const at = (t: string, extra: Partial<Entry> = {}): Entry => ({
      id: t,
      text: 'idli',
      cat: 'food',
      time: t,
      createdAt: 1,
      ...extra,
    });
    const now = new Date(2026, 11, 14, 12, 0);
    const k = getTodayKey(now);
    expect(mealToday({ [k]: [at('11:30')] }, {}, 'lunch', now).src).toBe('food');
    expect(mealToday({ [k]: [at('11:30', { meal: 'snack' })] }, {}, 'lunch', now).src).toBe('usual');
    expect(mealToday({ [k]: [at('11:30', { caf: 'chai' })] }, {}, 'lunch', now).src).toBe('usual');
  });
});

void TODAY;
