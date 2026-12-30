// Shapes used by the chat and the AI actions (old `chatHistory` items and their `proposals`).
import type { DayKey, HHMM } from '../time/day';
import type { AllData, Settings } from '../storage/types';
import type { DesignName, WorldId } from '../settings/look';

/** Display settings that live on this phone (old UI_SET). The screen layer reads/writes the real places. */
export interface UiPrefs {
  theme: WorldId;
  /** The look of the app: the living worlds, or the design before them. */
  design: DesignName;
  text_size: 'normal' | 'large' | 'xlarge';
  vibration: 'on' | 'off';
  copy_button: 'on' | 'off';
  water_sound: 'on' | 'off';
}
export type UiKey = keyof UiPrefs;

export const DEFAULT_UI: UiPrefs = {
  theme: 'forest',
  design: 'new',
  text_size: 'normal',
  vibration: 'on',
  copy_button: 'on',
  water_sound: 'off',
};

/** Everything an AI action may read or change. Actions return a new world; they never change this one. */
export interface AiWorld {
  data: AllData;
  settings: Settings;
  ui: UiPrefs;
}

/** A clean plan (old __planClean output). */
export interface CleanPlan {
  title: string;
  why: string;
  how: string;
  due: DayKey | '';
  replaces: string;
  steps: { id: string; text: string; due: DayKey | ''; done: boolean; todoId?: string }[];
}

export type ProposalStatus = 'pending' | 'added' | 'skipped' | 'undone' | 'refused' | 'replaced';

/** One card in the chat. `cat` is a category id, or 'todo' | 'reminder' | 'plan' | 'action'. */
export interface Proposal {
  cat: string;
  text: string;
  time: HHMM | '';
  day: 'today' | 'yesterday';
  status: ProposalStatus;
  id?: string;
  /** The app day the card was made on: it is saved to that day and expires on any other. */
  dayKey?: DayKey;
  // to-do
  when?: string;
  due?: DayKey;
  // reminder
  repeat?: string;
  replaces?: string;
  remove?: boolean;
  once?: boolean;
  /** Linked to a meal ("after lunch"): fires a gap after or before it; `time` is then the usual-based time. */
  meal?: { meal: 'breakfast' | 'lunch' | 'dinner'; rel: 'before' | 'after'; gap: number };
  /** Habit-spotting offer key (old __remSkip). */
  suggest?: string;
  // food and drinks (Ask G)
  /** Food card: the meal it is, from the user's words first, else their meal times. */
  mealTag?: 'breakfast' | 'lunch' | 'snack' | 'dinner';
  /** Caffeine drink card: the drink's own words ("adrak chai"), its caffeine id and cups (1 unless said). */
  drink?: string;
  caf?: string;
  cups?: number;
  /** The time was a guess ("at 4" taken as 4 pm). */
  guess?: boolean;
  /** The saved entry of an added card, so a correction can change it (with undo). */
  entryId?: string;
  entryKey?: DayKey;
  // plan
  plan?: CleanPlan;
  // action
  action?: string;
  args?: ActionArgs;
  title?: string;
}

export interface ChatMsg {
  role: 'user' | 'model';
  text: string;
  /** Answered here, not by the AI: never sent to the AI as history. */
  local?: boolean;
  /** When it was said (ms). */
  at?: number;
  proposals?: Proposal[];
  debug?: string;
  open?: string;
  /** A counter to offer under the line: `id` opens one there is, `words` starts a new one in Ask AI. */
  count?: { id?: string; words?: string };
  noted?: string[];
}

/** What an action id points to (old aiIdMap values). */
export type IdRef = { t: 'rem'; id: string } | { t: 'todo'; id: string } | { t: 'log'; key: DayKey; id: string };

export interface ActionArgs {
  [k: string]: unknown;
  ref?: IdRef;
}

/** Outside facts and helpers an action may need. All optional except `now`. */
export interface AiEnv {
  now: Date;
  /** Day keys that can be changed (old window.__p5.canEdit). Default: the 30-day rule. */
  canEdit?: (key: DayKey) => boolean;
  /**
   * Save a body signal (old window.__wp2ui.setSignal, owned by the water plan area). Returns new settings.
   * When missing, signal_save says "Body signals are not available right now."
   */
  setSignal?: (settings: Settings, kind: string, level: number, nowMs: number) => Settings;
  rand?: () => number;
}
