// Ports tests/tone-tests.js (logic parts): the tone only changes the last prompt line and the greeting.
import { describe, expect, it } from 'vitest';
import { categoryState } from '../../src/lib/categories/categories';
import type { Settings } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';
import { AI_ACTIONS, checkActions } from '../../src/lib/ai/actions';
import { sendChat } from '../../src/lib/ai/chat';
import { checkChatOut } from '../../src/lib/ai/check';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { localCommand } from '../../src/lib/ai/command';
import { fixTypos, localParse } from '../../src/lib/ai/local';
import { buildChatSystem, chatNeeds } from '../../src/lib/ai/prompt';
import { AI_TONES, aiGreet, emptyChatHint, toneOf, toneOnLoad } from '../../src/lib/ai/tone';
import { DEFAULT_UI, type AiWorld, type ChatMsg } from '../../src/lib/ai/types';

const NOW = new Date(2026, 2, 10, 10, 0);
const K = getTodayKey(NOW);
const TONES = ['calm', 'coach', 'short'] as const;
const world = (s: Settings): AiWorld => ({
  data: { [K]: [{ id: 'e1', text: 'water 250ml', cat: 'water', time: '07:00', createdAt: 1 }] },
  settings: { profile: { wake: '06:30', bed: '22:30' }, ...s },
  ui: { ...DEFAULT_UI },
});

describe('toneOf', () => {
  it('missing, unknown, null and __proto__ fall back to calm', () => {
    expect(toneOf({})).toBe('calm');
    expect(toneOf({ aiTone: 'pirate' as never })).toBe('calm');
    expect(toneOf({ aiTone: null as never })).toBe('calm');
    expect(toneOf({ aiTone: '__proto__' as never })).toBe('calm');
    expect(toneOf(null)).toBe('calm');
    expect(toneOf({ aiTone: 'coach' })).toBe('coach');
    expect(Object.keys(AI_TONES).join()).toBe('calm,coach,short');
  });
  it('OLD-BUG: the AI page puts the tone back to calm on load', () => {
    expect(toneOnLoad({ aiTone: 'coach' }).aiTone).toBe('calm');
    const s: Settings = { aiTone: 'calm' };
    expect(toneOnLoad(s)).toBe(s);
  });
});

describe('the same results in every tone', () => {
  const SENT = [
    'water 250',
    '2 glass water',
    'idli 3 sambar',
    'took vitamin',
    'water',
    'change my water goal to 3000',
    'set wake time 6:30',
    'turn on dynamic water plan',
    'delete my last water entry',
    'slept 7 hours',
    'remind me to call mom at 6pm',
  ];
  const ACTS = [
    [{ name: 'set_water_goal', args: { ml: 3000 } }],
    [{ name: 'set_water_goal', args: { ml: 99999 } }],
    [{ name: 'format_disk', args: {} }],
    [{ name: 'setting_set', args: { key: 'theme', value: 'volcano' } }],
    [{ name: 'log_delete', args: { id: 'nope' } }],
    [{ name: 'water_plan', args: { on: true } }],
  ];
  const OUTS = [
    {
      reply: 'ok',
      action: 'propose',
      entries: [{ text: 'water 250ml', category: 'water', time: '08:00', day: 'today' }],
      todos: [],
      reminders: [],
    },
    { reply: 'ok', action: 'propose', entries: 'oops', todos: [], reminders: [] },
    {
      reply: 'ok',
      action: 'propose',
      entries: [{ text: 'x', category: 'nonsense', time: '08:00', day: 'today' }],
      todos: [],
      reminders: [],
    },
  ];
  const strip = (o: unknown) => JSON.parse(JSON.stringify(o, (_k, v) => (typeof v === 'function' ? 'fn' : v)));
  const res = (t: string) => {
    const w = world({ aiTone: t as Settings['aiTone'] });
    const st = categoryState(w.settings);
    const env = { now: NOW };
    const h: ChatMsg[] = [{ role: 'user', text: 'change my wake time' }];
    return JSON.stringify({
      parse: SENT.map((s) => strip(localParse(fixTypos(s), { st, settings: w.settings, now: NOW }))),
      cmd: SENT.map((s) => strip(localCommand(s, w, env))),
      acts: ACTS.map((a) => strip(checkActions(JSON.parse(JSON.stringify(a)), {}, w, env))),
      out: OUTS.map((o, i) =>
        strip(checkChatOut(JSON.parse(JSON.stringify(o)), SENT[i] || 'water 250', st, w.settings)),
      ),
      names: Object.keys(AI_ACTIONS).join(),
      needs: chatNeeds(h, false),
    });
  };
  it('parser, commands, action checks and answer check are identical', () => {
    const calm = res('calm');
    expect(res('coach')).toBe(calm);
    expect(res('short')).toBe(calm);
    const c = JSON.parse(calm);
    expect(c.acts.some((a: { refused: string[] }) => a.refused.length)).toBe(true);
    expect(c.parse.some((p: { sure: boolean }) => p.sure)).toBe(true);
  });
  it('system prompt: only the last (tone) line differs', () => {
    const ctx = { now: NOW, dayKey: K, viewingPastDay: false, planMode: false };
    const p = Object.fromEntries(
      TONES.map((t) => [
        t,
        buildChatSystem(
          chatNeeds([{ role: 'user', text: 'change my wake time' }], false),
          world({ aiTone: t }),
          ctx,
        ).text.split('\n'),
      ]),
    );
    const same = (a: string[], b: string[]) => a.length === b.length && a.slice(0, -1).every((l, i) => l === b[i]);
    expect(same(p.calm, p.coach) && same(p.calm, p.short)).toBe(true);
    const last = TONES.map((t) => p[t][p[t].length - 1]);
    last.forEach((l) => {
      expect(l).toMatch(/^TONE:/);
      expect(l).toMatch(/never changes which actions/);
    });
    expect(new Set(last).size).toBe(3);
  });
  it('server request: schema, settings and history identical; same cards', async () => {
    const out: Record<string, { gen: string; contents: string; sys: string[]; cards: string }> = {};
    for (const t of TONES) {
      let body: {
        generationConfig: unknown;
        contents: unknown;
        systemInstruction: { parts: { text: string }[] };
      } | null = null;
      const client = new AiClient({
        isOn: () => true,
        server: async (b) => {
          body = b as typeof body;
          return {
            text: JSON.stringify({
              reply: 'ok',
              action: 'propose',
              entries: [{ text: 'poha', category: 'food', time: '08:00', day: 'today' }],
              todos: [],
              reminders: [],
            }),
          } as AiServerResult;
        },
      });
      const h: ChatMsg[] = [];
      await sendChat('had a long walk this morning and then felt great', h, world({ aiTone: t }), {
        client,
        now: NOW,
        dayKey: K,
        alertsOn: true,
        viewingPastDay: false,
        planMode: false,
      });
      const b = body!;
      out[t] = {
        gen: JSON.stringify(b.generationConfig),
        contents: JSON.stringify(b.contents),
        sys: b.systemInstruction.parts[0].text.split('\n'),
        cards: JSON.stringify((h[h.length - 1].proposals || []).map((p) => [p.cat, p.text, p.time, p.status])),
      };
    }
    expect(out.coach.gen).toBe(out.calm.gen);
    expect(out.short.gen).toBe(out.calm.gen);
    expect(out.coach.contents).toBe(out.calm.contents);
    expect(out.calm.sys.slice(0, -1)).toEqual(out.coach.sys.slice(0, -1));
    expect(out.calm.sys.slice(0, -1)).toEqual(out.short.sys.slice(0, -1));
    expect(out.coach.cards).toBe(out.calm.cards);
    expect(out.calm.cards).not.toBe('[]');
  });
});

describe('greeting', () => {
  it('differs per style; Calm keeps the original text', () => {
    const g = TONES.map((t) => emptyChatHint({ aiTone: t }, false));
    expect(new Set(g).size).toBe(3);
    expect(g[0]).toMatch(/^Hi! Tell me what you did today/);
    expect(aiGreet({ aiTone: 'short' })).toBe('Tell me what you did today.');
    expect(emptyChatHint({}, true)).toMatch(/^Plan mode is on\./);
  });
});
