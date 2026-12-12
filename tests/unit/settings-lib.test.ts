// Phase 4 lib additions for Settings, Categories, Backup texts and the alerts switch.
import { describe, expect, it } from 'vitest';
import * as st from '../../src/lib/settings/settings';
import * as ce from '../../src/lib/settings/categoriesEdit';
import { BACKUP_TEXTS, storageStatusText } from '../../src/lib/backup/backup';
import { b64ToBytes, PUSH_TOASTS, pushChecked, subscribedHere, TEST_ALERT, VAPID_PUB } from '../../src/lib/reminders';
import type { AllData, Settings } from '../../src/lib/storage/types';

describe('settings rows (phase 4)', () => {
  it('sign out, account, small row texts', () => {
    expect(st.SIGNOUT).toEqual({
      idle: 'This device',
      arm: 'Tap again to confirm',
      busy: 'Signing out...',
      armMs: 4000,
    });
    expect(st.accountName('a@b.c')).toBe('a@b.c');
    expect(st.accountName(null)).toBe('Signed in');
    expect(st.soundOn('on')).toBe(true);
    expect(st.soundOn(null)).toBe(false);
    expect(st.onOff(true)).toBe('On');
    expect(st.onOff(false)).toBe('Off');
    expect(st.bottleRowText(0)).toBe('Not set');
    expect(st.bottleRowText(750)).toBe('750 ml');
    expect(st.memRowText(0)).toBe('Nothing yet');
    expect(st.memRowText(1)).toBe('1 thing');
    expect(st.memRowText(3)).toBe('3 things');
    expect(st.catsRowText(0)).toBe('Add, rename, hide');
    expect(st.catsRowText(2)).toBe('2 of your own');
    expect(st.APP_BUILD).toBe('Version 63');
  });
  it('AI status and diagnosis', () => {
    expect(st.aiStatusText(true)).toBe('AI is ON for your account (server).');
    expect(st.aiStatusText(false)).toMatch(/OFF/);
    expect(st.diagLines(null, false)).toEqual([{ ok: false, text: 'Not signed in' }]);
    const l = st.diagLines({ email: 'a@b.c', status: 'pending', ai: false, admin: false }, false);
    expect(l.map((x) => x.ok)).toEqual([true, false, false, false]);
    expect(l[0].text).toBe('Signed in as a@b.c');
    expect(l[2].text).toMatch(/admin must turn it on/);
    const ok = st.diagLines({ email: 'a@b.c', status: 'approved', ai: false, admin: true }, true);
    expect(ok.every((x) => x.ok)).toBe(true);
    expect(st.diagCallLine(true, 'server', 1.234, '')).toEqual({ ok: true, text: 'AI call worked via server (1.2 s)' });
    expect(st.diagCallLine(false, '', 0, '')).toEqual({ ok: false, text: 'AI call failed: no answer' });
  });
  it('AI more switches and check-in slots', () => {
    const m = st.aiMoreModel({});
    expect(m.look).toBe('dark');
    expect(m.chat.map((x) => [x.id, x.on])).toEqual([
      ['ai-set-start', true],
      ['ai-set-speak', false],
      ['ai-set-water', true],
    ]);
    expect(m.checkins.every((x) => x.on)).toBe(true);
    const s1 = st.applyAiSwitch({}, 'ai-set-ck-meals', false);
    expect(s1.checkinSlots).toEqual({ breakfast: false, lunch: false, dinner: false });
    expect(st.aiMoreModel(s1).checkins.find((x) => x.id === 'ai-set-ck-meals')?.on).toBe(false);
    expect(st.applyAiSwitch({}, 'ai-set-speak', true).aiSpeak).toBe(true);
    expect(st.applyAiSwitch({}, 'ai-set-ck', false).checkinCards).toBe(false);
    // always writes checkinSlots, like the old handler
    expect(st.applyAiSwitch({}, 'ai-set-start', false).checkinSlots).toEqual({});
    expect(st.aiMoreModel({ aiLook: 'light' }).look).toBe('light');
  });
  it('wp2 box note and times', () => {
    expect(st.wp2SetNote(true, 500, 120)).toBe(
      'Hourly sips that adjust after every drink, up to 500 ml an hour, none in the last 2 hours before bed. Off brings back the old plan.',
    );
    expect(st.wp2SetNote(false, 500, 120)).toBe('Set your wake and sleep times below to turn this on.');
    const s: Settings = { profile: { bed: '23:00' }, mealTimes: { lunch: '13:00' } };
    expect(st.applyWp2Time(s, 'wp2-wake', '06:00').profile).toEqual({ bed: '23:00', wake: '06:00' });
    expect(st.applyWp2Time(s, 'wp2-dinner', '20:00').mealTimes).toEqual({ lunch: '13:00', dinner: '20:00' });
  });
});

describe('categories sheet', () => {
  it('hide, rename, delete, add', () => {
    expect(ce.setCatHidden({ catHidden: ['food'] }, 'food', true).catHidden).toEqual([]);
    expect(ce.setCatHidden({}, 'sleep', false).catHidden).toEqual(['sleep']);
    expect(ce.renameCat({}, 'food', '  Meals and snacks for the whole day ').catNames).toEqual({
      food: 'Meals and snacks for the',
    });
    expect(ce.renameCat({ catNames: { food: 'X' } }, 'food', '  ').catNames).toEqual({});
    expect(ce.deleteConfirmText('Gym')).toBe('Delete "Gym"? Its entries move to Notes.');
    const data: AllData = { '2026-12-12': [{ id: '1', text: 'run', cat: 'c_gym1', time: '07:00', createdAt: 1 }] };
    const del = ce.deleteCat(
      data,
      { catCustom: [{ id: 'c_gym1', name: 'Gym', color: 'x', keywords: ['gym'] }] },
      'c_gym1',
    );
    expect(del.data['2026-12-12'][0].cat).toBe('notes');
    expect(del.settings.catCustom).toEqual([]);
    expect(ce.addCat({}, '  ', '', 'c')).toEqual({ ok: false, toast: 'Give it a name first' });
    const r = ce.addCat({}, 'Gym Time!', ' Lift, RUN ,', 'c', () => 0.5);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.toast).toBe('Added Gym Time!');
      expect(r.settings.catCustom).toEqual([
        { id: 'c_gymtime550', name: 'Gym Time!', color: 'c', keywords: ['lift', 'run'] },
      ]);
      expect(ce.addCat(r.settings, 'gym time!', '', 'c')).toEqual({ ok: false, toast: 'That name already exists' });
    }
    expect(ce.addCat({}, 'Read', '', 'c', () => 0).ok && ce.addCat({}, 'Read', '', 'c', () => 0)).toMatchObject({
      settings: { catCustom: [{ keywords: ['read'], id: 'c_read100' }] },
    });
  });
});

describe('backup texts', () => {
  it('storage status and toasts', () => {
    expect(storageStatusText(true)).toMatch(/ON/);
    expect(storageStatusText(false)).toMatch(/not guaranteed/);
    expect(BACKUP_TEXTS.downloaded).toBe('Backup downloaded');
    expect(BACKUP_TEXTS.imported).toBe('Backup imported!');
  });
});

describe('alerts switch', () => {
  it('shows on only when turned on here and allowed', () => {
    expect(subscribedHere('1')).toBe(true);
    expect(subscribedHere(null)).toBe(false);
    expect(pushChecked(true, false, 'granted')).toBe(true);
    expect(pushChecked(true, false, 'default')).toBe(false);
    expect(pushChecked(true, true, null)).toBe(true);
    expect(pushChecked(false, true, 'granted')).toBe(false);
    expect(PUSH_TOASTS.turnOnFirst).toBe('Turn on alerts first');
    expect(TEST_ALERT.body).toBe('Alerts work on this phone.');
  });
  it('decodes the VAPID key (65 byte P-256 point)', () => {
    const b = b64ToBytes(VAPID_PUB);
    expect(b.length).toBe(65);
    expect(b[0]).toBe(4);
    expect(Array.from(b64ToBytes('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(b64ToBytes('_-8'))).toEqual([255, 239]);
  });
});
