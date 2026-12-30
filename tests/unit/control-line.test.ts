import { describe, expect, it } from 'vitest';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { controlDraft } from '../../src/lib/ai/counterMaker';
import type { AiWorld, ChatMsg } from '../../src/lib/ai/types';

describe('a wish to control a habit', () => {
  it.each([
    ['"I want to control my urge"', 'Urge control'],
    ['"I want to control my urge', 'Urge control'],
    ['I want to control myself looking at girls', 'Urge control'],
    ['I want to control over my urge of masterbating', 'Urge control'],
    ['I want to control myself', 'Urge control'],
    ['I want to stop watching porn', 'Urge control'],
    ['I want to quit smoking', 'Smoking'],
    ['help me stop scrolling reels', 'Reels'],
    ['I want to control my anger', 'Anger'],
    ['cutting my nails is fine, I want to stop biting my nails', 'Nail biting'],
    ['cigarette chhodna hai', 'Smoking'],
  ])('%s', (t, name) => expect(controlDraft(t)?.name).toBe(name));

  it.each([
    'remind me to stop smoking at 9pm',
    'I want to control my weight',
    'I want to control my blood pressure',
    'I want to quit smoking, make a plan',
    'stop my 9pm reminder',
    'I need to stop at the shop',
    'drank 2 cups chai',
    'smoked 2 cigarettes',
    'walked 20 min',
    'I want to drink more water',
  ])('is left to the rest of the chat: %s', (t) => expect(controlDraft(t)).toBeNull());

  const run = async (settings: object, line: string) => {
    let calls = 0;
    const client = { hasAi: () => (calls++, true), generate: () => Promise.reject(new Error('called')) };
    const h: ChatMsg[] = [];
    const w = { data: {}, settings } as unknown as AiWorld;
    const r = await sendChat(line, h, w, { client, now: new Date(), dayKey: '2026-12-30' } as unknown as ChatDeps);
    return { h, r, w, calls };
  };
  it('answers without the AI, saves nothing and offers the counter', async () => {
    const { h, r, w, calls } = await run({}, 'I want to control my urge');
    expect(calls).toBe(0);
    expect(r.world).toBe(w);
    expect(h[1].text).toMatch(/Good that you want to work on this/);
    expect(h[1].count).toEqual({ words: 'I want to control my urge' });
    expect(h.every((m) => m.local)).toBe(true);
  });
  it('opens the counter there is', async () => {
    const c = { id: 'c1', name: 'Urge control', look: 'slate', marks: [{ id: 'a', label: 'Resisted' }] };
    const { h } = await run({ counters: [c] }, 'I want to control my urge');
    expect(h[1].count).toEqual({ id: 'c1' });
  });
});
