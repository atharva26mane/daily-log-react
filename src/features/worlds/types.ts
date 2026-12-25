// The contract every world is built on. A world never reads the store itself: useWorld() (model.ts) gives it the live
// numbers and the actions, so every world updates at once after any change, from any screen, widget or alert.
import type { HeroPart } from '../../lib/home/hero';
import type { HomeCardId } from '../../lib/home/layout';
import type { TodoRow } from '../../lib/home/p2';
import type { WorldId } from '../../lib/settings/look';

export interface WorldNextButton {
  label: string;
  /** Pass the button (for the pop); the action saves through the store. */
  run: (el: HTMLElement) => void;
}
export interface WorldNext {
  /** "Due now", "Any time today" (a to-do with no time) or "3:15 pm, in 25 min": say "Next, at" only before a digit. */
  when: string;
  what: string;
  sub: string;
  kind: 'water' | 'bottle' | 'todo' | 'other';
  /** null for a reminder (nothing to tick here). */
  primary: WorldNextButton | null;
  secondary: WorldNextButton;
}
export interface WorldEntry {
  id: string;
  /** "8:15 am" */
  time: string;
  text: string;
  cat: string;
  color: string;
}
export interface WorldDay {
  key: string;
  /** "Mon" */
  name: string;
  date: number;
  /** share of the goal, 0..1 */
  p: number;
  reached: boolean;
  today: boolean;
  future: boolean;
  label: string;
}
export type WorldWeather = 'rain' | 'storm' | 'snow' | 'fog' | 'cloud' | null;

export interface WorldModel {
  world: WorldId;
  now: Date;
  /** Real time of day: dawn, day, dusk, night. Scenery follows it. */
  part: HeroPart;
  /** Real weather (Settings > Weather sky), null when that is off or clear. */
  weather: WorldWeather;
  greeting: string;
  /** '' when no name is saved. */
  name: string;
  /** "Thursday 24 December" */
  date: string;
  proverb: string;
  /** Updates bell: unseen things. */
  bell: number;
  water: {
    ml: number;
    /** Never 0. Differs per person and day. */
    goal: number;
    left: number;
    /** 0..1, never above 1 (ml itself may pass the goal). */
    f: number;
    reached: boolean;
    /** "1,250" */
    text: string;
    goalText: string;
    /** "1,250 ml to go" / "Goal reached" */
    leftText: string;
    /** the last water added today can be taken back */
    canUndo: boolean;
  };
  /** null = nothing left today ("All set"). */
  next: WorldNext | null;
  /** Today's open to-dos, late ones first, then those done today. Empty list = none. */
  todos: { rows: TodoRow[]; seeAll: string };
  /** Today's entries, oldest first: the newest MAX_ENTRIES of them; `earlier` counts the ones left out. */
  day: { rows: WorldEntry[]; earlier: number };
  /** Monday to Sunday of this week. */
  week: WorldDay[];
  /** Customise Home: false = the person hid this card. */
  show: (id: HomeCardId) => boolean;
}

export interface WorldActions {
  addWater: (ml: number) => void;
  /** Takes back the last water added today (with the app's own Undo bar). */
  undoWater: () => void;
  tickTodo: (id: string, el: HTMLElement | null) => void;
  editTodo: (id: string) => void;
  openTodos: () => void;
  editEntry: (id: string) => void;
  /** Today in History (all entries). */
  openToday: () => void;
  openDay: (key: string) => void;
  openWater: () => void;
  /** Send a typed line to Talk to AI; empty text opens it. */
  say: (text: string) => void;
  /** Talk to AI, listening. */
  speak: () => void;
  openUpdates: () => void;
}

export interface WorldProps {
  m: WorldModel;
  a: WorldActions;
}
export const WATER_STEPS = [100, 200, 250, 500] as const;
export const MAX_ENTRIES = 8;
