// Bottle alerts over a whole day, as the phone gets them (the real currentSchedule).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSchedule } from '../../src/app/native';
import { store } from '../../src/lib/storage/store';
import type { Settings } from '../../src/lib/storage/types';

const T = (h: number, m = 0, s = 0) => new Date(2026, 11, 16, h, m, s).getTime();
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const open = (size: number, start: number, minutes: number, more: Partial<Settings> = {}) =>
  store.commit({
    data: {},
    settings: {
      profile: { wake: '06:30', bed: '23:00' },
      bottleOpen: { start, size, by: start + minutes * 60000, done: 0 },
      ...more,
    } as unknown as Settings,
  });
const drink = (ml: number, at: number) =>
  store.commit({
    data: {
      '2026-12-16': [
        ...(store.data['2026-12-16'] || []),
        { id: 'd' + at, text: `water ${ml}ml`, cat: 'water', time: hm(at), createdAt: at },
      ],
    },
  });
const list = (at: number) => currentSchedule(new Date(at));
const steps = (at: number) => list(at).filter((x) => /^bp\d/.test(x.tag));

describe('bottle alerts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T(9, 18));
  });
  afterEach(() => vi.useRealTimers());

  it('every step still to come is sent', () => {
    open(1000, T(9, 18), 120);
    expect(steps(T(9, 18, 10)).map((x) => hm(x.at))).toEqual(['09:38', '09:58', '10:18', '10:38', '10:58', '11:18']);
  });

  it('the water alerts come back after the last step, without opening the app again', () => {
    open(1000, T(9, 18), 60);
    const l = list(T(9, 18, 10));
    const last = Math.max(...l.filter((x) => /^bp\d/.test(x.tag)).map((x) => x.at));
    const water = l.filter((x) => x.tag !== 'bottle' && !/^bp\d/.test(x.tag) && !x.tag.startsWith('todo'));
    expect(water.length).toBeGreaterThan(3);
    expect(water.every((x) => x.at > last)).toBe(true);
  });

  it('opening the app just before a step does not take that step away', () => {
    open(1000, T(9, 18), 120);
    expect(hm(steps(T(9, 37, 20))[0].at)).toBe('09:38');
  });

  it('behind: opening the app again and again does not push the next alert away', () => {
    open(1000, T(9, 18), 120);
    const next = [T(10, 40), T(10, 45), T(10, 50), T(10, 55)].map((t) => hm(steps(t)[0].at));
    expect(new Set(next).size).toBe(1);
  });

  it('the last sips of a late bottle still ring', () => {
    open(1000, T(9, 18), 120);
    drink(800, T(10, 30));
    const s = steps(T(11, 40));
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].at - T(11, 40)).toBeLessThanOrEqual(20 * 60000);
    // but not right after you drank
    drink(100, T(11, 41));
    expect(steps(T(11, 42))[0].at).toBeGreaterThanOrEqual(T(11, 51));
  });

  it('a bottle opened before the wake time rings too; none in the last 2 hours before bed', () => {
    open(1000, T(7, 0), 120, { profile: { wake: '10:00', bed: '23:00' } } as unknown as Partial<Settings>);
    expect(steps(T(7, 0, 10)).length).toBe(6);
    open(1000, T(20, 15), 120);
    expect(steps(T(20, 16)).every((x) => x.at <= T(21, 0))).toBe(true);
  });
});
