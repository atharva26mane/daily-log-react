/// <reference lib="dom" />
// Live updates audit (docs/LIVE-UPDATES.md). For every action (row) it does the action on its own screen, then reads
// every view (column) without a reload, then reloads the page and reads every view again. The reload is the truth:
// a view that shows something else before the reload is stale. A view that did not change at all is "n/a".
// "same screen" views are read right after the action, before any tab switch.
// With LIVE_AUDIT=1 it only records (test-results/parity/live-audit.json); without it every stale cell fails.
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { toSettings } from './helpers';

const TODAY = '2026-12-12';
const NOW = new Date('2026-12-12T10:18:00');
const NOW_MS = NOW.getTime();
const AUDIT = !!process.env.LIVE_AUDIT;
const OUT = 'test-results/parity';

type Tab = 'home' | 'water' | 'history';
interface View {
  id: string;
  label: string;
  tab?: Tab;
  sheet?: string;
  sheetId?: string;
  sel?: string;
  alarms?: boolean;
  /** what the phone widgets were last sent (the same data the Android widgets get after a change) */
  widget?: boolean;
}

export const VIEWS: View[] = [
  { id: 'home.next', label: 'Home: Next up', tab: 'home', sel: '#hx-next' },
  { id: 'home.week', label: 'Home: week rings', tab: 'home', sel: '#hx-week' },
  { id: 'home.morning', label: 'Home: sleep line', tab: 'home', sel: '#hx-morning' },
  { id: 'home.todos', label: 'Home: to-dos', tab: 'home', sel: '#hx-todos' },
  { id: 'home.weekly', label: 'Home: weekly summary', tab: 'home', sel: '#hx-weekly' },
  { id: 'home.track', label: 'Home: medicines, habits, review', tab: 'home', sel: '#tk-meds, #tk-habits, #tk-review' },
  { id: 'water.hero', label: 'Water: hero number', tab: 'water', sel: '#tank-ml, #tank-sub' },
  { id: 'water.plan', label: 'Water: plan card', tab: 'water', sel: '#wp2-plan' },
  { id: 'water.walk', label: 'Water: plan timeline', tab: 'water', sel: '#wt-card' },
  { id: 'water.bottle', label: 'Water: bottle card and bottle plan', tab: 'water', sel: '#tank-bottle, #bt-pace' },
  { id: 'water.shore', label: 'Water: shore', tab: 'water', sel: '#shore' },
  { id: 'history.day', label: 'History: today', tab: 'history', sel: '#p5-day' },
  { id: 'insights', label: 'Insights', sheet: 'insights', sheetId: 'insights-modal', sel: '#ins-stats, #ins-heat' },
  {
    id: 'insights.week',
    label: 'Insights: weekly summary',
    sheet: 'insights',
    sheetId: 'insights-modal',
    sel: '#ins-week-note',
  },
  { id: 'badges', label: 'Badges and streaks (Forest)', sheet: 'forest', sheetId: 'fr-modal', sel: '#fr-body' },
  { id: 'todo.list', label: 'To-do list', sheet: 'todos', sheetId: 'todo-modal', sel: '#td-list' },
  { id: 'reminders', label: 'Reminders list', sheet: 'reminders', sheetId: 'rem-modal', sel: '#rem-list' },
  { id: 'widget', label: 'Widget data', widget: true },
  { id: 'alarms', label: 'Scheduled alarms', alarms: true },
];

let seq = 0;
const ent = (cat: string, text: string, time: string, ms: number, more: Record<string, unknown> = {}) => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: ms,
  ...more,
});
function dayKey(d: Date) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function seedData(): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  for (let i = 9; i >= 1; i--) {
    const d = new Date(NOW_MS - i * 86400000);
    const k = dayKey(d);
    const base = d.getTime() - 10 * 3600000;
    out[k] = [
      ent('water', 'water 1000ml', '09:00', base + 1),
      ent('water', i % 2 ? 'water 1500ml' : 'water 800ml', '15:00', base + 2),
      ent('food', 'dal rice', '13:00', base + 3),
      ent('sleep', 'slept 11:00pm woke 6:30am', '06:30', base + 4),
    ];
  }
  out[TODAY] = [
    { id: 't1', text: 'water 500ml', cat: 'water', time: '07:50', createdAt: NOW_MS - 8880000 },
    { id: 't2', text: 'poha', cat: 'food', time: '09:00', createdAt: NOW_MS - 4680000 },
    { id: 't3', text: 'slept 11:00pm woke 6:30am', cat: 'sleep', time: '06:30', createdAt: NOW_MS - 13080000 },
  ];
  return out;
}
const todo = (id: string, text: string, time: string) => ({
  id,
  text,
  when: 'today',
  due: TODAY,
  time,
  done: false,
  doneAt: null,
  created: 1,
});
function seedSettings(more: Record<string, unknown> = {}) {
  return {
    onboarded: 'done',
    name: 'Asha',
    waterTarget: 2500,
    checkinCards: false,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
    bottle: { size: 1000 },
    todos: [todo('td1', 'Call the bank', '17:00'), todo('td2', 'Buy socks', '')],
    reminders: {
      water: { on: false, mode: 'smart' },
      custom: [{ id: 'r1', label: 'Take vitamins', time: '21:00', days: [], on: true }],
    },
    ...more,
  };
}
const BOTTLE = { bottleOpen: { start: NOW_MS - 40 * 60000, size: 1000 } };

interface Seed {
  data?: unknown;
  settings?: Record<string, unknown>;
  ls?: Record<string, string>;
  at?: Date;
}

async function start(page: Page, seed: Seed, pushes: string[]) {
  await page.clock.install({ time: seed.at || NOW });
  // the clock stands still while the views are read, so before, after and the reload see the same minute
  await page.clock.setFixedTime(seed.at || NOW);
  await page.route('**/*.supabase.co/**', (r) => r.abort());
  await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
  // the website's alarms: what the app writes to the reminders table (registered last, so it wins)
  await page.route('**/rest/v1/reminders**', async (r) => {
    const m = r.request().method();
    if (m === 'POST') pushes.push(r.request().postData() || '');
    if (m === 'DELETE' && !pushes.length) pushes.push('[]');
    await r.fulfill({
      status: m === 'POST' ? 201 : 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: '[]',
    });
  });
  const s = {
    data: seed.data || seedData(),
    settings: seed.settings || seedSettings(),
    extra: {
      daily_log_tip_pour: '1',
      daily_log_morning_v1: TODAY,
      dl_wp2_ci_skip: TODAY,
      daily_log_push_v1: '1',
      daily_log_theme_v1: 'forest',
      ...(seed.ls || {}),
    },
  };
  await page.addInitScript((x) => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    const uid = '00000000-0000-4000-8000-000000000001';
    localStorage.setItem(
      'daily_log_auth_v1',
      JSON.stringify({ uid, email: 'test@example.com', name: 'Test', status: 'approved', ai: false, admin: false }),
    );
    localStorage.setItem('daily_log_uid_v1', uid);
    localStorage.setItem(
      'sb-xapgfsajjmrtdboukjoc-auth-token',
      JSON.stringify({
        access_token: 'x',
        refresh_token: 'y',
        expires_at: 4102444800,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: uid },
      }),
    );
    localStorage.setItem('daily_log_data_v1', JSON.stringify(x.data));
    localStorage.setItem('daily_log_settings_v1', JSON.stringify(x.settings));
    for (const [k, v] of Object.entries(x.extra))
      if (v === '') localStorage.removeItem(k);
      else localStorage.setItem(k, v);
  }, s);
  await page.goto('/');
  await ready(page);
}

async function ready(page: Page) {
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#auth-gate')).toHaveCount(0, { timeout: 15000 });
  await page.waitForFunction(() => !!(window as unknown as { __dl?: unknown }).__dl);
  // the sheets come in right after the first screen
  await page.waitForTimeout(800);
}

const dl = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as Record<string, Record<string, (...x: unknown[]) => unknown>>).__dl[f as string](
        ...(a as unknown[]),
      ),
    [fn, args] as const,
  );

async function closeSheets(page: Page) {
  const names = (await dl(page, 'openNames')) as string[];
  for (const n of names) await dl(page, 'close', n);
  if (names.length) await page.waitForTimeout(450);
}

async function goTab(page: Page, t: Tab | 'settings') {
  await closeSheets(page);
  if (t === 'settings') await toSettings(page);
  else await page.locator(`#tabbar [data-tab="${t}"]`).click();
  await page.waitForTimeout(t === 'water' ? 1600 : 700);
}

/** What the views of `sel` show: visible text, or [hidden]. */
function readSel(page: Page, sel: string) {
  return page.evaluate((s) => {
    return s
      .split(',')
      .map((one) => {
        const els = Array.from(document.querySelectorAll(one.trim())) as HTMLElement[];
        if (!els.length) return '[none]';
        return els
          .map((e) => {
            const cs = getComputedStyle(e);
            const r = e.getBoundingClientRect();
            const shown = !e.closest('[hidden]') && cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0;
            return shown ? e.innerText : '[hidden]';
          })
          .join(' | ');
      })
      .join(' || ');
  }, sel);
}

/** The walk card's mood words and its short "+190 ml" sip burst: a moment's animation, not saved data. */
const WALK_MOODS =
  /\+\d+ ml |Drinking water|Jogging ahead|Walking steady|Slowing down, getting thirsty|Out of breath, needs water|Goal reached, strolling home|Having [a-z]+/g;

/** Relative times ("in 42 min") move on between two reads; absolute times stay. */
export function norm(s: string, id = ''): string {
  s = s.replace(/\s+/g, ' ');
  if (id === 'water.walk') s = s.replace(WALK_MOODS, '');
  return s
    .replace(/\s+/g, ' ')
    .replace(/\b\d+\s?(min|mins|minutes|minute|h|hr|hrs|hours|hour|sec|secs|seconds|s)\b/g, '#$1')
    .trim();
}

async function readTab(page: Page, t: Tab, out: Record<string, string>) {
  for (const v of VIEWS.filter((x) => x.tab === t)) out[v.id] = norm(await readSel(page, v.sel!), v.id);
}

async function readSheets(page: Page, out: Record<string, string>) {
  for (const v of VIEWS.filter((x) => x.sheet)) {
    await dl(page, 'open', v.sheet!);
    await page
      .locator('#' + v.sheetId + '.open')
      .waitFor({ timeout: 4000 })
      .catch(() => {});
    await page.waitForTimeout(500);
    out[v.id] = norm(await readSel(page, v.sel!));
    await dl(page, 'close', v.sheet!);
    await page.waitForTimeout(400);
  }
}

/** The last alarm list the app wrote (4 s after a change), without the row ids. */
async function readAlarms(page: Page, pushes: string[], from: number) {
  await page.waitForTimeout(4600);
  const mine = pushes.slice(from);
  const last = mine.length ? mine[mine.length - 1] : '';
  if (!last) return '[no new alarm list]';
  try {
    const rows = JSON.parse(last) as Record<string, unknown>[];
    return JSON.stringify((Array.isArray(rows) ? rows : [rows]).map((r) => [r.fire_at || r.at, r.title, r.body]));
  } catch {
    return last;
  }
}

async function readAll(page: Page, pushes: string[], from: number, skip: Set<string> = new Set()) {
  const out: Record<string, string> = {};
  for (const t of ['home', 'water', 'history'] as Tab[]) {
    if (VIEWS.filter((v) => v.tab === t).every((v) => skip.has(v.id))) continue;
    await goTab(page, t);
    const o: Record<string, string> = {};
    await readTab(page, t, o);
    for (const k of Object.keys(o)) if (!skip.has(k)) out[k] = o[k];
  }
  await goTab(page, 'home');
  await readSheets(page, out);
  out.alarms = await readAlarms(page, pushes, from);
  out.widget = norm((await dl(page, 'widgetSent')) as string);
  return out;
}

interface Row {
  id: string;
  label: string;
  screen: Tab;
  seed?: Seed;
  act: (page: Page) => Promise<void>;
}

const say = async (p: Page, text: string) => {
  await p.locator('#tabbar [data-tab="add"]').click();
  await p.locator('#qa-ask .go').click();
  await p.locator('#chat-input').fill(text);
  await p.locator('#chat-send-btn').click();
};

export const ROWS: Row[] = [
  {
    id: 'home-drank',
    label: 'Drank it on Home (water sip)',
    screen: 'home',
    act: async (p) => p.locator('#hx-next [data-hx="log"]').first().click(),
  },
  {
    id: 'home-bstep',
    label: 'Drank it on Home (bottle step)',
    screen: 'home',
    seed: { settings: seedSettings(BOTTLE) },
    act: async (p) => p.locator('#hx-next [data-hx="bstep"]').first().click(),
  },
  {
    id: 'water-quick',
    label: 'Quick +250 ml on the Water tab',
    screen: 'water',
    act: async (p) => p.locator('#tank-quick .quick-btn').nth(2).click(),
  },
  {
    id: 'water-bstep',
    label: 'Bottle plan Drank it on the Water tab',
    screen: 'water',
    seed: { settings: seedSettings(BOTTLE) },
    act: async (p) => p.locator('#bt-pace [data-bp="tick"]').click(),
  },
  {
    id: 'water-plan',
    label: 'Water plan Drank it on the Water tab',
    screen: 'water',
    act: async (p) => p.locator('#wp2-plan [data-w2="log"]').first().click(),
  },
  {
    id: 'bottle-finish',
    label: 'Finish the bottle',
    screen: 'water',
    seed: { settings: seedSettings(BOTTLE) },
    act: async (p) => {
      await p.locator('#tank-bottle [data-bt="finish"]').click();
      await p.locator('#bt-drank').click();
      await p.waitForTimeout(500);
      await closeSheets(p);
    },
  },
  {
    id: 'bottle-undo',
    label: 'Undo a finished bottle',
    screen: 'water',
    seed: { settings: seedSettings(BOTTLE) },
    act: async (p) => {
      await p.locator('#tank-bottle [data-bt="finish"]').click();
      await p.locator('#bt-drank').click();
      await p.waitForTimeout(500);
      await closeSheets(p);
      await p.locator('#tank-bottle [data-bt="undo"]').click();
    },
  },
  {
    id: 'ai-auto',
    label: 'AI chat saves water',
    screen: 'home',
    act: async (p) => {
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log')).toContainText('Saved', { timeout: 8000 });
      await closeSheets(p);
    },
  },
  {
    id: 'ai-apply',
    label: 'AI chat: Apply',
    screen: 'home',
    seed: { settings: seedSettings({ aiAutoWater: false }) },
    act: async (p) => {
      await say(p, 'Drank 500 ml water');
      await p.locator('#chat-log [data-act="add"]').first().click({ timeout: 8000 });
      await p.waitForTimeout(400);
      await closeSheets(p);
    },
  },
  {
    id: 'ai-undo',
    label: 'AI chat: Undo',
    screen: 'home',
    act: async (p) => {
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log')).toContainText('Saved', { timeout: 8000 });
      await p.locator('#chat-log [data-v3undo]').first().click();
      await p.waitForTimeout(400);
      await closeSheets(p);
    },
  },
  {
    id: 'plus-water',
    label: '+ sheet: water',
    screen: 'home',
    act: async (p) => {
      await p.locator('#tabbar [data-tab="add"]').click();
      await p.locator('#qa-modal .qa-t[data-qa="water"]').click();
      await p.waitForTimeout(400);
      await closeSheets(p);
    },
  },
  {
    id: 'entry-edit',
    label: 'Edit a water entry of today',
    screen: 'home',
    act: async (p) => {
      await dl(p, 'open', 'entry', { day: TODAY, id: 't1' });
      await p.locator('#entry-text-input').fill('water 900ml');
      await p.locator('#save-entry-btn').click();
      await p.waitForTimeout(600);
      await closeSheets(p);
    },
  },
  {
    id: 'entry-delete',
    label: 'Delete a water entry of today',
    screen: 'home',
    act: async (p) => {
      await dl(p, 'open', 'entry', { day: TODAY, id: 't1' });
      await p.locator('#delete-entry-btn').click();
      await p.waitForTimeout(400);
    },
  },
  {
    id: 'entry-undo',
    label: 'Undo a deleted entry',
    screen: 'home',
    act: async (p) => {
      await dl(p, 'open', 'entry', { day: TODAY, id: 't1' });
      await p.locator('#delete-entry-btn').click();
      await p.waitForTimeout(400);
      await p.locator('#undo-bar button').click();
    },
  },
  {
    id: 'urine',
    label: 'Bathroom visit (body signal)',
    screen: 'water',
    act: async (p) => {
      await dl(p, 'open', 'signal');
      const r = p.locator('#ur-quick input[type="range"]');
      await r.focus();
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('ArrowRight');
      await p.waitForTimeout(400);
      await closeSheets(p);
    },
  },
  {
    id: 'welcome',
    label: 'Morning welcome: wake time',
    screen: 'home',
    seed: { ls: { daily_log_morning_v1: '' } },
    act: async (p) => {
      await dl(p, 'open', 'welcome', 3);
      // step through to "Your night" when the sheet opens on its first step
      for (const step of ['2', '3']) {
        if (await p.locator('#mw-bed').isVisible()) break;
        await p.locator(`[data-mw-go="${step}"]`).first().dispatchEvent('click');
        await p.waitForTimeout(500);
      }
      await p.locator('#mw-bed').waitFor();
      await p.locator('#mw-bed').fill('23:30', { force: true });
      await p.locator('#mw-wake').fill('07:40', { force: true });
      await p.locator('#mw-save').dispatchEvent('click');
      await p.waitForTimeout(800);
      await closeSheets(p);
    },
  },
  {
    id: 'todo-done',
    label: 'To-do done on Home',
    screen: 'home',
    act: async (p) => {
      await p.locator('#hx-todos .ds-swipe[data-id="td2"] .ds-tick').click();
      await p.waitForTimeout(900);
    },
  },
  {
    id: 'todo-swipe-undo',
    label: 'To-do deleted on Home, then Undo',
    screen: 'home',
    act: async (p) => {
      await p.locator('#hx-todos .ds-swipe[data-id="td2"] .ds-swipe-front').focus();
      await p.keyboard.press('Delete');
      await p.waitForTimeout(300);
      await p.locator('.ds-toast .ds-toast-act').click();
      await p.waitForTimeout(400);
    },
  },
  {
    id: 'todo-swipe',
    label: 'To-do deleted on Home',
    screen: 'home',
    act: async (p) => {
      await p.locator('#hx-todos .ds-swipe[data-id="td2"] .ds-swipe-front').focus();
      await p.keyboard.press('Delete');
      await p.waitForTimeout(400);
    },
  },
  {
    id: 'reminder-edit',
    label: 'Reminder time changed',
    screen: 'home',
    act: async (p) => {
      await dl(p, 'open', 'reminders');
      await p.locator('#rem-modal .r4-rem[data-id="r1"]').click();
      await p.locator('input#re-time, #re-time input').first().fill('11:00');
      await p.locator('#rem-modal [data-save="r1"]').click();
      await p.waitForTimeout(400);
      await closeSheets(p);
    },
  },
  {
    id: 'goal',
    label: 'Settings: water goal +250',
    screen: 'home',
    act: async (p) => {
      await goTab(p, 'settings');
      await p.locator('#set-water-plus').click();
      await p.waitForTimeout(300);
    },
  },
  {
    id: 'checkin',
    label: 'Check-in answered',
    screen: 'home',
    act: async (p) => {
      await p.locator('#tabbar [data-tab="add"]').click();
      await p.locator('#qa-modal .qa-t[data-qa="checkin"]').click();
      await p.locator('#ck').waitFor();
      // answer each card with its first choice (or skip it), then close the done card
      for (let i = 0; i < 16; i++) {
        const done = p.locator('#ck [data-ck="close"]');
        if (await done.isVisible().catch(() => false)) {
          await done.dispatchEvent('click');
          break;
        }
        const live = p.locator('#ck .ck-card.live[data-card]');
        const pick = live
          .locator('.ck-face, .ck-cell, .ck-drop, .ck-opts [role="radio"], .ck-seg [role="radio"], .ck-chips button')
          .first();
        if (await pick.isVisible().catch(() => false)) {
          await pick.dispatchEvent('click');
          await p.waitForTimeout(300);
        }
        const next = live.locator('.ck-next');
        if (await next.isEnabled().catch(() => false)) await next.dispatchEvent('click');
        else await live.locator('.ck-skip').dispatchEvent('click');
        await p.waitForTimeout(450);
      }
      await p
        .locator('#ck')
        .waitFor({ state: 'detached', timeout: 4000 })
        .catch(() => p.keyboard.press('Escape'));
      await closeSheets(p);
    },
  },
  {
    id: 'sync',
    label: 'Sync from another device',
    screen: 'home',
    act: async (p) => {
      const now = await p.evaluate(() => Date.now());
      const data = seedData();
      data[TODAY] = [
        ...(data[TODAY] as unknown[]),
        { id: 'rm1', text: 'water 700ml', cat: 'water', time: '10:10', createdAt: now - 60000 },
      ];
      const settings = seedSettings({
        todos: [
          { ...todo('td1', 'Call the bank', '17:00'), done: true, doneAt: now - 30000 },
          todo('td2', 'Buy socks', ''),
        ],
      });
      await dl(p, 'pull', { data, settings, updated_at: new Date(now + 1000).toISOString() });
      await p.waitForTimeout(300);
    },
  },
  {
    id: 'resume',
    label: 'Back from the background (data changed meanwhile)',
    screen: 'home',
    act: async (p) => {
      await p.evaluate((day) => {
        const d = JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}');
        d[day] = [
          ...(d[day] || []),
          { id: 'bg1', text: 'water 300ml', cat: 'water', time: '10:15', createdAt: Date.now() },
        ];
        localStorage.setItem('daily_log_data_v1', JSON.stringify(d));
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      }, TODAY);
      await p.waitForTimeout(500);
    },
  },
  {
    id: 'day-change',
    label: 'The 4 AM day change with the app open',
    screen: 'home',
    seed: { at: new Date('2026-12-13T03:58:30') },
    act: async (p) => {
      // the phone's clock passes 4 AM while the app stays open; give the app a minute of its own timers
      await p.clock.setFixedTime(new Date('2026-12-13T04:00:30'));
      await p.clock.runFor(61_000);
      await p.waitForTimeout(500);
    },
  },
];

type Cell = 'live' | 'stale' | 'n/a' | 'error';
interface Result {
  row: string;
  label: string;
  error?: string;
  cells: Record<string, { v: Cell; same?: boolean; before?: string; live?: string; truth?: string }>;
}

const results: Result[] = [];
test.describe.configure({ mode: 'parallel' });
// animations (the number counting up, the walker's sip) are a moment of motion, not data: the phone's
// "reduce motion" setting shows the end state at once, so every read sees the saved numbers
test.use({ reducedMotion: 'reduce' });
test.afterAll(async () => {
  if (!results.length) return;
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, 'live-audit-' + process.pid + '-' + Date.now() + '.json');
  fs.writeFileSync(f, JSON.stringify(results, null, 1));
});

for (const row of ROWS) {
  test(`live: ${row.label}`, async ({ page }) => {
    test.setTimeout(240_000);
    const pushes: string[] = [];
    await start(page, row.seed || {}, pushes);
    const res: Result = { row: row.id, label: row.label, cells: {} };
    results.push(res);
    const before = await readAll(page, pushes, 0);
    await goTab(page, row.screen);
    const mark = pushes.length;
    try {
      await row.act(page);
    } catch (e) {
      res.error = String(e)
        .replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '')
        .slice(0, 1500);
      if (!AUDIT) throw e;
      return;
    }
    await page.waitForTimeout(1200);
    // the views on the screen the action was done on, before any tab switch
    const same: Record<string, string> = {};
    const onTab = (await page
      .locator('#tabbar .tab.active, #tabbar .tab[aria-current="page"]')
      .first()
      .getAttribute('data-tab')
      .catch(() => null)) as Tab | null;
    await closeSheets(page);
    if (onTab === 'home' || onTab === 'water' || onTab === 'history') await readTab(page, onTab, same);
    const live = await readAll(page, pushes, mark);
    await page.reload();
    await ready(page);
    const mark2 = pushes.length;
    const truth = await readAll(page, pushes, mark2);
    // after a reload the app always writes its alarm list once; with no change it may skip, then the last one stands
    if (truth.alarms === '[no new alarm list]') truth.alarms = live.alarms;
    for (const v of VIEWS) {
      const b = before[v.id];
      const t = truth[v.id];
      const l = v.id in same ? same[v.id] : live[v.id];
      const cross = live[v.id];
      let c: Cell;
      if (v.alarms) c = b === t && l === '[no new alarm list]' ? 'n/a' : l === t ? 'live' : 'stale';
      else if (b === t && l === t && cross === t) c = 'n/a';
      else c = l === t && cross === t ? 'live' : 'stale';
      res.cells[v.id] =
        c === 'n/a' || c === 'live' ? { v: c } : { v: c, same: v.id in same, before: b, live: l, truth: t };
    }
    if (!AUDIT) {
      const stale = Object.entries(res.cells).filter(([, x]) => x.v === 'stale');
      expect(stale, 'views that did not update without a reload').toEqual([]);
    }
  });
}
