// Customise Home (ask "Simpler screens and More tab", part 3): which Home cards show and in what order.
// Saved in the synced settings as `homeLayout` ({ order, hidden }), so it follows the user to every phone.
// The scene card always stays on top; everything below it can be hidden or moved.
import type { Settings } from '../storage/types';

export const HOME_CARDS = ['today', 'week', 'sleep', 'next', 'checkin', 'todos', 'friends'] as const;
export type HomeCardId = (typeof HOME_CARDS)[number];

export const HOME_CARD_NAMES: Record<HomeCardId, string> = {
  today: 'Today strip',
  week: 'Week strip',
  sleep: 'Sleep line',
  next: 'Next up',
  checkin: 'Check-ins',
  todos: "Today's to-dos",
  friends: 'Friends row',
};

export const HOME_CARD_SUBS: Record<HomeCardId, string> = {
  today: 'Water, to-dos and sleep at a glance',
  week: 'Monday to Sunday water rings',
  sleep: 'Last night in one line, or a card to log it',
  next: 'The next thing to do today',
  checkin: 'Shows while a check-in is open',
  todos: 'Open to-dos for today',
  friends: 'Your points this week',
};

export interface HomeLayout {
  order: HomeCardId[];
  hidden: HomeCardId[];
}

function isCard(x: unknown): x is HomeCardId {
  return typeof x === 'string' && (HOME_CARDS as readonly string[]).includes(x);
}

/** The saved layout, cleaned: known cards only, no repeats, any card missing from the order added at its default place. */
export function homeLayout(s: Settings | null | undefined): HomeLayout {
  const raw = (s && (s.homeLayout as { order?: unknown; hidden?: unknown } | undefined)) || {};
  const order: HomeCardId[] = [];
  if (Array.isArray(raw.order)) for (const x of raw.order) if (isCard(x) && !order.includes(x)) order.push(x);
  HOME_CARDS.forEach((c, i) => {
    if (order.includes(c)) return;
    // put it after the card that comes before it by default (or first)
    const prev = HOME_CARDS.slice(0, i)
      .reverse()
      .find((p) => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, c);
  });
  const hidden: HomeCardId[] = [];
  if (Array.isArray(raw.hidden)) for (const x of raw.hidden) if (isCard(x) && !hidden.includes(x)) hidden.push(x);
  return { order, hidden };
}

/** The cards Home shows, in order. */
export function shownCards(l: HomeLayout): HomeCardId[] {
  return l.order.filter((c) => !l.hidden.includes(c));
}

/** Move a card one place up (-1) or down (+1). */
export function moveCard(l: HomeLayout, id: HomeCardId, dir: -1 | 1): HomeLayout {
  const i = l.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = l.order.slice();
  [order[i], order[j]] = [order[j], order[i]];
  return { order, hidden: l.hidden.slice() };
}

/** Show or hide a card. */
export function showCard(l: HomeLayout, id: HomeCardId, on: boolean): HomeLayout {
  const hidden = l.hidden.filter((c) => c !== id);
  if (!on) hidden.push(id);
  return { order: l.order.slice(), hidden };
}

export function isDefaultLayout(l: HomeLayout): boolean {
  return !l.hidden.length && l.order.every((c, i) => c === HOME_CARDS[i]);
}
