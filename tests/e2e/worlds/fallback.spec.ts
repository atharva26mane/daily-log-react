// The way back to the previous design, on the real build: worlds that crash or do not load, the link, the switch.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { watchErrors } from './check';
import { openWorld, WORLDS } from './seed';

test.use({ timezoneId: 'Asia/Kolkata' });
test.beforeEach(({ page }) => page.route(/open-meteo|googleapis|gstatic/, (r) => r.abort()));

/** The built file that holds a source file (from its source map). */
function fileOf(src: string): string {
  const dir = 'dist/assets/';
  if (!existsSync(dir)) throw new Error('build first: npx vite build');
  const m = readdirSync(dir).find(
    (f) =>
      f.endsWith('.js.map') &&
      (JSON.parse(readFileSync(dir + f, 'utf8')).sources as string[]).some((s) => s?.endsWith(src)),
  );
  if (!m) throw new Error('no built file for ' + src);
  return m.replace(/\.map$/, '');
}
const js = (body: string) => ({ contentType: 'text/javascript', body });
/** An element whose ref throws: it draws, then breaks once it is in the page. */
const LATE = `export default () => ({ $$typeof: Symbol.for('react.transitional.element'), type: 'div', key: null,
  props: { ref: () => { throw new Error('late') } }, _owner: null, _store: {} })`;

const alarms = (page: Page) =>
  page.evaluate(() => (window as unknown as { __dl: { schedule(): string } }).__dl.schedule());
const saved = (page: Page) =>
  page.evaluate(() => localStorage.getItem('daily_log_data_v1')! + localStorage.getItem('daily_log_settings_v1'));

const previous = async (page: Page) => {
  await expect(page.locator('#hx')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('html')).toHaveAttribute('data-look', 'classic');
  await expect(page.locator('#world, #app-crash')).toHaveCount(0);
};

for (const world of WORLDS)
  test(`${world} crashes: previous design with the same day, alerts the same, Try again`, async ({ page }) => {
    await openWorld(page, world);
    await expect(page.locator('.wd-' + world)).toBeVisible();
    // two marks are saved a moment after opening: the first badge, and that this is not a new person
    await expect
      .poll(async () => /"badges"/.test(await saved(page)) && /"onboarded"/.test(await saved(page)))
      .toBe(true);
    const before = { alarms: await alarms(page), saved: await saved(page) };
    const url = '**/assets/' + fileOf(`features/worlds/${world}/index.tsx`);
    await page.route(url, (r) => r.fulfill(js('export default () => { throw new Error("boom") }')));
    await page.reload();
    await previous(page);
    await expect(page.getByText('Something went wrong here')).toBeVisible();
    expect({ alarms: await alarms(page), saved: await saved(page) }).toEqual(before);
    // it works there, and stays there on the other tabs
    await page.locator('#tabbar [data-tab="water"]').click();
    await expect(page.locator('#world-water')).toHaveCount(0);
    await page.locator('#tabbar [data-tab="home"]').click();
    await previous(page);
    // the saved choice was not changed: the next start tries the world again
    await page.unroute(url);
    await page.reload();
    await expect(page.locator('.wd-' + world)).toBeVisible();
  });

test('breaks after it was drawn', async ({ page }) => {
  await page.route('**/assets/' + fileOf('features/worlds/forest/index.tsx'), (r) => r.fulfill(js(LATE)));
  await openWorld(page, 'forest');
  await previous(page);
});

test('files missing after an update: tried twice, previous design, Try again brings the world', async ({ page }) => {
  let asked = 0;
  let gone = true;
  await page.route('**/assets/' + fileOf('features/worlds/ocean/index.tsx'), (r) => {
    if (r.request().resourceType() === 'script') asked++;
    return gone ? r.abort() : r.continue();
  });
  await openWorld(page, 'ocean');
  await previous(page);
  expect(asked).toBeGreaterThanOrEqual(2);
  gone = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.wd-ocean')).toBeVisible();
});

test('no world file loads at all: Home and Water still open', async ({ page }) => {
  await page.route('**/assets/' + fileOf('features/worlds/index.tsx'), (r) => r.abort());
  await openWorld(page, 'monsoon');
  await expect(page.locator('#hx, #app-crash').first()).toBeVisible({ timeout: 20000 });
  await previous(page);
  await page.locator('#tabbar [data-tab="water"]').click();
  await expect(page.locator('#app-crash')).toHaveCount(0);
  await expect(page.locator('#main-screen')).toBeVisible();
});

test('the Water world breaks: previous Water page', async ({ page }) => {
  await page.route('**/assets/' + fileOf('features/worlds/water/index.tsx'), (r) =>
    r.fulfill(js('export default () => { throw new Error("boom") }')),
  );
  await openWorld(page, 'forest');
  await page.locator('#tabbar [data-tab="water"]').click();
  await expect(page.locator('#main-screen')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'classic');
});

test('?look=classic turns the previous design on and it stays; go=classic too', async ({ page }) => {
  const errors = watchErrors(page);
  await openWorld(page, 'forest');
  await expect(page.locator('.wd-forest')).toBeVisible();
  await page.goto('/?look=classic');
  await previous(page);
  expect(page.url()).not.toContain('look');
  await page.reload();
  await previous(page);
  await page.evaluate(() => localStorage.setItem('daily_log_look_v1', 'worlds'));
  await page.goto('/?go=classic');
  await previous(page);
  expect(errors).toEqual([]);
});
