import { describe, expect, it } from 'vitest';
import { formatWaterEntryForCopy, formatDayForCopy, last3DayKeys, last3DaysText } from '../../src/lib/copy/dayCopy';
import type { CopyDeps } from '../../src/lib/copy/dayCopy';
import { copyText } from '../../src/lib/copy/clipboard';
import * as T from '../../src/lib/copy/texts';
import type { AllData, Entry } from '../../src/lib/storage/types';

// simple stand-in for the water area's extractWaterMl: "<n>ml" or "<n> l"
const waterMl = (t: string) => {
  const m = t.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(ml|l)\b/);
  if (!m) return 0;
  return m[2] === 'l' ? Math.round(+m[1] * 1000) : Math.round(+m[1]);
};
const deps: CopyDeps = {
  waterMl,
  waterTotal: (es) => es.reduce((s, e) => s + waterMl(e.text), 0),
  goal: 2500,
  cats: [
    'water',
    'food',
    'fibre',
    'gudlax',
    'stool',
    'medicines',
    'symptoms',
    'sleep',
    'weight',
    'notes',
    'c_coffee',
  ].map((id) => ({
    id,
    copyLabel: id === 'c_coffee' ? 'COFFEE' : id.toUpperCase(),
  })),
};
let n = 0;
const e = (cat: string, text: string, time: string): Entry => ({ id: 'e' + ++n, text, cat, time, createdAt: n });

describe('copy a day', () => {
  it('water entry', () => {
    expect(formatWaterEntryForCopy({ text: 'water 250ml', time: '08:00' }, waterMl)).toBe('250ml 08:00');
    expect(formatWaterEntryForCopy({ text: '0.5 l', time: '08:00' }, waterMl)).toBe('500ml 08:00');
    expect(formatWaterEntryForCopy({ text: '300ml lemon water', time: '09:10' }, waterMl)).toBe('300ml (lemon) 09:10');
    expect(formatWaterEntryForCopy({ text: 'a glass', time: '09:10' }, waterMl)).toBe('a glass 09:10');
  });

  const data: AllData = {
    '2026-12-11': [e('gudlax', '10ml', '22:30'), e('food', 'dal', '20:00')],
    '2026-12-12': [
      e('water', 'water 250ml', '08:00'),
      e('food', 'poha', '08:30'),
      e('water', '500ml warm water', '07:10'),
      e('sleep', 'woke 6.45', '07:00'),
      e('sleep', 'slept well', '07:05'),
      e('medicines', 'vitamin d', '09:00'),
      e('c_coffee', 'black coffee', '10:00'),
      e('water', 'water 300ml', '01:30'),
    ],
  };

  it('today, with time now, last night gudlax and every category', () => {
    const now = new Date(2026, 11, 12, 10, 42);
    expect(formatDayForCopy(data, '2026-12-12', now, deps)).toBe(
      [
        'DATE: 12 Dec 2026 (Sat), time now 10:42',
        'WATER: 500ml (warm) 07:10 | 250ml 08:00 | 300ml 01:30 | TOTAL 1050 ml / 2500',
        'FOOD: 08:30 poha',
        'GUDLAX: (last night: 10ml at 22:30)',
        'MEDICINES: 09:00 vitamin d',
        'SLEEP: woke 6.45, 07:05 slept well',
        'COFFEE: 10:00 black coffee',
      ].join('\n'),
    );
  });

  it('past day has no time now; gudlax today and last night', () => {
    const d2: AllData = { ...data, '2026-12-12': [e('gudlax', '15ml', '07:00')] };
    const now = new Date(2026, 11, 13, 10, 0);
    expect(formatDayForCopy(d2, '2026-12-12', now, deps)).toBe(
      'DATE: 12 Dec 2026 (Sat)\nGUDLAX: 15ml at 07:00 (last night: 10ml at 22:30)',
    );
    expect(formatDayForCopy(d2, '2026-12-11', now, deps)).toBe(
      'DATE: 11 Dec 2026 (Fri)\nFOOD: 20:00 dal\nGUDLAX: 10ml at 22:30',
    );
  });

  it('4 AM rule decides today', () => {
    expect(formatDayForCopy({}, '2026-12-12', new Date(2026, 11, 13, 2, 5), deps)).toBe(
      'DATE: 12 Dec 2026 (Sat), time now 02:05',
    );
  });

  it('last 3 days', () => {
    expect(last3DayKeys(data, '2026-12-12')).toEqual(['2026-12-11', '2026-12-12']);
    // today empty but last night's gudlax counts
    expect(last3DayKeys({ '2026-12-11': [e('gudlax', '10ml', '22:00')] }, '2026-12-12')).toEqual([
      '2026-12-11',
      '2026-12-12',
    ]);
    expect(last3DayKeys({ '2026-12-09': [e('food', 'x', '09:00')] }, '2026-12-12')).toEqual([]);
    expect(last3DaysText({}, new Date(2026, 11, 12, 10), deps)).toBeNull();
    const r = last3DaysText(data, new Date(2026, 11, 12, 10), deps)!;
    expect(r.days).toBe(2);
    expect(r.text.split('\n\n').length).toBe(2);
    expect(T.copy3DaysOk(r.days)).toBe('Copied 2 day(s)!');
  });
});

describe('clipboard', () => {
  it('async clipboard first, then the old fallback', async () => {
    const got: string[] = [];
    expect(await copyText('a', { writeText: async (t) => void got.push(t), execCopy: () => false })).toBe(true);
    expect(got).toEqual(['a']);
    expect(
      await copyText('b', {
        writeText: async () => {
          throw new Error('denied');
        },
        execCopy: (t) => t === 'b',
      }),
    ).toBe(true);
    expect(await copyText('c', { writeText: null, execCopy: () => false })).toBe(false);
    expect(
      await copyText('d', {
        execCopy: () => {
          throw new Error('x');
        },
      }),
    ).toBe(false);
  });
});

describe('share and invite texts', () => {
  it('strings', () => {
    expect(T.APP_INVITE_TEXT).toBe(
      'I track my water, meals and daily routine with Daily Log. It is free and works on your phone. Try it: https://daily-log-5jbg.onrender.com',
    );
    expect(T.groupInviteLink('ABC123')).toBe('https://daily-log-5jbg.onrender.com/?join=ABC123');
    expect(T.groupInviteText('Hub Boys', 'ABC123')).toBe(
      'Join my Daily Log group "Hub Boys". Tap the link to open it in the app: https://daily-log-5jbg.onrender.com/?join=ABC123 (code ABC123)',
    );
    expect(T.shareFileName('2026-12-12')).toBe('daily-log-2026-12-12.png');
    expect(T.SHARE_PICTURE_TEXT).toBe('My day on Daily Log: https://daily-log-5jbg.onrender.com');
  });
});
