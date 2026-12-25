// Every living world on hard days: sizes, settings, odd saved values, hands and keyboards. One world: WORLD=ocean.
import { expect, test, type Page } from '@playwright/test';
import { toSettings } from '../helpers';
import { a11yFaults, background, expectMl, layoutFaults, moving, restart, savedMl, watchErrors } from './check';
import { entry, NOW, openWorld, SEEDS, WORLDS, type SeedName } from './seed';

const ONLY = process.env.WORLD;
const RUN = WORLDS.filter((w) => !ONLY || ONLY.split(',').includes(w));
if (!RUN.length) throw new Error('WORLD must be one of ' + WORLDS.join(', '));
const DAY = '2026-12-24';
const S = 'daily_log_settings_v1';
const D = 'daily_log_data_v1';

test.use({ timezoneId: 'Asia/Kolkata', hasTouch: true });
test.describe.configure({ timeout: 90_000 });
test.beforeEach(async ({ page }) => {
  await page.route(/open-meteo|googleapis|gstatic/, (r) => r.abort());
});

const size = async (page: Page, width: number, height = 844) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(150);
};
/** the world is there, and it is not the previous design */
const worldOn = async (page: Page, w: string) => {
  await expect(page.locator('.wd-' + w)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('html')).toHaveAttribute('data-look', 'worlds');
};

for (const world of RUN)
  test.describe(world, () => {
    let errors: string[] = [];
    test.beforeEach(({ page }) => {
      errors = watchErrors(page);
    });
    test.afterEach(() => {
      expect(errors, 'errors in the page').toEqual([]);
    });
    const open = async (page: Page, seed: SeedName = 'normal', extra: Record<string, string> = {}) => {
      await openWorld(page, world, seed, extra);
      await worldOn(page, world);
      await page.waitForTimeout(400);
    };

    for (const seed of ['empty', 'normal', 'full'] as const)
      test(`${seed} day on every screen size`, async ({ page }) => {
        await open(page, seed);
        const bad: Record<string, string[]> = {};
        for (const [w, h] of [
          [320, 844],
          [360, 780],
          [390, 600],
          [412, 915],
          [480, 960],
          [1280, 800],
        ]) {
          await size(page, w, h);
          const f = await layoutFaults(page);
          if (f.length) bad[w + 'x' + h] = f;
        }
        await size(page, 390);
        const a = await a11yFaults(page);
        if (a.length) bad.names = a;
        // the whole scene is laid out at 390 px and gets smaller with the phone
        await size(page, 360, 780);
        const s = (await a11yFaults(page, 40)).filter((x) => !a.length && x.startsWith('small'));
        if (s.length) bad['tap targets at 360'] = s;
        expect(bad).toEqual({});
      });

    test('dark, large and extra large text', async ({ page }) => {
      const bad: Record<string, string[]> = {};
      await open(page, 'full', { daily_log_ds_v1: '{"mode":"dark"}', daily_log_ts_v1: 'xl' });
      await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
      for (const ts of ['xl', 'l']) {
        await restart(page, { daily_log_ts_v1: ts });
        await worldOn(page, world);
        await expect(page.locator('body')).toHaveAttribute('data-ts', ts);
        for (const w of [320, 390]) {
          await size(page, w);
          const f = await layoutFaults(page);
          if (f.length) bad[ts + ' ' + w] = f;
        }
      }
      expect(bad).toEqual({});
    });

    test('all parts of the day, all weather', async ({ page }) => {
      await open(page);
      const stage = page.locator('.wd-' + world);
      const bad: Record<string, string[]> = {};
      const look = async (k: string) => {
        const f = await layoutFaults(page);
        if (f.length) bad[k] = f;
      };
      for (const [part, at] of [
        ['day', '14:31'],
        ['dusk', '18:10'],
        ['night', '22:15'],
        ['dawn', '05:30'],
      ] as const) {
        const day = part === 'dawn' ? '2026-12-25' : DAY;
        await page.clock.setSystemTime(new Date(`${day}T${at}:00+05:30`));
        await background(page);
        await expect(stage).toHaveAttribute('data-part', part);
        await look(part);
      }
      for (const [wx, code, shown] of [
        ['drizzle', 51, 'rain'],
        ['rain', 63, 'rain'],
        ['storm', 95, 'storm'],
        ['snow', 73, 'snow'],
        ['fog', 45, 'fog'],
        ['cloud', 3, 'cloud'],
        ['clear', 0, null],
      ] as const) {
        // as Settings > Weather sky saved it, read again at the start
        await restart(page, {
          [S]: JSON.stringify({ ...SEEDS.normal.settings, weather: { on: true } }),
          daily_log_wx_v1: JSON.stringify({ lat: 19, lon: 73, t: Date.parse(NOW) + 864e5, code, temp: 24 }),
        });
        await worldOn(page, world);
        if (shown) await expect(stage).toHaveAttribute('data-weather', shown);
        else await expect(stage).not.toHaveAttribute('data-weather', /./);
        await look(wx);
      }
      expect(bad).toEqual({});
    });

    test('calm motion: nothing moves, numbers still change', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page);
      expect(await moving(page)).toBe(0);
      await page.locator('[data-add="250"]').click();
      await expectMl(page, 1500);
      await page.waitForTimeout(300);
      expect(await moving(page)).toBe(0);
      expect(await layoutFaults(page)).toEqual([]);
    });

    test('moves only while someone can see it', async ({ page }) => {
      await open(page);
      expect(await moving(page)).toBeGreaterThan(0);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      // a gust or a count that had begun may finish; the endless ones stop
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.getAnimations().filter((a) => {
                const e = a.effect as KeyframeEffect;
                return (
                  a.playState === 'running' && e.getTiming().iterations === Infinity && e.target?.closest('#world')
                );
              }).length,
          ),
        )
        .toBe(0);
    });

    test('small and very large goals, past the goal', async ({ page }) => {
      await open(page);
      // the app keeps a goal between 500 and 6,000 ml
      for (const [goal, left] of [
        [500, /goal reached/i],
        [10000, /4,750/],
      ] as const) {
        await restart(page, { [S]: JSON.stringify({ ...SEEDS.normal.settings, waterTarget: goal }) });
        await worldOn(page, world);
        await expectMl(page, 1250);
        await expect(page.locator('#wd-left')).toContainText(left);
        expect(await layoutFaults(page)).toEqual([]);
        await page.locator('[data-add="500"]').click();
        await expectMl(page, 1750);
        await page.locator('#wd-undo').click();
        await expectMl(page, 1250);
      }
      // a lakh is written the Indian way
      const lakh = { id: 'x', time: '09:00', cat: 'water', text: '123456 ml', createdAt: 1 };
      await restart(page, { [D]: JSON.stringify({ [DAY]: [lakh] }) });
      await worldOn(page, world);
      await expect(page.locator('#wd-ml')).toContainText('1,23,456');
      expect(await layoutFaults(page)).toEqual([]);
    });

    test('odd and broken saved values', async ({ page }) => {
      await open(page);
      const w = (text: unknown, id = 'x') => ({ id, time: '09:00', cat: 'water', text, createdAt: 1 });
      const cases: Record<string, [data: string, settings: string]> = {
        'zero and minus': [JSON.stringify({ [DAY]: [w('0 ml'), w('-300 ml', 'y')] }), '{"waterTarget":0}'],
        'minus goal': ['{}', '{"waterTarget":-500}'],
        'words for numbers': [JSON.stringify({ [DAY]: [w('some ml'), w('lots', 'y')] }), '{"waterTarget":"abc"}'],
        nothing: ['null', 'null'],
        'not json': ['{bad', '{bad'],
        'times gone wrong': [
          JSON.stringify({
            [DAY]: [
              { ...w('200 ml'), time: '' },
              { ...w('Tea', 'y'), cat: 'nope', time: '99:99' },
            ],
          }),
          '{"name":12345,"todos":[{"id":"a","text":"","when":"today","due":"2026-12-24","time":"","done":false}]}',
        ],
        'cards list broken': ['{}', '{"homeLayout":{"order":"x","hidden":["nope"]}}'],
      };
      const bad: Record<string, string[]> = {};
      for (const [name, [d, s]] of Object.entries(cases)) {
        await restart(page, { [D]: d, [S]: s });
        await expect(page.locator('#world, #hx, #app-crash').first()).toBeVisible({ timeout: 15000 });
        if (!(await page.locator('.wd-' + world).count())) {
          bad[name] = ['the world is not there'];
          continue;
        }
        const f = await layoutFaults(page);
        if (!/^[\d,]+( ?ml)?$/.test((await page.locator('#wd-ml').innerText()).trim())) f.push('the big number');
        if (f.length) bad[name] = f;
      }
      expect(bad).toEqual({});
    });

    test('Hindi, Marathi, emoji and words without spaces', async ({ page }) => {
      const texts = [
        'आज सकाळी लवकर उठून व्यायाम केला आणि नंतर पोहे खाल्ले',
        'दोपहर में दाल चावल, रोटी और थोड़ी सी मिठाई खाई',
        '👨‍👩‍👧‍👦🎉🥳 party 🍕🍕🍕',
        'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch',
        '<b>bold</b> & "quotes"',
      ];
      await open(page, 'empty', {
        [D]: JSON.stringify({ [DAY]: texts.map((t, i) => entry('e' + i, '0' + (6 + i) + ':10', 'food', t)) }),
        [S]: JSON.stringify({
          ...SEEDS.empty.settings,
          name: 'अथर्व माने',
          todos: texts.map((text, i) => ({
            id: 't' + i,
            text,
            when: 'today',
            due: DAY,
            time: i ? '' : '19:00',
            done: false,
            createdAt: i,
          })),
        }),
      });
      await expect(page.locator('#world')).toContainText('अथर्व माने');
      await expect(page.locator('[data-entry="e0"]')).toContainText('सकाळी');
      await expect(page.locator('#world')).toContainText('<b>bold</b>');
      const bad: Record<string, string[]> = {};
      for (const w of [320, 390]) {
        await size(page, w);
        const f = await layoutFaults(page);
        if (f.length) bad[w] = f;
      }
      expect(bad).toEqual({});
    });

    test('keyboard only', async ({ page }) => {
      await open(page);
      const press = async (sel: string, key: string) => {
        await page.locator(sel).focus();
        await page.keyboard.press(key);
      };
      await press('[data-add="250"]', 'Enter');
      await expectMl(page, 1500);
      await press('[data-add="100"]', 'Space');
      await expectMl(page, 1600);
      await press('#wd-undo', 'Enter');
      await expectMl(page, 1500);
      const box = page.locator('[data-id="t1"] .td-check');
      await box.focus();
      await page.keyboard.press('Space');
      await expect(box).toHaveAttribute('aria-checked', 'true');
      // Tab goes through the scene, and what has the focus can be seen
      await page.locator('#hx-bell').focus();
      const lost: string[] = [];
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => {
          const e = document.activeElement as HTMLElement;
          if (!e.closest('#world')) return '';
          const c = getComputedStyle(e);
          const ring = (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none';
          const q = e.getBoundingClientRect();
          const on = q.bottom > 0 && q.top < innerHeight;
          return ring && on ? '' : (e.id || e.className) + (ring ? '' : ' has no ring') + (on ? '' : ' is off screen');
        });
        if (r) lost.push(r);
      }
      expect(lost).toEqual([]);
    });

    test('quick double taps, tabs there and back, the background', async ({ page }) => {
      await open(page);
      await page.locator('[data-add="250"]').dblclick();
      await expectMl(page, await savedMl(page));
      expect([1500, 1750]).toContain(await savedMl(page));
      for (const n of [100, 200, 500]) await page.locator(`[data-add="${n}"]`).click();
      const ml = await savedMl(page);
      await expectMl(page, ml);
      const undo = page.locator('#wd-undo');
      await undo.click();
      await expectMl(page, ml - 500);

      for (const tab of ['water', 'history', 'more', 'water', 'home']) {
        await page.locator(`#tabbar [data-tab="${tab}"]`).click();
        if (tab === 'water') {
          await expect(page.locator('#world-water')).toBeVisible();
          await page.waitForTimeout(400);
          expect(await layoutFaults(page, '#world-water'), 'Water page').toEqual([]);
        } else if (tab !== 'home') await expect(page.locator('#world')).toHaveCount(0);
      }
      await worldOn(page, world);
      await expectMl(page, ml - 500);
      await expect(page.locator('#world')).toHaveCount(1);

      // the widget added water while the app was away
      await background(page, () => {
        const d = JSON.parse(localStorage.getItem('daily_log_data_v1')!);
        d['2026-12-24'].push({ id: 'wg', time: '14:32', cat: 'water', text: '300 ml', createdAt: Date.now() });
        localStorage.setItem('daily_log_data_v1', JSON.stringify(d));
      });
      await expectMl(page, ml - 200);
    });

    test('Customise Home opens over the tabs; hidden cards leave no hole', async ({ page }) => {
      await open(page);
      await page.locator('#hx-customise').click();
      const sheet = page.locator('#hx-custom-sheet .ds-sheet');
      await expect(sheet).toBeVisible();
      await page.waitForTimeout(500);
      const over = await sheet.evaluate((e) => {
        const r = e.getBoundingClientRect();
        const hit = document.elementFromPoint(innerWidth / 2, innerHeight - 20);
        return { width: Math.round(r.width), inScene: !!e.closest('#world'), top: !!hit && e.contains(hit) };
      });
      expect(over).toEqual({ width: 390, inScene: false, top: true });
      const sw = sheet.locator('.hc-sw');
      for (let i = 0; i < (await sw.count()); i++) await sw.nth(i).click();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      expect(await layoutFaults(page)).toEqual([]);
      await expect(page.locator('[data-add="250"]')).toBeVisible();
      await toSettings(page);
      await expect(page.locator('#settings-modal, #set-adv-row').first()).toBeVisible();
    });
  });

test('the checks themselves find a fault when there is one', async ({ page }) => {
  await openWorld(page, RUN[0]);
  await worldOn(page, RUN[0]);
  await page.evaluate(() => {
    const at = document.querySelector('#wd-left')!.getBoundingClientRect();
    const add = (html: string, css: string) =>
      (document.querySelector('#world') as HTMLElement).insertAdjacentHTML(
        'beforeend',
        `<div style="position:absolute;${css}">${html}</div>`,
      );
    add('NaN over it', `left:${at.left}px;top:${at.top + scrollY}px;width:200px`);
    add('last line', 'bottom:0;left:0');
    add('<button style="width:20px;height:20px"></button>', 'top:0;left:0');
  });
  const f = (await layoutFaults(page)).join('\n');
  expect(f).toContain('over each other');
  expect(f).toContain('broken value');
  expect(f).toContain('behind the tab bar');
  const a = (await a11yFaults(page)).join('\n');
  expect(a).toContain('no name');
  expect(a).toContain('small (20x20)');
});
