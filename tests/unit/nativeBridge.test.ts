import { describe, expect, it } from 'vitest';
import * as C from '../../src/lib/nativeBridge/constants';
import {
  widgetTodos,
  widgetSummary,
  widgetPayload,
  takePending,
  widgetWaterToast,
  secureChange,
} from '../../src/lib/nativeBridge/widget';
import {
  wp2Ready,
  wp2Level,
  wp2ReminderId,
  remindersJson,
  splitReminders,
  clearJson,
  wp2Payload,
  parseSignals,
} from '../../src/lib/nativeBridge/wp2';
import type { SchedItem } from '../../src/lib/nativeBridge/wp2';
import { apkLevel, showApkPrompt, apkChoice, APK_URL, APK_TEXTS } from '../../src/lib/nativeBridge/apkPrompt';
import type { Todo } from '../../src/lib/storage/types';

const DAY = '2026-03-10';
const at = (h: number, m: number) => new Date(2026, 2, 10, h, m, 0).getTime();
const todo = (id: string, text: string, time: string, due: string, done = false): Todo => ({
  id,
  text,
  when: 'today',
  due,
  time,
  done,
  created: 1,
});

describe('constants shared with the Java code (old native-js-tests 4a-4f)', () => {
  it('values', () => {
    expect(C.SNOOZE_MIN).toBe(10);
    expect(C.COVER_MIN).toBe(15);
    expect(C.COVER_PCT).toBe(50);
    expect(C.SIGNAL_TTL_MIN).toBe(180);
    expect(C.SIGNAL_KINDS).toEqual(['urine', 'lips', 'sweat']);
    expect(C.SIGNAL_OPTS.urine).toEqual(['Whitish', 'Light', 'Yellow', 'Dark yellow']);
    expect(C.SIGNAL_OPTS.lips).toEqual(['Fine', 'Dry']);
    expect(C.SIGNAL_OPTS.sweat).toEqual(['Little', 'Some', 'Heavy']);
    expect(C.NATIVE_NEEDED).toBe(4);
    expect(C.NATIVE_LEVEL).toBe(6);
  });
  it('the new scheme, never the old one', () => {
    expect(C.widgetLink('water')).toBe('com.atharva.dailylog.next://go/water');
    expect(C.AUTH_LINK).toBe('com.atharva.dailylog.next://auth');
    expect(C.ACTION_ADD_WATER).toBe('com.atharva.dailylog.next.ADD_WATER');
    expect(C.widgetLink('x').startsWith('com.atharva.dailylog://')).toBe(false);
    expect(C.WIDGET_PLUGIN).toBe('WidgetBridge');
    expect(C.WP2_PLUGIN).toBe('Wp2Bridge');
  });
});

describe('home-screen widget', () => {
  it('to-dos: open, due today or earlier, by day then time, max 3, 40 letters', () => {
    const list = [
      todo('a', 'later today', '18:00', DAY),
      todo('b', 'no time', '', DAY),
      todo('c', 'old one', '09:00', '2026-03-08'),
      todo('d', 'tomorrow', '', '2026-03-11'),
      todo('e', 'done', '08:00', DAY, true),
      todo('f', 'x'.repeat(50), '07:00', DAY),
    ];
    expect(widgetTodos(list, DAY)).toEqual(['09:00  old one', '07:00  ' + 'x'.repeat(40), '18:00  later today']);
    expect(widgetTodos(undefined, DAY)).toEqual([]);
  });
  it('summary and send only when changed', () => {
    const s = widgetSummary({
      todayKey: DAY,
      waterMl: 1249.6,
      goal: 2500.2,
      todoStat: null,
      todos: [],
      unseenSnippets: 2,
      plan: null,
    });
    expect(s).toEqual({
      day: DAY,
      waterMl: 1250,
      goal: 2500,
      done: 0,
      total: 0,
      todos: [],
      snippets: 2,
      plan: null,
      sleepMin: 0,
      sleepGoal: 480,
    });
    // the Today widget's sleep ring: last night in minutes, 0 when not logged
    const base = { todayKey: DAY, waterMl: 0, goal: 2500, todoStat: null, todos: [], unseenSnippets: 0, plan: null };
    expect(widgetSummary({ ...base, sleepHours: 7.25 }).sleepMin).toBe(435);
    expect(widgetSummary({ ...base, sleepHours: NaN }).sleepMin).toBe(0);
    const p = widgetPayload(s, '');
    expect(p).toEqual({ json: JSON.stringify(s) });
    expect(widgetPayload(s, p!.json)).toBeNull();
  });
  it('water tapped on the widget becomes entries in the 4 AM day', () => {
    const r = takePending(
      { ml: 0, list: JSON.stringify([[at(9, 5), 250], [at(2, 30), 199.6], [0, 100], [at(9, 0), 0], 'bad']) },
      at(12, 0),
      () => 'abc',
    );
    expect(r).toEqual([
      {
        key: DAY,
        ml: 250,
        entry: { id: at(9, 5) + '-w0abc', text: 'water 250ml', cat: 'water', time: '09:05', createdAt: at(9, 5) },
      },
      {
        key: '2026-03-09',
        ml: 200,
        entry: { id: at(2, 30) + '-w1abc', text: 'water 200ml', cat: 'water', time: '02:30', createdAt: at(2, 30) },
      },
    ]);
    expect(widgetWaterToast(r)).toBe('Added 450 ml from your widget');
    // legacy single total from an older app, time = now
    const old = takePending({ ml: 300, list: 'not json' }, at(12, 0), () => 'zzz');
    expect(old).toEqual([
      {
        key: DAY,
        ml: 300,
        entry: { id: at(12, 0) + '-w0zzz', text: 'water 300ml', cat: 'water', time: '12:00', createdAt: at(12, 0) },
      },
    ]);
    expect(takePending(null, at(12, 0), () => '')).toEqual([]);
    expect(widgetWaterToast([])).toBeNull();
  });
  it('screenshot block follows the snippet viewer', () => {
    expect(secureChange(false, true)).toEqual({ on: true });
    expect(secureChange(true, true)).toBeNull();
    expect(secureChange(true, false)).toEqual({ on: false });
  });
});

describe('water plan on the phone (old native-js-tests 1-3)', () => {
  const plan = (h: number, m: number, ml: number): SchedItem => ({
    at: at(h, m),
    title: 'Water: ' + ml + ' ml',
    body: 'b',
    wp2: 1,
    w2: { end: at(h, m) + 3600000, ml },
  });
  const pill: SchedItem = { at: at(20, 0), title: 'Pill', body: '' };

  it('level 3 or no plugin: never used, schedule unchanged', () => {
    expect(wp2Ready(3, true)).toBe(false);
    expect(wp2Ready(4, false)).toBe(false);
    expect(wp2Ready(4, true)).toBe(true);
    const list = [plan(10, 30, 250), pill];
    expect(splitReminders(list, false)).toEqual({ rest: list, toPhone: null });
    expect(clearJson(false)).toBeNull();
    expect(wp2Payload({ a: 1 }, '', false)).toBeNull();
  });
  it('level 4: plan reminders go to the phone with id/at/end/ml, the rest stays', () => {
    const list = [plan(10, 30, 250), plan(11, 30, 200), pill, null];
    const r = splitReminders(list, true);
    expect(r.rest).toEqual([pill, null]);
    const sent = JSON.parse(r.toPhone!);
    expect(sent).toEqual([
      {
        id: Math.floor(at(10, 30) / 60000) % 2000000000,
        at: at(10, 30),
        end: at(11, 30),
        ml: 250,
        title: 'Water: 250 ml',
        body: 'b',
      },
      {
        id: Math.floor(at(11, 30) / 60000) % 2000000000,
        at: at(11, 30),
        end: at(12, 30),
        ml: 200,
        title: 'Water: 200 ml',
        body: 'b',
      },
    ]);
    expect(sent.every((x: { end: number; at: number }) => x.end - x.at === 3600000)).toBe(true);
    expect(remindersJson([pill])).toBe('[]');
    expect(clearJson(true)).toBe('[]');
    expect(wp2ReminderId(2000000000 * 60000 + 120000)).toBe(2);
  });
  it('summary only when changed; info and signals parsing', () => {
    expect(wp2Payload({ a: 1 }, '', true)).toEqual({ json: '{"a":1}' });
    expect(wp2Payload({ a: 1 }, '{"a":1}', true)).toBeNull();
    expect(wp2Level({ level: 4, snoozeMin: 15 })).toBe(4);
    expect(wp2Level(null)).toBe(0);
    expect(wp2Level({ level: 'x' })).toBe(0);
    const sig = [[at(9, 55), 'urine', 3]];
    expect(parseSignals({ list: JSON.stringify(sig) })).toEqual(sig);
    expect(parseSignals({ list: 'bad' })).toEqual([]);
    expect(parseSignals({ list: '{}' })).toEqual([]);
    expect(parseSignals(undefined)).toEqual([]);
  });
});

describe('app update prompt', () => {
  const NOW = at(12, 0);
  it('shows on an old app, not snoozed', () => {
    expect(apkLevel(undefined, false)).toBe(1);
    expect(apkLevel({}, true)).toBe(1);
    expect(apkLevel({ level: 3 }, true)).toBe(3);
    expect(showApkPrompt(true, 3, null, NOW)).toBe(true);
    expect(showApkPrompt(true, 4, null, NOW)).toBe(false);
    expect(showApkPrompt(false, 1, null, NOW)).toBe(false);
    expect(showApkPrompt(true, 3, String(NOW - 19 * 3600000), NOW)).toBe(false);
    expect(showApkPrompt(true, 3, String(NOW - 20 * 3600000), NOW)).toBe(true);
    expect(showApkPrompt(true, 3, 'junk', NOW)).toBe(true);
  });
  it('buttons', () => {
    expect(apkChoice('go', NOW)).toEqual({ open: APK_URL, snooze: String(NOW) });
    expect(APK_URL).toBe(
      'https://github.com/atharva26mane/daily-log-react/releases/download/next-latest/DailyLogNext.apk',
    );
    expect(APK_URL).not.toContain('/daily-log/');
    expect(apkChoice('later', NOW)).toEqual({ open: null, snooze: String(NOW) });
    expect(apkChoice('go', NOW, 'https://example.org/new.apk').open).toBe('https://example.org/new.apk');
    expect(APK_TEXTS.title).toBe('App update ready');
  });
});
