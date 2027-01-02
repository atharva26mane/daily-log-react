/// <reference lib="dom" />
// Live updates audit of the living worlds (docs/LIVE-UPDATES.md). Each action is done where a person does it; then every
// value the world shows is read with no reload, again after leaving Home and coming back, and after a full reload.
// The reload is the truth. `moves` names what the action must change, so an action that did nothing fails too.
// It only uses the test hooks of docs/worlds/BRIEF.md, so it runs on any world:
//   WORLD=ocean npx playwright test live-audit-worlds        one world (default forest)
//   WORLD=all   npx playwright test live-audit-worlds        all five: every row on the first, the short list on the others
import { expect, test, type Page } from '@playwright/test';
import { openSignedIn, toSettings } from './helpers';
import { WORLDS } from './worlds/seed';

const PICK = process.env.WORLD || 'forest';
const RUN = PICK === 'all' ? WORLDS : WORLDS.filter((w) => PICK.split(',').includes(w));
const DAY = '2026-12-24';
const at = (t: string, day = DAY) => new Date(`${day}T${t}:00+05:30`);
const ms = (t: string, day = DAY) => at(t, day).getTime();
const e = (id: string, time: string, cat: string, text: string, day = DAY) => ({
  id,
  time,
  cat,
  text,
  createdAt: ms(time, day),
});
const todo = (id: string, text: string, time: string) => ({
  id,
  text,
  when: 'today',
  due: DAY,
  time,
  done: false,
  doneAt: null,
  created: 1,
});
const data = () => ({
  '2026-12-22': [e('m1', '10:00', 'water', '900 ml', '2026-12-22')],
  [DAY]: [
    e('s1', '06:30', 'sleep', 'slept 11:00pm woke 6:30am'),
    e('f1', '08:30', 'food', 'Poha'),
    e('w1', '09:00', 'water', '500 ml'),
    e('w2', '11:00', 'water', '400 ml'),
  ],
});
const settings = (more: Record<string, unknown> = {}) => ({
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
});
const BOTTLE = { bottleOpen: { start: ms('14:00'), size: 1000, by: ms('16:00') } };
const DONE = { todos: [], waterTarget: 900 };

type Seen = Record<string, string>;
/** Everything a world shows, read from its hooks. */
function look(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const q = (s: string) => document.querySelector<HTMLElement>(s);
    const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>('#world ' + s));
    const t = (el: HTMLElement | null) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '[none]');
    const w = q('#world .wd');
    return {
      ml: t(q('#wd-ml')),
      left: t(q('#wd-left')),
      undo: String(!!q('#wd-undo') && !(q('#wd-undo') as HTMLButtonElement).disabled),
      next: t(q('#wd-next')),
      todos: all('[data-id]')
        .map((x) => t(x) + ' ' + x.querySelector('.td-check')?.getAttribute('aria-checked'))
        .join(' | '),
      entries: all('[data-entry]')
        .map((x) => x.dataset.entry!.replace(/^\d{13}.*/, 'new') + ' ' + t(x))
        .join(' | '),
      week: all('[data-day]')
        .map((x) => x.dataset.day + ' ' + x.className + ' ' + x.getAttribute('aria-label') + ' ' + t(x))
        .join(' | '),
      bell: q('#hx-bell')?.getAttribute('aria-label') || '[none]',
      hello: t(q('#world h1')),
      extras: t(q('#wd-extras')),
      part: w?.dataset.part || '',
      weather: w?.dataset.weather || '',
      reached: w?.dataset.reached || '',
      world: (document.documentElement.dataset.world || '') + ' ' + (w?.className.match(/wd-\w+/) || [''])[0],
    };
  });
}

interface Win {
  __dl: Record<string, (...a: unknown[]) => unknown>;
}
const dl = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([f, a]) => (window as unknown as Win).__dl[f as string](...(a as unknown[])), [fn, args] as const);
async function ready(page: Page) {
  await expect(page.locator('#world .wd')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!(window as unknown as { __dl?: unknown }).__dl);
  await page.waitForTimeout(1500);
}
async function close(page: Page) {
  for (const n of (await dl(page, 'openNames')) as string[]) await dl(page, 'close', n);
  await page.waitForTimeout(400);
}
const tab = (page: Page, t: string) => page.locator(`#tabbar [data-tab="${t}"]`).click();
async function home(page: Page) {
  await close(page);
  await tab(page, 'home');
  await expect(page.locator('#world .wd')).toBeVisible();
  await page.waitForTimeout(500);
}
const tap = (page: Page, sel: string) => page.locator(sel).first().click();
const say = async (p: Page, text: string) => {
  await p.locator('#wd-say').fill(text);
  await p.locator('#wd-say').press('Enter');
};
const hide = (p: Page, shown: boolean) =>
  p.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'visible' : 'hidden') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, shown);
/** Change what is saved behind the app's back. */
const poke = (p: Page, how: 'water' | 'sky') =>
  p.evaluate(
    ([h, day]) => {
      const d = JSON.parse(localStorage.getItem('daily_log_data_v1')!);
      const s = JSON.parse(localStorage.getItem('daily_log_settings_v1')!);
      if (h === 'water') {
        d[day].push({ id: 'bg', text: 'water 300ml', cat: 'water', time: '14:20', createdAt: Date.now() - 600000 });
        localStorage.setItem('daily_log_data_v1', JSON.stringify(d));
      } else {
        s.weather = { on: true };
        localStorage.setItem('daily_log_settings_v1', JSON.stringify(s));
        localStorage.setItem(
          'daily_log_wx_v1',
          JSON.stringify({ lat: 19, lon: 73, code: 63, temp: 25, at: Date.now() }),
        );
      }
    },
    [how, DAY],
  );
async function clockTo(p: Page, d: Date) {
  await p.clock.setFixedTime(d);
  await p.clock.runFor(61_000);
}
const WATER = ['ml', 'left', 'entries', 'week', 'widget'];

interface Row {
  id: string;
  moves: string[];
  /** nothing else may move */
  only?: boolean;
  /** also run on every world after the first (FULL=1: all rows on all worlds) */
  short?: boolean;
  /** only the clock moved: the alarms and the phone's own minute-by-minute widget data are not compared */
  clock?: boolean;
  s?: Record<string, unknown>;
  ls?: Record<string, string>;
  at?: Date;
  act: (p: Page) => Promise<unknown>;
}
const ROWS: Row[] = [
  { id: 'Water button on Home', moves: WATER, short: true, act: (p) => tap(p, '[data-add="250"]') },
  {
    id: 'Water over the goal',
    short: true,
    s: { waterTarget: 1000 },
    moves: [...WATER, 'reached'],
    act: (p) => tap(p, '[data-add="500"]'),
  },
  { id: 'Undo on Home', moves: WATER, act: (p) => tap(p, '#wd-undo') },
  {
    id: 'Undo until nothing is left',
    short: true,
    moves: [...WATER, 'undo'],
    act: async (p) => {
      await tap(p, '#wd-undo');
      // the clock stands still here: a second tap at the same moment is a double tap and is ignored
      await p.clock.setFixedTime(new Date(at('14:30').getTime() + 1000));
      await tap(p, '#wd-undo');
    },
  },
  { id: 'Next: Drank it (water)', s: { todos: [] }, moves: [...WATER, 'next'], act: (p) => tap(p, '#wd-next-go') },
  {
    id: 'Next: Drank it (bottle step)',
    short: true,
    s: BOTTLE,
    moves: [...WATER, 'next', 'alarms'],
    act: (p) => tap(p, '#wd-next-go'),
  },
  {
    id: 'Next: Mark done (to-do with no time)',
    short: true,
    s: { waterTarget: 900, todos: [todo('td2', 'Buy socks', '')], reminders: { custom: [] } },
    moves: ['next', 'todos', 'widget'],
    act: (p) => tap(p, '#wd-next-go'),
  },
  {
    id: 'Quick water on the Water tab',
    moves: WATER,
    act: async (p) => {
      await tab(p, 'water');
      await tap(p, '#tank-quick .quick-btn, #world-water [data-add="250"]');
    },
  },
  {
    id: '+ sheet: water',
    moves: WATER,
    act: async (p) => {
      await tab(p, 'add');
      await tap(p, '#qa-modal .qa-t[data-qa="water"]');
    },
  },
  {
    id: 'AI: typed in the world',
    moves: WATER,
    act: async (p) => {
      await say(p, 'Drank 500 ml water');
      await expect(p.locator('#chat-log')).toContainText('Saved', { timeout: 8000 });
    },
  },
  {
    id: 'AI: Undo',
    moves: [],
    only: true,
    act: async (p) => {
      await say(p, 'Drank 500 ml water');
      await tap(p, '#chat-log [data-v3undo]');
    },
  },
  {
    id: 'Widget button or Drank it on an alert',
    moves: [...WATER, 'alarms'],
    act: (p) => dl(p, 'take', [[ms('14:29'), 200]]),
  },
  {
    id: 'Edit an entry',
    moves: WATER,
    act: async (p) => {
      await tap(p, '[data-entry="w2"]');
      await p.locator('#entry-text-input').fill('water 900ml');
      await tap(p, '#save-entry-btn');
    },
  },
  {
    id: 'Delete an entry',
    moves: WATER,
    act: async (p) => {
      await tap(p, '[data-entry="w2"]');
      await tap(p, '#delete-entry-btn');
    },
  },
  {
    id: 'Delete an entry, then Undo',
    moves: [],
    only: true,
    act: async (p) => {
      await tap(p, '[data-entry="w2"]');
      await tap(p, '#delete-entry-btn');
      await tap(p, '#undo-bar button');
    },
  },
  {
    id: 'Tick a to-do',
    short: true,
    moves: ['todos', 'widget', 'alarms'],
    act: (p) => tap(p, '[data-id="td1"] .td-check'),
  },
  {
    id: 'Tick and untick a to-do',
    moves: [],
    only: true,
    act: async (p) => {
      await tap(p, '[data-id="td1"] .td-check');
      await p.waitForTimeout(900);
      // the test's clock stands still, so move it on: the app ignores a second tap at the same moment
      await p.clock.setFixedTime(new Date(at('14:30').getTime() + 1000));
      await tap(p, '[data-id="td1"] .td-check');
    },
  },
  {
    id: 'Reminder time changed',
    moves: ['alarms', 'bell'],
    act: async (p) => {
      await dl(p, 'open', 'reminders');
      await tap(p, '#rem-modal .r4-rem[data-id="r1"]');
      await p.locator('input#re-time, #re-time input').first().fill('15:00');
      await tap(p, '#rem-modal [data-save="r1"]');
    },
  },
  {
    id: 'Goal +250 in Settings',
    moves: ['left', 'widget'],
    act: async (p) => {
      await toSettings(p);
      await tap(p, '#set-water-plus');
    },
  },
  {
    id: 'Name in Settings',
    short: true,
    moves: ['hello'],
    act: async (p) => {
      await toSettings(p);
      await p.locator('#set-name').fill('Ravi');
      await p.locator('#set-name').blur();
    },
  },
  {
    id: 'Another world',
    moves: ['world'],
    act: async (p) => {
      const w = await p.evaluate(() => (document.documentElement.dataset.world === 'ocean' ? 'forest' : 'ocean'));
      await toSettings(p);
      await tap(p, '#set-theme-row');
      await tap(p, `.wpk-b[data-theme="${w}"]`);
    },
  },
  {
    id: 'Previous design and back, with water in between',
    moves: WATER,
    act: async (p) => {
      await toSettings(p);
      await tap(p, '[data-design="classic"]');
      await tab(p, 'home');
      await expect(p.locator('#hx-ts-water')).toContainText('36%');
      await dl(p, 'take', [[ms('14:29'), 200]]);
      await expect(p.locator('#hx-ts-water')).toContainText('44%');
      await toSettings(p);
      await tap(p, '[data-design="worlds"]');
    },
  },
  {
    id: 'Customise Home hides to-dos and the week',
    short: true,
    moves: ['todos', 'week'],
    act: async (p) => {
      await tap(p, '#hx-customise');
      for (const c of ['todos', 'week']) await tap(p, `#hc-list [data-card="${c}"] .hc-sw`);
      await p.keyboard.press('Escape');
    },
  },
  {
    id: 'Body signal',
    moves: ['widget'],
    act: async (p) => {
      await dl(p, 'open', 'signal');
      await p.locator('#ur-quick input[type="range"]').focus();
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('ArrowRight');
    },
  },
  {
    id: 'Morning welcome: wake time',
    ls: { daily_log_morning_v1: '' },
    moves: ['extras', 'widget'],
    act: async (p) => {
      await dl(p, 'open', 'welcome', 3);
      for (const step of ['2', '3']) {
        if (await p.locator('#mw-bed').isVisible()) break;
        await p.locator(`[data-mw-go="${step}"]`).first().dispatchEvent('click');
        await p.waitForTimeout(500);
      }
      await p.locator('#mw-bed').fill('23:30', { force: true });
      await p.locator('#mw-wake').fill('07:40', { force: true });
      await p.locator('#mw-save').dispatchEvent('click');
      await p.waitForTimeout(800);
    },
  },
  {
    id: 'Check-in answered',
    moves: ['widget'],
    act: async (p) => {
      await tab(p, 'add');
      await tap(p, '#qa-modal .qa-t[data-qa="checkin"]');
      await p.locator('#ck').waitFor();
      for (let i = 0; i < 16; i++) {
        const done = p.locator('#ck [data-ck="close"]');
        if (await done.isVisible().catch(() => false)) {
          await done.dispatchEvent('click');
          break;
        }
        const live = p.locator('#ck .ck-card.live[data-card]');
        const pick = live
          .locator('.ck-face, .ck-cell, .ck-drop, .ck-opts [role="radio"], .ck-seg [role="radio"], .ck-chips button')
          .last();
        if (await pick.isVisible().catch(() => false)) await pick.dispatchEvent('click');
        await p.waitForTimeout(300);
        const next = live.locator('.ck-next');
        if (await next.isEnabled().catch(() => false)) await next.dispatchEvent('click');
        else await live.locator('.ck-skip').dispatchEvent('click');
        await p.waitForTimeout(450);
      }
    },
  },
  {
    id: 'Sync from another device',
    short: true,
    moves: [...WATER, 'todos', 'hello', 'alarms'],
    act: (p) =>
      dl(p, 'pull', {
        data: { ...data(), [DAY]: [...data()[DAY], e('rm', '14:10', 'water', 'water 700ml')] },
        settings: settings({
          name: 'Meera',
          todos: [
            { ...todo('td1', 'Call the bank', '17:00'), done: true, doneAt: ms('14:20') },
            todo('td3', 'Pay rent', ''),
          ],
        }),
        updated_at: new Date(ms('14:31')).toISOString(),
      }),
  },
  {
    id: 'Another tab saved',
    moves: WATER,
    act: async (p) => {
      const two = await p.context().newPage();
      await two.goto('/manifest.webmanifest');
      await poke(two, 'water');
      await p.waitForTimeout(500);
      await two.close();
    },
  },
  {
    id: 'Back in the app after a change',
    moves: WATER,
    act: async (p) => {
      await hide(p, false);
      await poke(p, 'water');
      await hide(p, true);
    },
  },
  {
    id: 'Weather turns to rain',
    short: true,
    moves: ['weather'],
    act: async (p) => {
      await hide(p, false);
      await poke(p, 'sky');
      await hide(p, true);
      await expect(p.locator('body')).toHaveAttribute('data-wx', 'rain');
    },
  },
  {
    id: 'Day turns to dusk',
    at: at('16:59'),
    moves: ['part'],
    short: true,
    clock: true,
    act: (p) => clockTo(p, at('17:01')),
  },
  // the page's day ends at 4 AM and it is "Good night" on both sides: only the alarms and the widget are redone
  { id: 'Midnight', at: at('23:59'), moves: [], act: (p) => clockTo(p, at('00:01', '2026-12-25')) },
  {
    id: 'The 4 AM day turn',
    short: true,
    at: at('03:59', '2026-12-25'),
    moves: ['ml', 'left', 'entries', 'widget', 'undo', 'hello'],
    act: (p) => clockTo(p, at('04:01', '2026-12-25')),
  },
  { id: 'Goal reached and all done', s: DONE, moves: [], only: true, act: (p) => p.waitForTimeout(100) },
];

test.use({ reducedMotion: 'reduce', timezoneId: 'Asia/Kolkata' });
test.describe.configure({ mode: 'parallel' });

for (const world of RUN)
  for (const row of ROWS.filter((r) => world === RUN[0] || process.env.FULL || r.short))
    test(`${world}: ${row.id}`, async ({ page }) => {
      test.setTimeout(150_000);
      const pushes: string[] = [];
      const now = row.at || at('14:30');
      await page.clock.install({ time: now });
      await page.clock.setFixedTime(now);
      await openSignedIn(
        page,
        {
          data: data(),
          settings: settings(row.s),
          extra: {
            daily_log_look_v1: 'worlds',
            daily_log_theme_v1: world,
            daily_log_morning_v1: DAY,
            dl_wp2_ci_skip: DAY,
            daily_log_push_v1: '1',
            ...row.ls,
          },
        },
        '/manifest.webmanifest',
      );
      // the website's alarm list (registered last, so it wins)
      await page.route('**/rest/v1/reminders**', async (r) => {
        const m = r.request().method();
        if (m === 'POST') pushes.push(r.request().postData() || '');
        if (m === 'DELETE') pushes.push('[]');
        await r.fulfill({
          status: m === 'POST' ? 201 : 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: '[]',
        });
      });
      await page.goto('/');
      await ready(page);
      test.skip(
        !(await page.locator('#wd-ml').count()) || !(await page.locator('#wd-next').count()),
        world + ' is not built yet',
      );

      const alarms = async (from: number) => {
        await page.waitForTimeout(4700);
        const l = pushes.slice(from);
        if (!l.length) return '';
        const rows = JSON.parse(l[l.length - 1]) as Record<string, unknown>[];
        return rows.map((r) => [r.due_at, r.title, r.body].join(' ')).join(' | ');
      };
      // The app sends its first alarm list 4 s after the last change made while it opens. On a slow run that lands
      // after the starting values were read, so "before" had no alarms and the first list looked like a change made
      // by the action (Delete, then Undo failed about 1 run in 5). Wait for that first list.
      await expect.poll(() => pushes.length, { timeout: 20_000 }).toBeGreaterThan(0);
      const before: Seen = {
        ...(await look(page)),
        widget: (await dl(page, 'widget')) as string,
        alarms: await alarms(0),
      };
      const mark = pushes.length;
      await row.act(page);
      await page.waitForTimeout(1300);
      await close(page);
      if (!(await page.locator('#world .wd').isVisible())) await home(page);
      const live: Seen = { ...(await look(page)), widget: (await dl(page, 'widgetSent')) as string };
      live.alarms = (await alarms(mark)) || before.alarms;
      await tab(page, 'history');
      await page.waitForTimeout(400);
      await home(page);
      const back = await look(page);
      const mark2 = pushes.length;
      await page.reload();
      await ready(page);
      if (row.id.startsWith('Weather')) await expect(page.locator('body')).toHaveAttribute('data-wx', 'rain'); // read 1.5 s after opening
      const truth: Seen = { ...(await look(page)), widget: (await dl(page, 'widget')) as string };
      truth.alarms = (await alarms(mark2)) || live.alarms;

      if (row.clock) for (const k of ['widget', 'alarms']) live[k] = truth[k] = before[k];
      expect(live, 'shown before the reload').toEqual(truth);
      expect({ ...back, widget: '', alarms: '' }, 'after leaving Home and coming back').toEqual({
        ...truth,
        widget: '',
        alarms: '',
      });
      const moved = Object.keys(truth).filter((k) => truth[k] !== before[k]);
      // a failure says what each moved value was before and after, and every alarm list that was sent
      const why =
        'what the action changed: ' +
        JSON.stringify(Object.fromEntries(moved.map((k) => [k, { before: before[k], after: truth[k] }]))) +
        ' | alarm lists sent: ' +
        JSON.stringify(pushes.map((x) => x.slice(0, 600)));
      expect(row.only ? moved.filter((k) => k !== 'widget') : moved, why).toEqual(expect.arrayContaining(row.moves));
      if (row.only)
        expect(
          moved.filter((k) => !['widget'].includes(k)),
          why,
        ).toEqual([]);
      const shown = Object.keys(truth).filter((k) => k !== 'widget' && k !== 'alarms');
      expect(shown.map((k) => truth[k]).join(' ')).not.toMatch(/NaN|undefined|null,|Invalid|12:00 am, now/);
    });
