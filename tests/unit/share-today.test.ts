// "Share today" picture (ask "Simpler screens and More tab", part 7): the words and numbers on the card, the text
// fitting, and the share / save paths on the website and the phone app.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupMl, lastNightSleep, todayCard, todayFileName, TODAY_H, TODAY_W } from '../../src/lib/share/todayCard';
import type { AllData, Settings } from '../../src/lib/storage/types';

const NOW = new Date('2026-12-12T21:10:00');
const KEY = '2026-12-12';
const e = (text: string, cat: string, time = '09:00') => ({ id: text, text, cat, time, createdAt: 1 });

describe('the card words', () => {
  it('a full day: name, weekday, date, water, to-dos, sleep and streak, no emojis', () => {
    const data: AllData = {
      '2026-12-10': [e('poha', 'food')],
      '2026-12-11': [e('water 500ml', 'water')],
      [KEY]: [e('water 1850ml', 'water'), e('slept 11pm woke 6:30am', 'sleep', '06:30')],
    };
    const settings = {
      name: 'Atharva Mane',
      todos: [
        { id: 'a', text: 'a', due: KEY, done: true, doneAt: NOW.getTime() - 1000, when: 'today' },
        { id: 'b', text: 'b', due: KEY, done: false, when: 'today' },
        { id: 'c', text: 'c', due: KEY, done: true, doneAt: NOW.getTime() - 5000, when: 'today' },
      ],
    } as unknown as Settings;
    const c = todayCard({ key: KEY, now: NOW, data, settings, waterMl: 1850, goalMl: 2500 });
    expect(c).toMatchObject({
      who: "Atharva's day",
      weekday: 'Saturday',
      date: '12 December 2026',
      water: '1,850 ml',
      goal: 'of 2,500 ml',
      todos: '2 of 3',
      todosSub: 'to-dos done',
      sleep: '7h 30m',
      streak: '3',
      streakSub: 'days in a row',
      app: 'Daily Log',
    });
    expect(c.pct).toBeCloseTo(0.74);
    const all = Object.values(c)
      .filter((v) => typeof v === 'string')
      .join(' ');
    expect(/\p{Extended_Pictographic}/u.test(all)).toBe(false);
  });

  it('an empty day: no name, nothing logged, the ring empty, past 100% stays full', () => {
    const c = todayCard({ key: KEY, now: NOW, data: {}, settings: {} as Settings, waterMl: 0, goalMl: 2500 });
    expect(c).toMatchObject({ who: 'My day', water: '0 ml', todos: 'None', sleep: 'Not logged', streak: '0', pct: 0 });
    const full = todayCard({ key: KEY, now: NOW, data: {}, settings: {} as Settings, waterMl: 4000, goalMl: 2500 });
    expect(full.pct).toBe(1);
  });

  it('one day in a row says "day"', () => {
    const c = todayCard({
      key: KEY,
      now: NOW,
      data: { [KEY]: [e('x', 'food')] },
      settings: {} as Settings,
      waterMl: 0,
      goalMl: 2500,
    });
    expect(c.streakSub).toBe('day in a row');
  });

  it('last night: the morning sleep answer wins over sleep lines', () => {
    const data: AllData = {
      [KEY]: [
        {
          ...e('Slept 8h', 'sleep', '07:00'),
          sleep: { src: 'welcome', bed: '23:00', wake: '07:00', hours: 8, quality: 4 },
        } as never,
      ],
    };
    expect(lastNightSleep(data, {} as Settings, KEY)).toBe(8);
    expect(lastNightSleep({}, {} as Settings, KEY)).toBeNull();
  });

  it('numbers, size and the file name', () => {
    expect(groupMl(12500)).toBe('12,500');
    expect([TODAY_W, TODAY_H]).toEqual([1080, 1350]);
    expect(todayFileName(KEY)).toBe('daily-log-today-2026-12-12.png');
  });
});

describe('text never gets cut: it gets smaller', () => {
  it('fitFont shrinks until the line fits', async () => {
    const { fitFont } = await import('../../src/features/share/drawToday');
    const c = { font: '', measureText: (t: string) => ({ width: t.length * parseInt(c.font.split(' ')[1]) * 0.5 }) };
    const s = fitFont(c as unknown as CanvasRenderingContext2D, 'a very long name for a day card', 300, 80, 800, 'x');
    expect(s).toBeLessThan(80);
    expect(31 * s * 0.5).toBeLessThanOrEqual(300);
  });
});

describe('share and save', () => {
  const blob = new Blob(['png'], { type: 'image/png' });
  let clicks: string[];
  beforeEach(() => {
    clicks = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.doUnmock('../../src/lib/native/plugins');
  });

  it('website without a file share sheet: Share and Save both download the picture', async () => {
    const a = await import('../../src/features/share/actions');
    expect(await a.sharePng(blob, 'daily-log-today-2026-12-12.png')).toBe('downloaded');
    expect(await a.savePng(blob, 'daily-log-today-2026-12-12.png')).toBe(true);
    expect(clicks).toEqual(['daily-log-today-2026-12-12.png', 'daily-log-today-2026-12-12.png']);
  });

  it('website with a file share sheet: the picture goes to it as a file', async () => {
    const share = vi.fn(async () => {});
    Object.assign(navigator, { canShare: () => true, share });
    const a = await import('../../src/features/share/actions');
    expect(await a.sharePng(blob, 'daily-log-today-2026-12-12.png')).toBe('shared');
    const arg = (share.mock.calls[0] as unknown as [{ files: File[] }])[0];
    expect(arg.files[0].name).toBe('daily-log-today-2026-12-12.png');
    expect(arg.files[0].type).toBe('image/png');
    expect(clicks).toEqual([]);
    Object.assign(navigator, { canShare: undefined, share: undefined });
  });

  it('phone app: the plugin shares and saves the PNG (as a data URL), nothing downloads', async () => {
    const plug = { share: vi.fn(async () => {}), save: vi.fn(async () => ({ uri: 'content://x' })) };
    vi.doMock('../../src/lib/native/plugins', () => ({ sharePicturePlugin: () => plug }));
    const a = await import('../../src/features/share/actions');
    expect(await a.sharePng(blob, 'daily-log-today-2026-12-12.png')).toBe('shared');
    expect(await a.savePng(blob, 'daily-log-today-2026-12-12.png')).toBe(true);
    const s = (plug.share.mock.calls[0] as unknown as [{ name: string; base64: string }])[0];
    expect(s.name).toBe('daily-log-today-2026-12-12.png');
    expect(s.base64.startsWith('data:image/png;base64,')).toBe(true);
    expect((plug.save.mock.calls[0] as unknown as [{ name: string }])[0].name).toBe('daily-log-today-2026-12-12.png');
    expect(clicks).toEqual([]);
  });

  it('phone app: a failed save says so', async () => {
    const plug = { share: vi.fn(), save: vi.fn(async () => Promise.reject(new Error('no'))) };
    vi.doMock('../../src/lib/native/plugins', () => ({ sharePicturePlugin: () => plug }));
    const a = await import('../../src/features/share/actions');
    expect(await a.savePng(blob, 'daily-log-today-2026-12-12.png')).toBe(false);
  });
});

describe('the phone side', () => {
  it('SharePicturePlugin is registered, has the page side name, and takes only the card file names', async () => {
    const { readFileSync } = await import('node:fs');
    const { SHARE_PLUGIN } = await import('../../src/lib/nativeBridge/constants');
    const java = readFileSync('android-shell/native/java/SharePicturePlugin.java', 'utf8');
    const main = readFileSync('android-shell/native/java/MainActivity.java', 'utf8');
    expect(java).toContain('@CapacitorPlugin(name = "' + SHARE_PLUGIN + '")');
    expect(main).toContain('registerPlugin(SharePicturePlugin.class);');
    expect(java).toContain('n.startsWith("daily-log-today-") && n.endsWith(".png")');
    expect(todayFileName('2026-12-12')).toMatch(/^daily-log-today-.*\.png$/);
  });
});
