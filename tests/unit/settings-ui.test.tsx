// jsdom render checks of the Settings page, its sheets (theme, backup), the Reminders sheet and the check-in cards.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { CheckinsLayer } from '../../src/features/checkins';
import { RemindersLayer } from '../../src/features/reminders';
import { SettingsPage } from '../../src/features/settings';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

async function click(el: Element | null) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
}
async function tick(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}
async function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  document.body.className = '';
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  store.data = {};
  store.settings = { onboarded: 'done', name: 'Asha Rao', profile: { wake: '06:30', bed: '23:00' } };
  store.emit();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('Settings page', () => {
  it('draws the old page and its rows', async () => {
    await mount(
      <>
        <SettingsPage />
        <RemindersLayer />
      </>,
    );
    expect($('#settings-modal').className).toContain('overlay as-page open');
    // a page, not a sheet: no sheet handle
    expect($('#settings-modal .sheet')).toBeNull();
    expect(document.body.classList.contains('set-page')).toBe(true);
    for (const id of [
      'set-quick',
      'acc-email',
      'set-name',
      'set-water-val',
      'set-rem-row',
      'set-theme-row',
      'set-backup-row',
      'set-signout-row',
    ])
      expect($('#' + id)).toBeTruthy();
    expect(($('#set-name') as HTMLInputElement).value).toBe('Asha Rao');
    // the Admin row only shows for an admin
    expect($('#set-admin-row')).toBeNull();
    // two taps to sign out: the first only arms it
    await click($('#set-signout-row'));
    expect($('#so-val').textContent).toBe('Tap again to confirm');
    await tick(4000);
    expect($('#so-val').textContent).toBe('This device');
  });

  it('theme switch changes the body class and the stored theme', async () => {
    await mount(
      <>
        <SettingsPage />
        <RemindersLayer />
      </>,
    );
    await click($('#set-theme-row'));
    expect(ui.isOpen('theme')).toBe(true);
    expect($('#theme-modal').classList.contains('open')).toBe(true);
    await click($('#theme-modal [data-theme="volcano"]'));
    expect(localStorage.getItem('daily_log_theme_v1')).toBe('volcano');
    expect(document.body.classList.contains('theme-volcano')).toBe(true);
    expect(ui.isOpen('theme')).toBe(false);
    await click($('#set-theme-row'));
    await click($('#theme-modal [data-theme="forest"]'));
    expect(document.body.classList.contains('theme-volcano')).toBe(false);
  });

  it('backup export downloads the old file name', async () => {
    const urls = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: urls, revokeObjectURL: vi.fn() });
    let name = '';
    const spy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    await mount(
      <>
        <SettingsPage />
        <RemindersLayer />
      </>,
    );
    await click($('#set-backup-row'));
    expect($('#backup-modal').classList.contains('open')).toBe(true);
    await click($('#export-btn'));
    expect(name).toBe('daily-log-backup-2026-12-12.json');
    expect(urls).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('Data group: Backup and restore, and "Show copy buttons" (off by default, saved in daily_log_copybtn_v1)', async () => {
    await mount(
      <>
        <SettingsPage />
        <RemindersLayer />
      </>,
    );
    const sw = $('#set-copy-sw') as HTMLInputElement;
    const g = sw.closest('.ds-group')!;
    expect(g.querySelector('.ds-group-title')!.textContent).toBe('Data');
    expect(g.querySelector('#set-backup-row')).toBeTruthy();
    expect(sw.closest('.ds-set-row')!.querySelector('.ds-set-label')!.textContent).toBe('Show copy buttons');
    expect(g.querySelector('.r4-note')!.textContent).toBe('Adds Copy today and Last 3 days to Home.');
    // moved out of the App group
    const app = $$('.ds-group').filter((x) => x.querySelector('.ds-group-title')?.textContent === 'App')[0];
    expect(app.querySelector('#set-backup-row')).toBeNull();
    expect(app.querySelector('#set-copy-sw')).toBeNull();
    expect(sw.checked).toBe(false);
    expect(document.body.classList.contains('no-copy')).toBe(true);
    await click(sw);
    expect(localStorage.getItem('daily_log_copybtn_v1')).toBe('on');
    expect(document.body.classList.contains('no-copy')).toBe(false);
    expect(($('#set-copy-sw') as HTMLInputElement).checked).toBe(true);
  });

  it('the search box filters the rows and hides the tiles and groups with nothing left', async () => {
    await mount(<SettingsPage />);
    expect($('#set-quick')).toBeTruthy();
    const box = $('.r4-search input') as HTMLInputElement;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(box, 'vibration');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect($('#set-hap-row')).toBeTruthy();
    expect($('#set-theme-row')).toBeNull();
    expect($('#set-quick')).toBeNull();
    expect($$('.ds-group-title').map((x) => x.textContent)).toEqual(['This phone']);
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(box, 'zzzz');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect($('.r4-empty')).toBeTruthy();
  });
});

describe('Reminders sheet', () => {
  it('adds, edits, turns off and deletes an own reminder', async () => {
    await mount(<RemindersLayer />);
    await act(async () => ui.open('reminders'));
    expect($('#rem-modal .sheet').getAttribute('aria-label')).toBe('Reminders');
    expect($('#rem-list').textContent).toContain('None yet');
    expect($('#rem-mode [data-m="smart"]').className).toBe('on');
    expect($('#rem-wp-val').textContent).toBe('Set up');
    // add with Mon + Wed
    ($('#rem-label') as HTMLInputElement).value = 'Take vitamins';
    ($('#rem-time') as HTMLInputElement).value = '09:00';
    await click($('#rem-days [data-d="1"]'));
    await click($('#rem-days [data-d="3"]'));
    expect($('#rem-days [data-d="1"]').className).toContain('on');
    await click($('#rem-add'));
    const list = store.settings.reminders?.custom || [];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ label: 'Take vitamins', time: '09:00', days: [1, 3], on: true });
    expect(($('#rem-label') as HTMLInputElement).value).toBe('');
    const row = $('.r4-rem');
    expect(row.getAttribute('aria-label')).toBe('Edit reminder Take vitamins');
    expect(row.querySelector('small')?.textContent).toBe('Mon, Wed · next Mon');
    // turn it off
    await act(async () => {
      (row.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
    });
    expect(store.settings.reminders?.custom?.[0].on).toBe(false);
    expect($('.r4-rem').className).toContain(' off');
    // edit: Save turns it back on
    await click($('.r4-rem b'));
    expect($('#re-label')).toBeTruthy();
    ($('#re-label') as HTMLInputElement).value = 'Vitamin D';
    await click($('[data-save]'));
    expect(store.settings.reminders?.custom?.[0]).toMatchObject({ label: 'Vitamin D', on: true });
    // delete takes two taps
    await click($('.r4-rem'));
    await click($('[data-del]'));
    expect($('[data-del]').textContent).toBe('Tap again');
    await click($('[data-del]'));
    expect(store.settings.reminders?.custom).toEqual([]);
  });

  it('"after lunch" in the words links it to the meal: pick the gap, no clock time', async () => {
    await mount(<RemindersLayer />);
    await act(async () => ui.open('reminders'));
    const all = (q: string) => Array.from(document.querySelectorAll(q)).map((b) => b.textContent);
    const typeIn = async (el: Element, v: string) => {
      await act(async () => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    expect(document.querySelector('#rem-meal')).toBeNull();
    await typeIn($('#rem-label'), 'Vitamin D after lunch');
    expect($('#rem-meal')).toBeTruthy();
    expect(document.querySelector('#rem-time')).toBeNull();
    expect($('#rem-meal [data-meal="lunch"]').className).toContain('on');
    expect($('#rem-meal [data-gap="20"]').className).toContain('on');
    expect(all('#rem-meal [data-gap]')).toEqual(['15 min', '20 min', '30 min']);
    await click($('#rem-meal [data-gap="30"]'));
    await click($('#rem-add'));
    const x = store.settings.reminders?.custom?.[0];
    expect(x).toMatchObject({ label: 'Vitamin D', time: '13:30', meal: { meal: 'lunch', rel: 'after', gap: 30 } });
    expect($('.r4-rem b').textContent).toBe('13:30');
    expect($('.r4-rem small').textContent).toMatch(/^30 min after lunch · Every day/);
    // edit: before dinner, 45 min; the gap choices change with the side
    await click($('.r4-rem b'));
    await click($('#re-meal [data-meal="dinner"]'));
    await click($('#re-meal [data-rel="before"]'));
    expect(all('#re-meal [data-gap]')).toEqual(['15 min', '30 min', '45 min']);
    await click($('#re-meal [data-gap="45"]'));
    await click($('[data-save]'));
    expect(store.settings.reminders?.custom?.[0]).toMatchObject({
      time: '19:45',
      meal: { meal: 'dinner', rel: 'before', gap: 45 },
    });
    // back to a clock time
    await click($('.r4-rem b'));
    await click($('[data-meal-off]'));
    ($('#re-time') as HTMLInputElement).value = '07:00';
    await click($('[data-save]'));
    expect(store.settings.reminders?.custom?.[0].meal).toBeUndefined();
    expect(store.settings.reminders?.custom?.[0].time).toBe('07:00');
  });

  it('water mode and old water switch', async () => {
    await mount(<RemindersLayer />);
    await act(async () => ui.open('reminders'));
    await click($('#rem-mode [data-m="120"]'));
    expect(store.settings.reminders?.water).toEqual({ on: true, mode: '120' });
    expect($('#rem-smart-note').textContent).toMatch(/every 2 hour/);
    await act(async () => {
      ($('#rem-water') as HTMLInputElement).click();
    });
    expect(store.settings.reminders?.water?.on).toBe(false);
    await click($('#rem-close'));
    expect(ui.isOpen('reminders')).toBe(false);
  });
});

describe('Check-in cards', () => {
  it('morning deck: one-tap answers move on, Skip, Finish, done card', async () => {
    await mount(<CheckinsLayer />);
    await act(async () => ui.open('checkin', 'wake'));
    expect($('#ck').dataset.slot).toBe('wake');
    expect(document.body.classList.contains('ck-open')).toBe(true);
    expect($('.ck-count').textContent).toBe('1 of 8');
    expect($('.ck-pill').textContent).toBe('Morning check-in');
    expect($$('.ck-card.back')).toHaveLength(2);
    expect($('.ck-hint').textContent).toBe('Swipe a card to skip it');
    expect($$('.ck-face')).toHaveLength(5);
    // a face: answer, then moves on after 380 ms + the 230 ms fly
    await click($$('.ck-face')[1]);
    expect($$('.ck-face')[1].className).toBe('ck-face on');
    await tick(380);
    expect($('.ck-card[data-card]').classList.contains('fly-r')).toBe(true);
    await tick(230);
    expect($('.ck-count').textContent).toBe('2 of 8');
    expect($('.ck-card[data-card]').dataset.card).toBe('recovery');
    // skip the rest up to meds
    for (let k = 0; k < 6; k++) {
      await click($('.ck-skip'));
      await tick(230);
    }
    expect($('.ck-card[data-card]').dataset.card).toBe('meds');
    expect($('.ck-next').textContent).toBe('Finish');
    await click($('.ck-next'));
    await tick(230);
    expect($('.ck-count').textContent).toBe('Done');
    expect($('.ck-done h3').textContent).toBe('You are set for today, Asha');
    const day = store.settings.checkins?.['2026-12-12'];
    expect(day?.wake).toMatchObject({ sleep: 1 });
    // sleep answer reached the water plan check-in
    expect((store.settings.wp2 as { ci?: Record<string, { sleep?: number }> }).ci?.['2026-12-12']?.sleep).toBe(0);
    await click($('.ck-done .ck-next'));
    await tick(250);
    expect($('#ck')).toBeNull();
    expect(document.body.classList.contains('ck-open')).toBe(false);
  });

  it('Later snoozes the slot for 45 minutes', async () => {
    await mount(<CheckinsLayer />);
    await act(async () => ui.open('checkin', { slot: 'lunch' }));
    expect($('#ck').dataset.slot).toBe('lunch');
    expect($('.ck-card[data-card]').dataset.card).toBe('food_breakfast');
    // food: chip on, Next enabled
    expect(($('.ck-next') as HTMLButtonElement).disabled).toBe(true);
    await click($('.ck-chip[data-food]'));
    expect(($('.ck-next') as HTMLButtonElement).disabled).toBe(false);
    await click($('.ck-later'));
    const z = JSON.parse(localStorage.getItem('dl_ck_snooze') || 'null');
    expect(z).toMatchObject({ day: '2026-12-12', slot: 'lunch' });
    expect(z.until - NOW.getTime()).toBe(45 * 60000);
  });
});
