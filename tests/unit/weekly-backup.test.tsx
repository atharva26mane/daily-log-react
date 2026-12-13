// Weekly backup on the phone (ask E #9; the owner chose the phone over Google Drive): when one is due, keeping the
// newest 4, and the list with Restore in Settings > Backup.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupNow, readBackupFile, resetBackupsForTest, weeklyBackupCheck } from '../../src/app/backup';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { BackupSheet } from '../../src/features/settings/sheets';
import {
  backupDue,
  backupLabel,
  backupSize,
  isWeeklyName,
  sortBackups,
  toPrune,
  WEEK_MS,
  weeklyName,
  type BackupInfo,
} from '../../src/lib/backup/weekly';
import type { PhoneBackupPlugin } from '../../src/lib/native/plugins';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-13T19:30:00');
const T = NOW.getTime();
const f = (key: string, at: number, size = 2048): BackupInfo => ({ name: weeklyName(key), at, size });

/** An in-memory phone folder, like PhoneBackupPlugin. */
function phone(start: (BackupInfo & { text?: string })[] = []) {
  const files = [...start];
  const p: PhoneBackupPlugin = {
    save: vi.fn(async (o: { name: string; text: string }) => {
      const i = files.findIndex((x) => x.name === o.name);
      if (i >= 0) files.splice(i, 1);
      files.push({ name: o.name, at: Date.now(), size: o.text.length, text: o.text });
    }),
    list: vi.fn(async () => ({ files: files.map(({ name, at, size }) => ({ name, at, size })) })),
    read: vi.fn(async (o: { name: string }) => ({ text: files.find((x) => x.name === o.name)?.text })),
    remove: vi.fn(async (o: { name: string }) => {
      const i = files.findIndex((x) => x.name === o.name);
      if (i >= 0) files.splice(i, 1);
    }),
  };
  return { p, files };
}

describe('weekly backup rules', () => {
  it('names the file by day and only counts weekly files', () => {
    expect(weeklyName('2026-12-13')).toBe('daily-log-weekly-2026-12-13.json');
    expect(isWeeklyName('daily-log-weekly-2026-12-13.json')).toBe(true);
    expect(isWeeklyName('daily-log-backup-2026-12-13.json')).toBe(false);
    expect(isWeeklyName('daily-log-weekly-../x.json')).toBe(false);
    const list = sortBackups([
      f('2026-11-29', T - 14 * DAY),
      { name: 'other.json', at: T },
      f('2026-12-06', T - 7 * DAY),
    ]);
    expect(list.map((b) => b.name)).toEqual([weeklyName('2026-12-06'), weeklyName('2026-11-29')]);
  });

  it('is due with no backup, or when the newest is 7 days old; not with nothing to save', () => {
    expect(backupDue([], T, true)).toBe(true);
    expect(backupDue([], T, false)).toBe(false);
    expect(backupDue([f('2026-12-07', T - 6 * DAY)], T, true)).toBe(false);
    expect(backupDue([f('2026-12-06', T - WEEK_MS)], T, true)).toBe(true);
    expect(backupDue([f('2026-11-01', T - 40 * DAY), f('2026-12-10', T - 3 * DAY)], T, true)).toBe(false);
  });

  it('keeps the newest 4', () => {
    const list = [0, 1, 2, 3, 4, 5].map((w) => f('2026-11-' + String(10 + w).padStart(2, '0'), T - w * WEEK_MS));
    expect(toPrune(list)).toEqual([list[4].name, list[5].name]);
    expect(toPrune(list.slice(0, 4))).toEqual([]);
  });

  it('shows the day and size in plain words', () => {
    expect(backupLabel({ name: 'x', at: T })).toBe('Sun 13 Dec 2026');
    expect(backupSize(500)).toBe('500 bytes');
    expect(backupSize(12 * 1024)).toBe('12 KB');
    expect(backupSize(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(backupSize(0)).toBe('');
  });
});

describe('weekly backup on the phone', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    resetBackupsForTest();
    store.data = { '2026-12-13': [{ id: 'a', text: 'water 250ml', cat: 'water', time: '09:00', createdAt: T }] };
  });
  afterEach(() => vi.useRealTimers());

  it('saves the same file as Export when due, then keeps the newest 4', async () => {
    const old = [1, 2, 3, 4].map((w) => ({
      ...f('2026-11-' + String(10 + w).padStart(2, '0'), T - w * WEEK_MS),
      text: '{}',
    }));
    const { p, files } = phone(old);
    expect(await weeklyBackupCheck(p, NOW)).toBe(true);
    expect(p.save).toHaveBeenCalledTimes(1);
    const saved = files.find((x) => x.name === weeklyName('2026-12-13'))!;
    expect(JSON.parse(saved.text!)).toMatchObject({ version: 1, data: store.data });
    expect(files).toHaveLength(4);
    expect(files.map((x) => x.name)).not.toContain(old[3].name); // the oldest went
  });

  it('does nothing when the last one is less than a week old', async () => {
    const { p } = phone([f('2026-12-10', T - 3 * DAY)]);
    expect(await weeklyBackupCheck(p, NOW)).toBe(false);
    expect(p.save).not.toHaveBeenCalled();
  });

  it('does nothing with no logs yet, and on the website', async () => {
    store.data = {};
    const { p } = phone();
    expect(await weeklyBackupCheck(p, NOW)).toBe(false);
    expect(p.save).not.toHaveBeenCalled();
    expect(await weeklyBackupCheck(null, NOW)).toBe(false);
  });

  it('Back up now twice on one day keeps one file; a failed save says so', async () => {
    const { p, files } = phone();
    expect(await backupNow(p, NOW)).toBe(true);
    expect(await backupNow(p, NOW)).toBe(true);
    expect(files).toHaveLength(1);
    expect(await readBackupFile(files[0].name, p)).toContain('water 250ml');
    (p.save as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('full'));
    expect(await backupNow(p, NOW)).toBe(false);
  });
});

describe('Settings > Backup: weekly backups list', () => {
  let root: Root;
  let host: HTMLDivElement;
  let toasts: string[] = [];
  let off: () => void;
  const $ = (s: string) => document.querySelector(s) as HTMLElement;
  const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

  function webdriver(on: boolean) {
    Object.defineProperty(navigator, 'webdriver', { value: on, configurable: true });
  }

  async function mount() {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<BackupSheet />));
    await act(async () => ui.open('backup'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    localStorage.clear();
    resetBackupsForTest();
    ui.openNames().forEach((n) => ui.close(n));
    store.data = { '2026-12-01': [{ id: 'a', text: 'tea', cat: 'food', time: '09:00', createdAt: T }] };
    toasts = [];
    off = onToast((m) => toasts.push(m));
    webdriver(true);
  });
  afterEach(async () => {
    off();
    await act(async () => root.unmount());
    host.remove();
    webdriver(false);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is hidden on the website', async () => {
    webdriver(false);
    await mount();
    expect($('#export-btn')).toBeTruthy();
    expect($('#wb')).toBeNull();
  });

  it('lists the backups newest first and restores one by merging', async () => {
    const text = JSON.stringify({
      version: 1,
      exportedAt: '',
      data: { '2026-11-29': [{ id: 'z', text: 'old walk', cat: 'notes', time: '07:00' }] },
    });
    localStorage.setItem(
      KEYS.backupTest,
      JSON.stringify([f('2026-11-29', T - 14 * DAY), { ...f('2026-12-06', T - 7 * DAY), text }]),
    );
    await mount();
    const rows = $$('#wb-list .wb-row');
    expect(rows.map((r) => r.querySelector('.wb-main')!.textContent)).toEqual([
      'Sun 6 Dec 20262 KB',
      'Sun 29 Nov 20262 KB',
    ]);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await act(async () => {
      (rows[0].querySelector('.wb-restore') as HTMLElement).click();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(store.data['2026-11-29']?.[0]?.text).toBe('old walk');
    expect(store.data['2026-12-01']?.[0]?.text).toBe('tea');
  });

  it('Back up now adds today and says so', async () => {
    localStorage.setItem(KEYS.backupTest, '[]');
    await mount();
    expect($('#wb-none').textContent).toContain('No weekly backup yet');
    await act(async () => {
      $('#wb-now').click();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect($$('#wb-list .wb-row')).toHaveLength(1);
    expect($('#wb-list .wb-row').textContent).toContain('Sun 13 Dec 2026');
    expect(toasts).toContain('Backup saved on this phone');
  });
});
