// Weekly backup on the phone (ask E #9): saved when the app opens and the newest backup is a week old,
// then only the newest 4 are kept. Settings > Backup lists them to restore. Rules: src/lib/backup/weekly.ts.
import { useSyncExternalStore } from 'react';
import { buildBackup } from '../lib/backup/backup';
import {
  backupDue,
  ownedBy,
  sortBackups,
  toPrune,
  userTag,
  visibleTo,
  weeklyName,
  type BackupInfo,
} from '../lib/backup/weekly';
import { getTodayKey } from '../lib/time/day';
import { phoneBackup, type PhoneBackupPlugin } from '../lib/native/plugins';
import { KEYS } from '../lib/storage/keys';
import { lsGet } from '../lib/storage/local';
import { store } from '../lib/storage/store';

let fake: PhoneBackupPlugin | null = null;

/** Browser tests only: an in-memory phone (KEYS.backupTest = JSON [{name, at, size, text}]). */
function testPlugin(): PhoneBackupPlugin | null {
  try {
    if (typeof navigator === 'undefined' || !navigator.webdriver) return null;
    const j = lsGet(KEYS.backupTest);
    if (!j) return null;
    if (fake) return fake;
    const files = JSON.parse(j) as (BackupInfo & { text?: string })[];
    fake = {
      async save(o) {
        const i = files.findIndex((f) => f.name === o.name);
        if (i >= 0) files.splice(i, 1);
        files.push({ name: o.name, at: Date.now(), size: o.text.length, text: o.text });
      },
      async list() {
        return { files: files.map(({ name, at, size }) => ({ name, at, size })) };
      },
      async read(o) {
        return { text: files.find((f) => f.name === o.name)?.text };
      },
      async remove(o) {
        const i = files.findIndex((f) => f.name === o.name);
        if (i >= 0) files.splice(i, 1);
      },
    };
    return fake;
  } catch {
    return null;
  }
}

/** The phone's backup folder, or null on the website (the section is hidden there). */
export function backupPlugin(): PhoneBackupPlugin | null {
  return phoneBackup() || testPlugin();
}

let cur: BackupInfo[] | null = null;
const subs = new Set<() => void>();
function set(list: BackupInfo[] | null): void {
  cur = list;
  subs.forEach((f) => f());
}
/** The weekly backups on this phone, newest first (null until read, or on the website). */
export function useBackups(): BackupInfo[] | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => cur,
    () => cur,
  );
}

async function readList(p: PhoneBackupPlugin): Promise<BackupInfo[]> {
  const r = await p.list();
  const tag = currentTag();
  return sortBackups(r.files || []).filter((b) => visibleTo(b.name, tag));
}

/** The account whose data is on this phone. */
function currentTag(): string {
  return userTag(lsGet(KEYS.uid));
}

/** Read the list again (Backup sheet opened). */
export async function refreshBackups(p: PhoneBackupPlugin | null = backupPlugin()): Promise<void> {
  if (!p) return set(null);
  try {
    set(await readList(p));
  } catch {
    set([]);
  }
}

/** Save one backup now, then keep the newest 4. Returns false if the phone could not save it. */
export async function backupNow(
  p: PhoneBackupPlugin | null = backupPlugin(),
  now: Date = new Date(),
): Promise<boolean> {
  if (!p) return false;
  try {
    const tag = currentTag();
    await p.save({ name: weeklyName(getTodayKey(now), tag), text: buildBackup(store.data, now) });
    const list = await readList(p);
    for (const n of toPrune(ownedBy(list, tag))) await p.remove({ name: n });
    set(await readList(p));
    return true;
  } catch {
    return false;
  }
}

/** App opened: save a backup when the newest one is a week old (or there is none and there is something to save). */
export async function weeklyBackupCheck(
  p: PhoneBackupPlugin | null = backupPlugin(),
  now: Date = new Date(),
): Promise<boolean> {
  if (!p) return false;
  try {
    const list = await readList(p);
    set(list);
    if (!backupDue(ownedBy(list, currentTag()), now.getTime(), Object.keys(store.data || {}).length > 0)) return false;
    return await backupNow(p, now);
  } catch {
    return false;
  }
}

/** The text of one backup, to restore. */
export async function readBackupFile(
  name: string,
  p: PhoneBackupPlugin | null = backupPlugin(),
): Promise<string | null> {
  if (!p || !visibleTo(name, currentTag())) return null;
  try {
    const r = await p.read({ name });
    return typeof r.text === 'string' ? r.text : null;
  } catch {
    return null;
  }
}

export function resetBackupsForTest(): void {
  fake = null;
  set(null);
}
