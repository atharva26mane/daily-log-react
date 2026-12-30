// Follow-up to the chat safety pass: a "yes" that holds back delete cards says so, a water reminder change
// keeps its amount in the text, day words the log cannot hold are refused, and a fenced JSON answer is read.
import { describe, expect, it } from 'vitest';
import { DAY_REFUSAL_MSG, dayRefusal, sendChat, unfence, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { DEFAULT_UI, type AiWorld, type ChatMsg, type Proposal } from '../../src/lib/ai/types';
import { getTodayKey } from '../../src/lib/time/day';
import type { AllData, Settings } from '../../src/lib/storage/types';

const NOW = new Date(2026, 2, 10, 10, 0);
const TODAY = getTodayKey(NOW);

function fakeClient(answer: string | null) {
  const calls: unknown[] = [];
  const client = new AiClient({
    isOn: () => true,
    server: async (body) => {
      calls.push(body);
      return (answer == null ? { why: 'busy', detail: 'x' } : { text: answer, provider: 'groq', model: 'mock' }) as AiServerResult;
    },
    sleep: async () => {},
  });
  return { client, calls };
}

const world = (settings: Settings = {}, data: AllData = {}): AiWorld => ({ data, settings, ui: { ...DEFAULT_UI } });

function deps(client: AiClient): ChatDeps {
  return { client, now: NOW, dayKey: TODAY, alertsOn: true, viewingPastDay: false, planMode: false, rand: () => 0.5 };
}

const pendingDelete = (text: string): Proposal => ({
  cat: 'action',
  action: 'log_delete',
  text,
  time: '',
  day: 'today',
  status: 'pending',
});

describe('1. delete cards are held back by "yes"', () => {
  it('"yes" with only delete cards says how many were held back and adds nothing', async () => {
    const { client, calls } = fakeClient(null);
    const h: ChatMsg[] = [{ role: 'model', text: 'Remove it?', proposals: [pendingDelete('idli')] }];
    const r = await sendChat('yes', h, world(), deps(client));
    expect(calls.length).toBe(0);
    expect(h[h.length - 1].text).toContain('1 delete card was held back');
    expect(h[0].proposals![0].status).toBe('pending');
    expect(r.world.data[TODAY] ?? []).toEqual([]);
  });
});

describe('2. "yes" reply counts held delete cards', () => {
  it('adds the other cards and counts the held deletes', async () => {
    const { client } = fakeClient(null);
    const add: Proposal = { cat: 'water', text: 'water 200ml', time: '09:00', day: 'today', status: 'pending' };
    const h: ChatMsg[] = [{ role: 'model', text: 'ok', proposals: [add, pendingDelete('idli'), pendingDelete('tea')] }];
    await sendChat('yes', h, world(), deps(client));
    expect(h[h.length - 1].text).toBe('Done. Added 1. 2 delete cards were held back. Tap Apply on the card to make that change.');
  });
});

describe('4. day words the log cannot hold', () => {
  it('refuses "2 days ago", "last Monday" and "tomorrow" without saving or calling the AI', async () => {
    for (const t of ['had idli 2 days ago', 'had idli last Monday', 'had idli tomorrow']) {
      const { client, calls } = fakeClient('{}');
      const h: ChatMsg[] = [];
      const r = await sendChat(t, h, world(), deps(client));
      expect(calls.length).toBe(0);
      expect(h[h.length - 1].text).toBe(DAY_REFUSAL_MSG);
      expect(r.world.data[TODAY] ?? []).toEqual([]);
    }
  });
  it('keeps reminders and to-dos that name a day', () => {
    expect(dayRefusal('remind me tomorrow to take my vitamin')).toBeNull();
    expect(dayRefusal('need to buy bananas tomorrow')).toBeNull();
    expect(dayRefusal('buy bananas tomorrow')).toBeNull();
  });
  it('keeps "yesterday" working', () => {
    expect(dayRefusal('had 2 idli yesterday')).toBeNull();
    expect(dayRefusal('had 2 idli today')).toBeNull();
  });
});

describe('5. fenced JSON', () => {
  it('strips a ```json fence and a plain fence', () => {
    expect(unfence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(unfence('```\n{"a":1}\n```')).toBe('{"a":1}');
    expect(unfence('{"a":1}')).toBe('{"a":1}');
  });
  it('a fenced valid answer is not rejected as "Didn\'t get that"', async () => {
    const body = JSON.stringify({ reply: 'Hello there. Okay?', action: 'none', entries: [], todos: [], reminders: [], remember: [], summary: '' });
    const { client } = fakeClient('```json\n' + body + '\n```');
    const h: ChatMsg[] = [];
    await sendChat('what is my goal', h, world(), deps(client));
    expect(h[h.length - 1].text).toBe('Hello there. Okay?');
  });
});

describe('3. water reminder change keeps the amount in the text', () => {
  it('a water reminder change reads "water 10" as its text', async () => {
    const body = JSON.stringify({
      reply: 'I will change the water reminder. Okay?',
      action: 'none',
      entries: [],
      todos: [],
      reminders: [{ label: 'Drink water 10 glasses', time: '09:00', repeat: 'daily', replaces: 'water', remove: false }],
      remember: [],
      summary: '',
    });
    const { client } = fakeClient(body);
    const h: ChatMsg[] = [];
    const w = world({ reminders: { custom: [{ id: 'r9', label: 'water', time: '09:00', days: [], on: true }] } } as Settings);
    await sendChat('change my water reminder to 10 glasses a day', h, w, deps(client));
    const cards = h.flatMap((m) => m.proposals || []);
    expect(cards.map((p) => p.text)).toEqual(['water 10']);
  });
});
