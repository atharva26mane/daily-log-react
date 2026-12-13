// Meal-linked reminders from the AI chat: typed ("remind me to ... after lunch") and from the AI's answer
// (meal / rel / gap fields, or the meal words in its label), the card title, and saving the link.
import { describe, expect, it } from 'vitest';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { propLabel } from '../../src/lib/ai/context';
import { localParse } from '../../src/lib/ai/local';
import { remAdd } from '../../src/lib/ai/reminders';
import { DEFAULT_UI, type ChatMsg, type Proposal } from '../../src/lib/ai/types';
import { categoryState } from '../../src/lib/categories/categories';
import { aiMealLink } from '../../src/lib/reminders/meal';
import type { Settings } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';

const NOW = new Date(2026, 11, 13, 10, 0);
const S: Settings = {};

function local(text: string, settings: Settings = S) {
  return localParse(text, { st: categoryState(settings), settings, now: NOW });
}

async function chat(text: string, ai: object) {
  const calls: unknown[] = [];
  const client = new AiClient({
    isOn: () => true,
    server: async (body) => {
      calls.push(body);
      const t = JSON.stringify({ reply: 'ok', action: 'propose', entries: [], todos: [], reminders: [], ...ai });
      return { text: t, provider: 'groq', model: 'mock' } as AiServerResult;
    },
    sleep: async () => {},
  });
  const d: ChatDeps = {
    client,
    now: NOW,
    dayKey: getTodayKey(NOW),
    alertsOn: true,
    viewingPastDay: false,
    planMode: false,
    rand: () => 0.5,
  };
  const history: ChatMsg[] = [];
  await sendChat(text, history, { data: {}, settings: S, ui: { ...DEFAULT_UI } }, d);
  const last = history[history.length - 1];
  return { calls: calls.length, text: last.text, cards: last.proposals || [] };
}

describe('typed meal reminders (no AI needed)', () => {
  it('"remind me to take vitamin D after lunch" links it to lunch, 20 min after, every day', () => {
    const r = local('remind me to take vitamin D after lunch');
    expect(r.sure).toBe(true);
    if (!r.sure) return;
    const p = r.items[0];
    expect(p.text).toBe('take vitamin D');
    expect(p.meal).toEqual({ meal: 'lunch', rel: 'after', gap: 20 });
    expect(p.time).toBe('13:20');
    expect(p.repeat).toBe('daily');
    expect(r.reply).toBe('I will remind you to take vitamin D 20 min after lunch every day. Okay?');
  });
  it('a typed gap before a meal is kept: 45 min before dinner', () => {
    const r = local('remind me to take my pill 45 min before dinner');
    expect(r.sure && r.items[0].meal).toEqual({ meal: 'dinner', rel: 'before', gap: 45 });
    expect(r.sure && r.items[0].time).toBe('19:45');
  });
  it('"post breakfast" and "khane ke baad" (next meal from 10:00 is lunch)', () => {
    const a = local('remind me to walk post breakfast');
    expect(a.sure && a.items[0].meal).toEqual({ meal: 'breakfast', rel: 'after', gap: 20 });
    const b = local('remind me to take medicine khane ke baad');
    expect(b.sure && b.items[0].meal).toEqual({ meal: 'lunch', rel: 'after', gap: 20 });
    expect(b.sure && b.items[0].text).toBe('take medicine');
  });
  it('uses the usual meal time from Settings', () => {
    const r = local('remind me to take vitamin D after lunch', { mealTimes: { lunch: '14:00' } } as Settings);
    expect(r.sure && r.items[0].time).toBe('14:20');
  });
  it('weekdays only stays weekdays', () => {
    const r = local('remind me to stretch after lunch on weekdays');
    expect(r.sure && r.items[0].repeat).toBe('weekdays');
  });
});

describe('meal reminders from the AI', () => {
  it('the AI fields make a meal card with no time question', async () => {
    const r = await chat('vitamin d post lunch every day', {
      reply: 'I will remind you to take vitamin D 20 minutes after lunch every day. Okay?',
      reminders: [
        { label: 'Take vitamin D', time: '', repeat: 'daily', replaces: '', meal: 'lunch', rel: 'after', gap: 20 },
      ],
    });
    expect(r.calls).toBe(1);
    expect(r.cards.length).toBe(1);
    expect(r.cards[0].meal).toEqual({ meal: 'lunch', rel: 'after', gap: 20 });
    expect(r.cards[0].time).toBe('13:20');
    expect(r.text).not.toMatch(/time/i);
  });
  it('meal words left in the AI label still link it, and come out of the label', async () => {
    const r = await chat('set a daily one for my vitamin d please', {
      reply: 'I will remind you. Okay?',
      reminders: [{ label: 'Vitamin D before dinner', time: '', repeat: 'daily', replaces: '' }],
    });
    expect(r.cards[0].meal).toEqual({ meal: 'dinner', rel: 'before', gap: 30 });
    expect(r.cards[0].text).toBe('Vitamin D');
    expect(r.cards[0].time).toBe('20:00');
  });
  it('a one-off "today" meal reminder becomes a daily one (it follows each day\'s meal)', async () => {
    const r = await chat('pill after dinner', {
      reminders: [{ label: 'Pill', time: '', repeat: 'today', replaces: '', meal: 'dinner', rel: 'after', gap: 15 }],
    });
    expect(r.cards[0].repeat).toBe('daily');
    expect(r.cards[0].meal!.gap).toBe(15);
  });
  it('a clock-time reminder without a time still asks for the time', async () => {
    const r = await chat('remind me to call mom', {
      reminders: [{ label: 'Call mom', time: '', repeat: 'today', replaces: '' }],
    });
    expect(r.cards.length).toBe(0);
  });
});

describe('aiMealLink', () => {
  it('a gap the user typed wins over the AI default', () => {
    expect(
      aiMealLink(
        { label: 'Vitamin D', meal: 'lunch', rel: 'after', gap: 20 },
        '30 min after lunch vitamin d',
        1,
        S,
        NOW,
      ),
    ).toEqual({
      meal: 'lunch',
      rel: 'after',
      gap: 30,
    });
  });
  it('an odd gap snaps to the allowed ones; bad fields fall back to the words', () => {
    expect(aiMealLink({ label: 'x', meal: 'lunch', rel: 'before', gap: 40 }, '', 1, S, NOW)!.gap).toBe(45);
    expect(aiMealLink({ label: 'x', meal: 'brunch', rel: 'after' }, 'x after dinner', 1, S, NOW)).toEqual({
      meal: 'dinner',
      rel: 'after',
      gap: 20,
    });
    expect(aiMealLink({ label: 'x' }, 'x after dinner', 2, S, NOW)).toBeNull();
    expect(aiMealLink({ label: 'x' }, 'x at 5', 1, S, NOW)).toBeNull();
  });
});

describe('card title and saving', () => {
  const P: Proposal = {
    cat: 'reminder',
    text: 'Vitamin D',
    time: '13:20',
    repeat: 'daily',
    replaces: '',
    remove: false,
    day: 'today',
    status: 'pending',
    meal: { meal: 'lunch', rel: 'after', gap: 20 },
  };
  const env = { now: NOW, alertsOn: true, rand: () => 0.5 };
  it('the title names the gap and the meal', () => {
    expect(propLabel(P, NOW)).toBe('Reminder · 20 min after lunch · every day');
    expect(propLabel({ ...P, meal: undefined }, NOW)).toBe('Reminder · 1:20 pm · every day');
  });
  it('saving keeps the meal link, and re-saving without it clears it', () => {
    const a = remAdd({}, P, env);
    expect(a.toast).toBe('Reminder added, 20 min after lunch');
    const c = a.settings.reminders!.custom![0];
    expect(c).toMatchObject({ label: 'Vitamin D', time: '13:20', days: [], on: true, src: 'ai', meal: P.meal });
    const b = remAdd(a.settings, { ...P, meal: undefined, time: '09:00' }, env);
    expect(b.settings.reminders!.custom!.length).toBe(1);
    expect(b.settings.reminders!.custom![0].meal).toBeUndefined();
    expect(b.settings.reminders!.custom![0].time).toBe('09:00');
  });
  it('a "today" meal reminder is still saved as a repeating one, not a to-do', () => {
    const a = remAdd({}, { ...P, repeat: 'today' }, env);
    expect(a.settings.reminders!.custom![0].meal).toEqual(P.meal);
  });
});
