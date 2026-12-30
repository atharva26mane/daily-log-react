// Backup file (Settings > Backup), 100% the same format as the old app (exportJson / importJsonFile).
// Export: { version: 1, exportedAt: ISO, data: <daily_log_data_v1> }, pretty-printed with 2 spaces.
// Import: merges day by day, never deletes days that are not in the file.
// Extra: your own categories and counters travel next to `data` as `catCustom`, `counters` and `countLog`
// (the old app ignores them).
import { sanitizeSettings } from '../storage/sanitize';
import { store } from '../storage/store';
import type { AllData, CustomCategory, Entry, Settings } from '../storage/types';
import { countLog, counters, type Counter, type Tap } from '../track/counters';
import type { DayKey } from '../time/day';

export interface BackupFile {
  version: 1;
  exportedAt: string;
  data: AllData;
  catCustom?: CustomCategory[];
  counters?: Counter[];
  countLog?: Record<DayKey, Tap[]>;
}

const EXTRAS = ['catCustom', 'counters', 'countLog'] as const;

export function buildBackup(data: AllData, now: Date = new Date(), settings: Settings = store.settings): string {
  const s = sanitizeSettings(settings);
  const extra: Pick<BackupFile, (typeof EXTRAS)[number]> = {};
  if (s.catCustom?.length) extra.catCustom = s.catCustom;
  if (counters(s).length) {
    extra.counters = counters(s);
    extra.countLog = countLog(s);
  }
  return JSON.stringify({ version: 1, exportedAt: now.toISOString(), data, ...extra }, null, 2);
}

/**
 * The settings with the backup's own categories and counters added (by id; yours stay). Same object when
 * nothing is new.
 */
export function restoreCategories(settings: Settings, imported: Record<string, unknown>): Settings {
  const saved = sanitizeSettings({ catCustom: (imported as { catCustom?: unknown }).catCustom }).catCustom || [];
  const have = settings.catCustom || [];
  const ids = new Set(have.map((c) => c.id));
  const add = saved.filter((c) => typeof c.id === 'string' && !ids.has(c.id));
  return restoreCounters(add.length ? { ...settings, catCustom: have.concat(add) } : settings, imported);
}

/** Counters that are missing come back, and every tap of the file that is not here yet. */
function restoreCounters(settings: Settings, imported: Record<string, unknown>): Settings {
  const file = imported as { counters?: unknown; countLog?: unknown };
  const saved = sanitizeSettings({ counters: file.counters, countLog: file.countLog });
  const have = counters(settings);
  const ids = new Set(have.map((c) => c.id));
  const add = counters(saved).filter((c) => !ids.has(c.id));
  const all = new Set([...ids, ...add.map((c) => c.id)]);
  const log = { ...countLog(settings) };
  let taps = false;
  for (const [day, list] of Object.entries(countLog(saved))) {
    const seen = new Set((log[day] || []).map((t) => t.i));
    const more = list.filter((t) => all.has(t.c) && !seen.has(t.i));
    if (!more.length) continue;
    log[day] = (log[day] || []).concat(more);
    taps = true;
  }
  if (!add.length && !taps) return settings;
  return { ...settings, counters: have.concat(add), countLog: log };
}

export function backupFileName(todayKey: string): string {
  return `daily-log-backup-${todayKey}.json`;
}

export class BackupReadError extends Error {}

/** Step 1-2 of import: read the file text and return the day map (or throw BackupReadError). */
export function readBackup(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupReadError('Invalid JSON');
  }
  const p = parsed as ({ data?: unknown } & Record<string, unknown>) | null;
  const imported = p && p.data && typeof p.data === 'object' ? p.data : parsed;
  if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new BackupReadError('Invalid format');
  // hidden from Object.keys, so the day count and the merge only see days
  if (imported !== parsed)
    EXTRAS.forEach((k) => {
      if (p?.[k]) Object.defineProperty(imported, k, { value: p[k] });
    });
  return imported as Record<string, unknown>;
}

/** Old confirm text, shown before merging. */
export function importConfirmText(imported: Record<string, unknown>): string {
  return `Import ${Object.keys(imported).length} day(s)? Matching dates will be merged without deleting other saved days.`;
}

/**
 * Step 4-6: merge into `data` (mutates and returns it). `categoryIds` = the current category ids
 * (hidden ones included; custom ones only if they exist now). Unknown categories become "notes".
 */
export function mergeBackup(
  data: AllData,
  imported: Record<string, unknown>,
  categoryIds: readonly string[],
  now: () => number = Date.now,
  rand: () => number = Math.random,
): AllData {
  for (const [key, items] of Object.entries(imported)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(items)) continue;
    const existing = data[key] || [];
    const seenIds = new Set(existing.map((e) => e.id));
    const merged: Entry[] = [...existing];
    for (const item of items as Array<Partial<Entry> | null>) {
      if (!item || typeof item.text !== 'string') continue;
      const id = item.id || `${now()}-${rand().toString(36).slice(2, 7)}`;
      if (!seenIds.has(id)) {
        merged.push({
          ...item,
          id,
          text: item.text,
          cat: categoryIds.includes(item.cat as string) ? (item.cat as string) : 'notes',
          time: typeof item.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : '00:00',
          createdAt: item.createdAt || now(),
        });
        seenIds.add(id);
      }
    }
    data[key] = merged;
  }
  return data;
}

// ---------- Backup sheet (old ~5719-5745) ----------

export function storageStatusText(kept: boolean): string {
  return kept
    ? 'Storage protection: ON (the browser will not auto-delete your data).'
    : 'Storage protection: not guaranteed. Add this app to your home screen and keep exporting backups.';
}

export const BACKUP_TEXTS = {
  downloaded: 'Backup downloaded',
  imported: 'Backup imported!',
  badFile: 'Could not read this file. Please select a valid Daily Log JSON backup.',
} as const;
