// Shapes of the stored data. Field names and meanings match the old app exactly (DATA.md 1.2, 1.3).
import type { DayKey, HHMM } from '../time/day';

export interface Entry {
  id: string;
  text: string;
  cat: string;
  time: HHMM;
  createdAt: number;
  bottle?: true;
  /** Water added during an open bottle that the person kept apart from it (not counted in the bottle). */
  apart?: true;
  signal?: true;
  [extra: string]: unknown;
}

/** day key -> entries (not stored sorted). */
export type AllData = Record<DayKey, Entry[]>;

export interface Todo {
  id: string;
  text: string;
  when: 'today' | 'tomorrow' | 'week' | '2weeks' | 'month' | 'daily' | string;
  due: DayKey;
  time: HHMM | '';
  done: boolean;
  created: number;
  doneAt?: number;
  daily?: string;
}

export interface CustomCategory {
  id: string;
  name: string;
  color: string;
  keywords: string[];
}

export interface CustomReminder {
  id: string;
  label: string;
  time: HHMM;
  days: number[];
  on: boolean;
  src?: 'ai';
  /** Linked to a meal: fires `gap` min after or before it each day (src/lib/reminders/meal.ts). */
  meal?: { meal: 'breakfast' | 'lunch' | 'dinner'; rel: 'before' | 'after'; gap: number };
  /** Its own alert style (Settings > Alerts); none = the Reminders choice. */
  alert?: 'call' | 'normal';
}

export interface PlanStep {
  id: string;
  text: string;
  due: DayKey | '';
  done: boolean;
  todoId?: string;
}

export interface Plan {
  id: string;
  title: string;
  why: string;
  how: string;
  due: DayKey | '';
  steps: PlanStep[];
  created: number;
  doneAt: number;
}

export interface Wp2Signal {
  kind: string;
  v: number;
  at: number;
}

/**
 * The SETTINGS object (daily_log_settings_v1). It is synced whole to Supabase user_data.settings.
 * Unknown fields must be kept as they are (index signature) so nothing is lost in a round trip.
 */
export interface Settings {
  name?: string;
  waterTarget?: number;
  onboarded?: 'done' | 'skipped' | 'existing';
  profile?: {
    goals?: string[];
    age?: number | string;
    height?: number | string;
    weight?: number | string;
    activity?: string;
    wake?: HHMM;
    bed?: HHMM;
    extra?: string;
  };
  mealTimes?: { breakfast?: HHMM; lunch?: HHMM; dinner?: HHMM };
  catNames?: Record<string, string>;
  catHidden?: string[];
  catCustom?: CustomCategory[];
  waterSizes?: { glass?: number; cup?: number; katori?: number };
  bottle?: { size: number };
  bottleOpen?: {
    start: number;
    size: number;
    by?: number;
    byAuto?: boolean;
    done?: number;
    mix?: 'in' | 'apart';
  } | null;
  bottleLast?: { key: DayKey; ids: string[]; ml: number; n: number; at: number } | null;
  quickMl?: number[];
  reminders?: { water?: { on: boolean; mode: string }; custom?: CustomReminder[] };
  /** Settings > Alerts: Call-like or Normal per kind (missing = Call-like). */
  alerts?: Partial<Record<'water' | 'bottle' | 'reminder' | 'todo', 'call' | 'normal'>>;
  /** How long a call-like alert vibrates, in seconds (30, 60, 120; 0 = until tapped). Missing = 120. */
  callSecs?: number;
  /** All reminders you had were switched to Call-like once, after the update. */
  alertsMigrated?: boolean;
  /** The one-time "allow full screen alerts" question was shown. */
  fullScreenAsked?: boolean;
  /** Settings > Alerts > Quiet for today: on for this 4 AM day only; which kinds it covers ('all' by default). */
  quietToday?: { day: string; kinds: 'all' | ('water' | 'bottle' | 'reminder' | 'todo')[] };
  todos?: Todo[];
  todoDaily?: { id: string; text: string; time: HHMM | '' }[];
  doneLog?: Record<DayKey, string[]>;
  plans?: Plan[];
  aiNotes?: string[];
  aiTone?: 'calm' | 'coach' | 'short';
  aiLook?: 'dark' | 'light';
  aiStarters?: boolean;
  aiSpeak?: boolean;
  aiAutoWater?: boolean;
  checkinCards?: boolean;
  checkinSlots?: Partial<Record<'wake' | 'breakfast' | 'lunch' | 'dinner' | 'sleep', boolean>>;
  checkins?: Record<DayKey, Record<string, { at: number; [k: string]: unknown }>>;
  waterPlan?: Record<string, unknown>;
  wp2?: { on?: boolean; sig?: Wp2Signal[]; ci?: Record<DayKey, Record<string, unknown>> };
  badges?: {
    first?: { on: DayKey };
    streak7?: { on: DayKey };
    comeback?: { on: DayKey; n: number };
  };
  weather?: { on: boolean };
  /** Customise Home: card order and hidden cards (src/lib/home/layout.ts). */
  homeLayout?: { order?: string[]; hidden?: string[] };
  /** The + sheet's tiles: order and the ones in the grid (src/lib/plus/tiles.ts). */
  plusTiles?: { order?: string[]; shown?: string[] };
  [extra: string]: unknown;
}

export interface AuthCache {
  uid: string;
  email: string;
  name: string;
  status: 'pending' | 'approved' | 'blocked' | string;
  ai: boolean;
  admin: boolean;
}

export interface LockState {
  on: boolean;
  salt: string;
  hash: string;
  iter: number;
  bio?: boolean;
  fails?: number;
  lockUntil?: number;
  level?: number;
}
