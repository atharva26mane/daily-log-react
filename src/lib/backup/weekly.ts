// Weekly backup on the phone (ask E #9; the owner chose the phone over Google Drive).
// Once a week the app saves the same file as "Export backup file" to Downloads/Daily Log Next on the phone,
// keeps the newest 4 and lists them in Settings > Backup to restore (restore merges, like Import).
export const WEEKLY_KEEP = 4;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const WEEKLY_PREFIX = 'daily-log-weekly-';

export interface BackupInfo {
  name: string;
  /** when the file was saved, ms */
  at: number;
  size?: number;
}

export function weeklyName(dayKey: string): string {
  return WEEKLY_PREFIX + dayKey + '.json';
}

export function isWeeklyName(n: string): boolean {
  return /^daily-log-weekly-\d{4}-\d{2}-\d{2}\.json$/.test(n);
}

/** Newest first, only weekly backup files. */
export function sortBackups(list: readonly BackupInfo[]): BackupInfo[] {
  return list.filter((b) => b && isWeeklyName(b.name)).sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

/** A backup is due when there is none yet, or the newest is 7 days old or more. Nothing to save, nothing due. */
export function backupDue(list: readonly BackupInfo[], nowMs: number, hasData: boolean): boolean {
  if (!hasData) return false;
  const top = sortBackups(list)[0];
  return !top || nowMs - top.at >= WEEK_MS;
}

/** Files past the newest 4, to remove. */
export function toPrune(list: readonly BackupInfo[], keep: number = WEEKLY_KEEP): string[] {
  return sortBackups(list)
    .slice(keep)
    .map((b) => b.name);
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Sun 13 Dec 2026" for the list in Settings > Backup. */
export function backupLabel(b: BackupInfo): string {
  const d = new Date(b.at);
  return DAY[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
}

/** "12 KB" */
export function backupSize(bytes: number | undefined): string {
  if (!bytes || bytes < 0) return '';
  if (bytes < 1024) return bytes + ' bytes';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export const WEEKLY_TEXTS = {
  title: 'Weekly backups on this phone',
  about: 'Once a week the app saves a backup file in Downloads, in the Daily Log Next folder. The newest 4 are kept.',
  none: 'No weekly backup yet. The first one is saved now and then once a week.',
  now: 'Back up now',
  saved: 'Backup saved on this phone',
  failed: 'Could not save the backup on this phone',
  restoreFailed: 'Could not read that backup',
} as const;
