import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { _resetChat, cancel, cardAct, chat, clearChat, HISTORY_KEY, sendChat as send } from '../../src/features/ai/chatStore';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, type AiServerResult } from '../../src/lib/ai/client';
import { addAllPending } from '../../src/lib/ai/proposals';
import { aiSuggest } from '../../src/lib/ai/suggest';
import { DEFAULT_UI, type AiWorld, type ChatMsg, type Proposal } from '../../src/lib/ai/types';
import { store } from '../../src/lib/storage/store';

const NOW = new Date('2026-12-12T10:18:00');
const world = (): AiWorld => ({ data: {}, settings: {}, ui: DEFAULT_UI });
const card = (p: Partial<Proposal> = {}): Proposal => ({
  cat: 'notes',
  text: 'x',
  time: '09:00',
  day: 'today',
  status: 'pending',
  ...p,
});
const env = { now: NOW, dayKey: '2026-12-12', alertsOn: false };
function deps(answer: unknown): ChatDeps {
  const client = new AiClient({ isOn: () => true, server: async () => ({ text: JSON.stringify(answer) }) as AiServerResult });
  return { ...env, client, viewingPastDay: false, planMode: false } as ChatDeps;
}
const texts = (w: AiWorld) => Object.values(w.data).flat().map((e) => e.text);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
  _resetChat();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('cards and days', () => {
  it('"yes" does not add a card from another day', async () => {
    const h: ChatMsg[] = [{ role: 'model', text: '', proposals: [card({ dayKey: '2026-12-11' })] }];
    const r = await sendChat('ok', h, world(), deps({}));
    expect(texts(r.world)).toEqual([]);
    expect(h[0].proposals![0].status).toBe('replaced');
  });
  it('saves to the card day, refuses view-only days, counts only added', () => {
    const h = [{ proposals: [card({ dayKey: '2026-12-11' }), card({ dayKey: '2026-01-01' })] }];
    const r = addAllPending(h, world(), env);
    expect(r.n).toBe(1);
    expect(Object.keys(r.world.data)).toEqual(['2026-12-11']);
    expect(h[0].proposals[1].status).toBe('refused');
  });
  it("the model's add_pending never applies a change card", async () => {
    const h: ChatMsg[] = [
      { role: 'model', text: '', proposals: [card({ cat: 'action', action: 'log_delete', title: 'delete' })] },
    ];
    await sendChat('hmm do the thing', h, world(), deps({ reply: 'Deleted.', action: 'add_pending', entries: [] }));
    expect(h[0].proposals![0].status).toBe('pending');
    expect(h[h.length - 1].text).toMatch(/Apply/);
  });
});

it('the answer to "how much water" keeps the time of the first line', async () => {
  const h: ChatMsg[] = [];
  await sendChat('drank water at 8:15 am', h, world(), deps({}));
  expect(h[h.length - 1].text).toMatch(/how much/i);
  await sendChat('250 ml', h, world(), deps({}));
  expect(h[h.length - 1].proposals![0]).toMatchObject({ cat: 'water', time: '08:15', dayKey: '2026-12-12' });
});

it('remember is saved even when the app asks about the time', async () => {
  const r = await sendChat(
    'please note I am vegetarian and remind me later',
    [],
    world(),
    deps({ reply: 'ok', action: 'propose', entries: [], remember: ['vegetarian'], reminders: [{ label: 'x', time: '', replaces: 5 }] }),
  );
  expect(JSON.stringify(r.world.settings)).toContain('vegetarian');
});

it('no internet does not pause the AI', async () => {
  let why = 'offline';
  const c = new AiClient({
    isOn: () => true,
    server: async () => (why ? { text: '', why } : { text: 'ok' }) as AiServerResult,
    sleep: async () => {},
  });
  for (let i = 0; i < 3; i++) await c.generate({}, 1);
  why = '';
  expect(await c.generate({}, 1)).toBe('ok');
});

it('chips: none about water or the plan on another day, no repeated text', () => {
  const c = { now: NOW, planMode: false, data: {}, settings: {}, dayKey: '2026-12-11' };
  const past = aiSuggest([], c).map((x) => x.label);
  expect(past).not.toContain('Log water 250');
  expect(past).not.toContain('How is my plan?');
  const asked = aiSuggest([{ role: 'model', text: 'How much water was it?' }], { ...c, dayKey: '2026-12-12' });
  expect(asked.filter((x) => x.text === 'water 250')).toHaveLength(1);
});

describe('the chat on the screen', () => {
  const slow = () => {
    let done: (r: AiServerResult) => void = () => {};
    vi.spyOn(cloud, 'aiOn').mockReturnValue(true);
    vi.spyOn(cloud, 'aiServer').mockImplementation(() => new Promise<AiServerResult>((r) => (done = r)));
    return () => done({ text: JSON.stringify({ reply: 'late', action: 'none', entries: [] }) } as AiServerResult);
  };
  it('cancel drops the late answer; a busy send waits; clear works while thinking', async () => {
    const answer = slow();
    const p = send('how are my streaks doing?');
    await send('had 2 idli');
    expect(chat.waiting).toEqual(['had 2 idli']);
    expect(cancel()).toBe(true);
    answer();
    await p;
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.history.map((m) => m.text)).not.toContain('late');
    expect(chat.history.map((m) => m.text)).toContain('had 2 idli');
    void send('what about my sleep lately?');
    clearChat();
    expect(chat.history).toEqual([]);
    expect(chat.busy).toBe(false);
  });
  it('the history is kept on the phone and comes back', async () => {
    await send('had 2 idli');
    expect(localStorage.getItem(HISTORY_KEY)).toContain('had 2 idli');
    _resetChat();
    expect(chat.history[0]).toMatchObject({ role: 'user', text: 'had 2 idli', at: NOW.getTime() });
    cardAct(1, 'add', 0);
    expect(Object.values(store.data).flat().length).toBeGreaterThan(0);
  });
});

it('a reminder card that changes nothing is not shown as added', () => {
  const h = [{ proposals: [card({ cat: 'reminder', text: 'nope', remove: true, replaces: 'nope' })] }];
  expect(addAllPending(h, world(), env).n).toBe(0);
  expect(h[0].proposals[0].status).toBe('refused');
});
