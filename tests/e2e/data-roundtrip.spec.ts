import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { FIXED_NOW, hasOld, NEW_URL, OLD_URL } from './parity';
import { seedData, seedSettings, TODAY } from './seed-todos-history';

// Backup round trip between the old and the new app (FEATURES: Backup and restore).
// The old backup file holds log entries only ({ version: 1, exportedAt, data: <daily_log_data_v1> },
// old index.html ~5535-5595; MIGRATION_NOTES.md: not settings, to-dos or reminders), so only `data` is compared.
// The rich seed still has to-dos and reminders in settings, so both apps boot as a real user would.
//   (a) old app with the rich seed -> Export -> the downloaded file
//   (b) new app, empty -> Import that file -> new daily_log_data_v1 == old daily_log_data_v1
//   (c) new app -> Export -> old app, empty -> Import -> old daily_log_data_v1 == new daily_log_data_v1
// Both import paths ask `confirm("Import N day(s)? ...")`; the dialog is accepted and its text checked.

const DATA_KEY = 'daily_log_data_v1';
const FILE_NAME = `daily-log-backup-${TODAY}.json`;

type Day = { id: string; text: string; cat: string; time: string; createdAt: number }[];
type AllData = Record<string, Day>;
interface BackupFile {
  version: number;
  exportedAt: string;
  data: AllData;
}

function richData(): AllData {
  const d = seedData() as AllData;
  const at = (k: string, h: number) => new Date(k + 'T00:00:00').getTime() + h * 3600000;
  const more: [string, string, string, string, number][] = [
    ['2026-12-11', 'vitamin d 1 tablet', 'medicines', '08:05', 8],
    ['2026-12-11', 'mild headache after lunch', 'symptoms', '15:20', 15],
    ['2026-12-10', 'chia seeds in water', 'fibre', '07:40', 7],
    ['2026-12-09', 'felt good today, long walk', 'notes', '21:00', 21],
    [TODAY, 'water 250ml', 'water', '09:45', 9],
  ];
  more.forEach(([k, text, cat, time, h], i) => {
    (d[k] = d[k] || []).push({ id: 'x' + (i + 1), text, cat, time, createdAt: at(k, h) });
  });
  return d;
}

function richSettings() {
  return seedSettings({
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00' },
    reminders: {
      water: { on: true, mode: 'smart' },
      custom: [
        { id: 'r1', label: 'Take vitamins', time: '09:00', days: [1, 3, 5], on: true },
        { id: 'r2', label: 'Stretch', time: '18:30', days: [], on: false },
      ],
    },
  });
}

/** An empty day is no data: both sides drop `[]` days before comparing, nothing else is changed. */
function days(d: unknown): AllData {
  const out: AllData = {};
  for (const [k, v] of Object.entries((d || {}) as Record<string, Day>)) if (!Array.isArray(v) || v.length) out[k] = v;
  return out;
}

async function freshPage(browser: Browser): Promise<Page> {
  // Explicit options: a context made here does not have to inherit the config's `use` block.
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED_NOW);
  // the old app's offline path (like shoot()): no CDN, no Supabase (openSignedIn blocks Supabase)
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  return page;
}

/** Accepts every confirm()/alert() and keeps their text. */
function dialogs(page: Page): string[] {
  const seen: string[] = [];
  page.on('dialog', (d) => {
    seen.push(d.type() + ': ' + d.message());
    void d.accept();
  });
  return seen;
}

async function openBackup(page: Page) {
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  // The new app only adds #settings-modal to the page while Settings is shown, so count instead of reading it.
  const settingsOpen = (await page.locator('#settings-modal.open').count()) > 0;
  if (!settingsOpen) await page.locator('.tab[data-tab="settings"]').click();
  await expect(page.locator('#settings-modal')).toHaveClass(/\bopen\b/);
  await page.locator('#set-backup-row').click();
  await expect(page.locator('#backup-modal')).toHaveClass(/\bopen\b/);
  await expect(page.locator('#export-btn')).toBeVisible();
}

async function exportFile(page: Page): Promise<{ name: string; text: string; json: BackupFile }> {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#export-btn').click()]);
  const path = await dl.path();
  expect(path, 'download saved').toBeTruthy();
  const text = readFileSync(path as string, 'utf8');
  return { name: dl.suggestedFilename(), text, json: JSON.parse(text) as BackupFile };
}

async function importFile(page: Page, text: string) {
  // Through the visible button, like a person: both apps call input.click() on the hidden file input.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#import-trigger-btn').click()]);
  await chooser.setFiles({ name: FILE_NAME, mimeType: 'application/json', buffer: Buffer.from(text, 'utf8') });
  // both apps close the sheet after a good import
  await expect(page.locator('#backup-modal')).not.toHaveClass(/\bopen\b/, { timeout: 10000 });
}

const readData = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null') as unknown, DATA_KEY);

function expectShape(f: BackupFile, label: string) {
  expect(Object.keys(f).sort(), label + ' keys').toEqual(['data', 'exportedAt', 'version']);
  expect(f.version, label + ' version').toBe(1);
  expect(f.exportedAt, label + ' exportedAt').toBe(FIXED_NOW.toISOString());
  expect(typeof f.data, label + ' data').toBe('object');
  expect(Array.isArray(f.data), label + ' data is a day map').toBe(false);
}

test('backup: old export -> new import -> new export -> old import keeps the same log data', async ({ browser }) => {
  test.skip(!hasOld, 'old app not fetched');
  test.setTimeout(90_000);

  // (a) old app, rich seed, export
  const oldA = await freshPage(browser);
  const oldADialogs = dialogs(oldA);
  await openSignedIn(oldA, { data: richData(), settings: richSettings() }, OLD_URL);
  await openBackup(oldA);
  const oldData = await readData(oldA);
  expect(Object.keys(days(oldData)).length, 'old app has the seeded days').toBeGreaterThan(30);
  const oldFile = await exportFile(oldA);
  expect(oldFile.name).toBe(FILE_NAME);
  expectShape(oldFile.json, 'old file');
  expect(days(oldFile.json.data), 'old file carries the old data').toEqual(days(oldData));
  expect(oldADialogs, 'no dialog on export').toEqual([]);
  await oldA.context().close();

  // (b) new app, empty, import the old file
  const neu = await freshPage(browser);
  const newDialogs = dialogs(neu);
  await openSignedIn(neu, { data: {}, settings: { onboarded: 'done', checkinCards: false } }, NEW_URL);
  await openBackup(neu);
  expect(days(await readData(neu)), 'new app starts empty').toEqual({});
  await importFile(neu, oldFile.text);
  const dayCount = Object.keys(oldFile.json.data).length;
  expect(newDialogs).toEqual([
    `confirm: Import ${dayCount} day(s)? Matching dates will be merged without deleting other saved days.`,
  ]);
  await expect.poll(async () => days(await readData(neu)), { timeout: 5000 }).toEqual(days(oldData));

  // (c) new app export, import into an empty old app
  await openBackup(neu);
  const newFile = await exportFile(neu);
  expect(newFile.name).toBe(FILE_NAME);
  expectShape(newFile.json, 'new file');
  // same shape and the same content as the old file (version, exportedAt at the fixed clock, data)
  expect({ ...newFile.json, data: days(newFile.json.data) }).toEqual({
    ...oldFile.json,
    data: days(oldFile.json.data),
  });
  const newData = await readData(neu);
  await neu.context().close();

  const oldC = await freshPage(browser);
  const oldCDialogs = dialogs(oldC);
  await openSignedIn(oldC, { data: {}, settings: { onboarded: 'done', checkinCards: false } }, OLD_URL);
  await openBackup(oldC);
  expect(days(await readData(oldC)), 'old app starts empty').toEqual({});
  await importFile(oldC, newFile.text);
  expect(oldCDialogs).toEqual([
    `confirm: Import ${Object.keys(newFile.json.data).length} day(s)? Matching dates will be merged without deleting other saved days.`,
  ]);
  await expect.poll(async () => days(await readData(oldC)), { timeout: 5000 }).toEqual(days(newData));
  await expect.poll(async () => days(await readData(oldC))).toEqual(days(oldData));
  await oldC.context().close();
});
