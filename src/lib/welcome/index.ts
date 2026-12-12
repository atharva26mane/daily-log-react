// Morning welcome (old repo PR #11 "Phase 3 Part A morning welcome logic"). Logic only, no screen.
// `welcome` is the store-bound API the screen calls; it is the old `window.__welcome` (welcomeShouldShow,
// welcomeCardShouldShow, welcomeDefaults, welcomeSave, welcomeSkip, welcomeSummaryLine, welcomeRecord,
// welcomeMessage, welcomeMessageAsync, planWake, core). See README.md in this folder.
import { store } from '../storage/store';
import { getTodayKey, type DayKey } from '../time/day';
import * as core from './core';
import type { SleepRecord, WelcomeDefaults } from './core';
import {
  askAiLine,
  keepMessage,
  keptMessage,
  welcomeCardShouldShow,
  welcomeDefaults,
  welcomeMessage,
  welcomePlanWake,
  welcomeRecord,
  welcomeSave,
  welcomeShouldShow,
  welcomeSkip,
  welcomeSummaryLine,
  type WelcomeAi,
  type WelcomeAnswer,
} from './state';

export * from './core';
export * from './state';
export * from './gate';

export type WelcomeSaved = { ok: true; record: SleepRecord } | { ok: false; err: string };

/** Full screen now? First open after the 4 AM rollover, until 12:00, while not answered or skipped. */
function shouldShow(now: Date = new Date()): boolean {
  return welcomeShouldShow(store.data, store.settings, now);
}
/** Home card "Log last night's sleep" now? From 12:00 until the next 4 AM, while not answered or skipped. */
function cardShouldShow(now: Date = new Date()): boolean {
  return welcomeCardShouldShow(store.data, store.settings, now);
}
/** Bedtime, wake time, hours and quality to start the screen with (today's answer, or the pre-fill guess). */
function defaults(now: Date = new Date()): WelcomeDefaults {
  return welcomeDefaults(store.data, store.settings, now);
}
/** Save { bed, wake, quality? } on today. Saves the diary and the settings. */
function save(a: WelcomeAnswer, now: Date = new Date()): WelcomeSaved {
  const r = welcomeSave(store.data, store.settings, a, now);
  if (!r.ok) return r;
  store.data = r.data;
  store.settings = r.settings;
  store.saveData();
  store.saveSettings();
  return { ok: true, record: r.record };
}
/** Skip today (no diary entry). */
function skip(now: Date = new Date()): { ok: true } {
  store.settings = welcomeSkip(store.settings, now);
  store.saveSettings();
  return { ok: true };
}
/** "Slept well · 8h · up at 7:00" for today (or `key`); '' when not answered. */
function summaryLine(key?: DayKey): string {
  return welcomeSummaryLine(store.data, store.settings, key || getTodayKey());
}
/** The sleep record of today (or `key`), or null. */
function record(key?: DayKey): SleepRecord | null {
  return welcomeRecord(store.data, store.settings, key || getTodayKey());
}
/** Today's line now, without the AI (the kept line of the day, else the fixed line). */
function message(now: Date = new Date()): string {
  const r = welcomeMessage(store.settings, now);
  if (r.settings) {
    store.settings = r.settings;
    store.saveSettings();
  }
  return r.text;
}
/**
 * Today's line. With AI on, the AI may write it from yesterday's data; the fixed list is the fallback. Asked once
 * per day: the answer is kept in settings.welcome.msg. Pass the app's AiClient (src/features/ai/world.ts aiClient).
 */
async function messageAsync(ai: WelcomeAi | null | undefined, now: Date = new Date()): Promise<string> {
  const key = getTodayKey(now);
  const kept = keptMessage(store.settings, key);
  if (kept !== null) return kept;
  const line = await askAiLine(store.data, store.settings, key, ai);
  // the settings are read again after the wait, so nothing saved meanwhile is lost
  const r = keepMessage(store.settings, key, line);
  store.settings = r.settings;
  store.saveSettings();
  return r.text;
}
/** Day minutes of the day's logged wake time for the water plan, or null for the usual time. */
function planWake(key: DayKey, bedDayMin?: number | null): number | null {
  return welcomePlanWake(store.data, store.settings, key, bedDayMin);
}

export const welcome = {
  shouldShow,
  cardShouldShow,
  defaults,
  save,
  skip,
  summaryLine,
  record,
  message,
  messageAsync,
  planWake,
  core,
};
