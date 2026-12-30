// Chat apply rules: "yes" never removes, the action cap, duplicate saves, the chip wording,
// and the undo batch (60 s window, a failed undo is named and not reported as "Undone").
import { describe, expect, it, vi } from 'vitest';
import { checkActions, DELETE_ACTIONS, isDeletion, MAX_ACTION_CARDS } from '../../src/lib/ai/actions';
import { addAllPending, addProposal, DELETE_HOLD_TOAST } from '../../src/lib/ai/proposals';
import { aiSuggest } from '../../src/lib/ai/suggest';
import { DEFAULT_UI, type AiWorld, type ChatMsg, type Proposal } from '../../src/lib/ai/types';
import { AI_UNDO_MS, undoAll, undoPush, UNDONE_TOAST, type UndoItem } from '../../src/lib/ai/undo';
import { getTodayKey } from '../../src/lib/time/day';

const NOW = new Date(2026, 2, 10, 10, 0);
const K = getTodayKey(NOW);
const env = { now: NOW, dayKey: K, alertsOn: true, rand: () => 0.5 };

function seed(): AiWorld {
  return {
    data: {
      [K]: [
        { id: 'e1', text: 'water 250ml', cat: 'water', time: '07:00', createdAt: 1 },
        { id: 'e2', text: 'idli 3 sambar', cat: 'food', time: '08:10', createdAt: 2 },
        { id: 'e3', text: 'iron tablet', cat: 'medicines', time: '08:30', createdAt: 3 },
      ],
    },
    settings: {
      name: 'Asha',
      profile: { wake: '06:30', bed: '22:30' },
      mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
      waterTarget: 2500,
      todos: [{ id: 't1', text: 'buy bananas', when: 'today', due: K, time: '', done: false, created: 1 }],
      reminders: { water: { on: true, mode: 'smart' }, custom: [{ id: 'r1', label: 'Vitamin C', time: '08:30', days: [], on: true }] },
    },
    ui: { ...DEFAULT_UI },
  };
}
const snap = (w: AiWorld) => JSON.stringify(w);

const P = (o: Partial<Proposal> = {}): Proposal => ({
  cat: 'food',
  text: 'tea',
  time: '09:00',
  day: 'today',
  status: 'pending',
  dayKey: K,
  ...o,
});

/** Real delete cards, made the way the chat makes them (ids checked against the world). */
function deleteCards(ids: string[]): Proposal[] {
  const w = seed();
  const idMap: Record<string, { t: 'log'; key: string; id: string }> = {};
  ids.forEach((id, i) => (idMap['L' + i] = { t: 'log', key: K, id }));
  const actions = ids.map((_, i) => ({ name: 'log_delete', args: { id: 'L' + i } }));
  return checkActions(actions, idMap as never, w, { now: NOW }).cards;
}

describe('"yes" never removes', () => {
  it('isDeletion covers every delete action and a reminder removal, and nothing else', () => {
    expect(DELETE_ACTIONS).toEqual(['log_delete', 'todo_delete', 'reminder_delete']);
    for (const a of DELETE_ACTIONS) expect(isDeletion({ cat: 'action', action: a })).toBe(true);
    expect(isDeletion({ cat: 'action', action: 'log_edit' })).toBe(false);
    expect(isDeletion({ cat: 'reminder', action: 'log_delete' })).toBe(false);
    expect(isDeletion({ cat: 'food' })).toBe(false);
  });

  it('three pending delete cards: "yes" applies none of them and says so', () => {
    const cards = deleteCards(['e1', 'e2', 'e3']);
    expect(cards.length).toBe(3);
    const w = seed();
    const before = snap(w);
    const r = addAllPending([{ proposals: cards }], w, env);
    expect(r.n).toBe(0);
    expect(r.held).toBe(3);
    expect(snap(r.world)).toBe(before);
    expect(cards.every((c) => c.status === 'pending')).toBe(true);
    expect(r.toasts).toEqual([DELETE_HOLD_TOAST]);
  });

  it('a delete card next to a food card: "yes" adds the food and keeps the delete waiting', () => {
    const del = deleteCards(['e1'])[0];
    const food = P({ text: 'chai', cat: 'food', mealTag: 'snack' });
    const r = addAllPending([{ proposals: [del, food] }], seed(), env);
    expect(r.n).toBe(1);
    expect(r.held).toBe(1);
    expect(food.status).toBe('added');
    expect(del.status).toBe('pending');
    expect(r.world.data[K].some((e) => e.id === 'e1')).toBe(true);
  });

  it('the delete card still works by its own Apply', () => {
    const del = deleteCards(['e1'])[0];
    const w = seed();
    const ap = addProposal(del, w, env);
    expect(del.status).toBe('added');
    expect(ap.world.data[K].some((e) => e.id === 'e1')).toBe(false);
  });
});

describe('action cards per reply', () => {
  it('a reply with 12 changes makes 10 cards and says the rest must be asked again', () => {
    const w = seed();
    const actions = Array.from({ length: 12 }, (_, i) => ({ name: 'set_water_goal', args: { ml: 3000 + i * 10 } }));
    const res = checkActions(actions, {}, w, { now: NOW });
    expect(MAX_ACTION_CARDS).toBe(10);
    expect(res.cards.length).toBe(10);
    expect(res.refused).toEqual(['I can make up to 10 changes in one reply. Ask me for the rest next.']);
  });
});

describe('a card is applied at most once', () => {
  it('addProposal refuses a card that is no longer pending', () => {
    const w = seed();
    const food = P({ text: 'chai' });
    const first = addProposal(food, w, env);
    expect(food.status).toBe('added');
    expect(first.world.data[K].length).toBe(4);
    const again = addProposal(food, first.world, env);
    expect(again.world).toBe(first.world);
    expect(again.world.data[K].length).toBe(4);
  });

  it('a skipped or replaced card is not added by addProposal', () => {
    for (const status of ['skipped', 'replaced', 'refused'] as const) {
      const w = seed();
      const card = P({ status });
      expect(addProposal(card, w, env).world).toBe(w);
      expect(card.status).toBe(status);
    }
  });

  it('"yes" twice adds the card once', () => {
    const card = P({ text: 'chai' });
    const h: { proposals?: Proposal[] }[] = [{ proposals: [card] }];
    const a = addAllPending(h, seed(), env);
    const b = addAllPending(h, a.world, env);
    expect(a.n).toBe(1);
    expect(b.n).toBe(0);
    expect(b.world.data[K].length).toBe(4);
  });
});

describe('the "yes" chip agrees with what "yes" applies', () => {
  const ctx = { now: NOW, planMode: false, data: {}, settings: {}, dayKey: K };
  const chipsFor = (proposals: Proposal[]) =>
    aiSuggest([{ role: 'model', text: '', proposals } as ChatMsg], ctx).map((c) => c.label);

  it('only deletes waiting: no "yes" chip, only Skip', () => {
    expect(chipsFor(deleteCards(['e1', 'e2']))).toEqual(['Skip']);
  });

  it('two food cards and one delete: "Yes, add all" (it means the two)', () => {
    expect(chipsFor([P({ text: 'a' }), P({ text: 'b' }), deleteCards(['e1'])[0]])).toEqual(['Yes, add all', 'Skip']);
  });

  it('one food card and one delete: "Yes, add it" (it means the one)', () => {
    expect(chipsFor([P({ text: 'a' }), deleteCards(['e1'])[0]])).toEqual(['Yes, add it', 'Skip']);
  });

  it('two food cards and one delete: the two are what "yes" adds', () => {
    const cards = [P({ text: 'a' }), P({ text: 'b' }), deleteCards(['e1'])[0]];
    const r = addAllPending([{ proposals: cards }], seed(), env);
    expect(r.n).toBe(2);
  });
});

describe('undo', () => {
  it('the undo window is 60 seconds', () => {
    expect(AI_UNDO_MS).toBe(60000);
  });

  it('every undo ran: "Undone", every card is undone, nothing is left', () => {
    const w = seed();
    const card = checkActions(
      [{ name: 'set_water_goal', args: { ml: 3000 } }],
      {},
      w,
      { now: NOW },
    ).cards[0];
    const ap = addProposal(card, w, env);
    expect(card.status).toBe('added');
    const batch = undoPush([], card, ap.undo)!.batch;
    const r = undoAll(batch, ap.world);
    expect(r.toast).toBe(UNDONE_TOAST);
    expect(r.left).toEqual([]);
    expect(card.status).toBe('undone');
    expect(snap(r.world)).toBe(snap(w));
  });

  it('an undo that throws is named, keeps its status, and stays in "left"', () => {
    const ok = P({ text: 'ok one', status: 'added' });
    const bad = P({ text: 'broken one', status: 'added', title: 'Change entry' });
    const batch: UndoItem[] = [
      { p: ok, undo: (w) => ({ ...w, ui: { ...w.ui, vibration: 'off' } }) },
      {
        p: bad,
        undo: () => {
          throw new Error('gone');
        },
      },
    ];
    const r = undoAll(batch, seed());
    expect(r.toast).toBe('Could not undo "Change entry". The rest is undone.');
    expect(ok.status).toBe('undone');
    expect(bad.status).toBe('added');
    expect(r.left.map((x) => x.p)).toEqual([bad]);
    expect(r.world.ui.vibration).toBe('off');
  });

  it('an undo that finds nothing to put back (same world) counts as failed, not "Undone"', () => {
    const card = P({ text: 'gone entry', status: 'added' });
    const r = undoAll([{ p: card, undo: (w) => w }], seed());
    expect(r.toast).toBe('Could not undo "gone entry".');
    expect(r.toast).not.toBe(UNDONE_TOAST);
    expect(card.status).toBe('added');
    expect(r.left.length).toBe(1);
  });

  it('a second undo of the kept batch cannot run the closures again', () => {
    const undo = vi.fn((w: AiWorld) => ({ ...w }));
    const card = P({ status: 'added' });
    const first = undoAll([{ p: card, undo }], seed());
    expect(undo).toHaveBeenCalledTimes(1);
    expect(first.toast).toBe(UNDONE_TOAST);
    // the caller keeps only `left` (empty after a full undo): nothing runs again
    const second = undoAll(first.left, first.world);
    expect(second.toast).toBeNull();
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('an empty batch has no toast', () => {
    expect(undoAll([], seed())).toEqual({ world: expect.anything(), toast: null, left: [] });
  });
});
