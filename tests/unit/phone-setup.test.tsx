// Phone setup (Settings > Reminders, in the app): the four things reminders and the mic need, each with its reason,
// a tap opens Android's screen for that one, rechecked when you come back; the silent buzz and its times.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onToast } from '../../src/components/toast';
import { BUZZ_TOAST, PhoneSetup } from '../../src/features/reminders/PhoneSetup';
import type { PhoneSetupPlugin } from '../../src/lib/native/plugins';
import { buzzTimes, SETUP_ROWS, setupMissing, setupNote, type SetupStatus } from '../../src/lib/native/phoneSetup';
import { buildSchedule, schedContext } from '../../src/lib/reminders/schedule';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ALL: SetupStatus = { notes: true, exact: true, battery: true, mic: true, ringer: 'normal' };

describe('phone setup rules', () => {
  it('every row has a short reason', () => {
    expect(SETUP_ROWS.map((r) => r.key)).toEqual(['notes', 'exact', 'battery', 'mic']);
    SETUP_ROWS.forEach((r) => {
      expect(r.why.length).toBeGreaterThan(10);
      expect(r.why.length).toBeLessThan(70);
    });
  });
  it('missing ones: the mic never counts for reminders', () => {
    expect(setupMissing({ ...ALL, mic: false })).toEqual([]);
    expect(setupMissing({ ...ALL, battery: false, exact: false })).toEqual(['exact', 'battery']);
    expect(setupNote(ALL)).toBe('All set for reminders.');
    expect(setupNote({ ...ALL, battery: false })).toBe('1 thing is still off, so some reminders may not come.');
    expect(setupNote({ ...ALL, ringer: 'silent' })).toBe(
      'All set for reminders. Your phone is on silent: reminders will still buzz.',
    );
    expect(setupNote(null)).toBe('');
  });
  it('buzz times: your own and meal reminders still to come, not the water ones', () => {
    const now = new Date(2026, 11, 13, 10, 0);
    const settings = {
      reminders: {
        water: { on: false, mode: 'smart' },
        custom: [
          { id: 'a', label: 'Pill', time: '18:00', days: [], on: true },
          {
            id: 'b',
            label: 'Vitamin D',
            time: '13:20',
            days: [],
            on: true,
            meal: { meal: 'lunch', rel: 'after', gap: 20 },
          },
        ],
      },
    } as never;
    const list = buildSchedule({ now, settings, data: {}, ctx: schedContext(settings, {}, now, 2500) } as never);
    const t = buzzTimes(list, now.getTime());
    expect(t[0]).toBe(new Date(2026, 11, 13, 13, 20).getTime());
    expect(t).toContain(new Date(2026, 11, 13, 18, 0).getTime());
    expect(
      buzzTimes(
        [{ at: now.getTime() + 60000, title: 'Water', body: '', tag: 'w', channel: 'water_firm' }],
        now.getTime(),
      ),
    ).toEqual([]);
  });
});

describe('Phone setup group', () => {
  let root: Root;
  let host: HTMLDivElement;
  let toasts: string[];
  let off: () => void;
  const $ = (s: string) => host.querySelector(s) as HTMLElement;
  function fake(st: SetupStatus) {
    const p = {
      st,
      status: vi.fn(async () => ({ ...p.st })),
      askBattery: vi.fn(async () => {}),
      askExact: vi.fn(async () => {}),
      openNotes: vi.fn(async () => {}),
      askMic: vi.fn(async () => ({ mic: false })),
      setBuzz: vi.fn(async () => {}),
      testBuzz: vi.fn(async () => {}),
    };
    return p;
  }
  async function mount(p: ReturnType<typeof fake>, askNotes = vi.fn(async () => false)) {
    await act(async () => root.render(<PhoneSetup plugin={p as unknown as PhoneSetupPlugin} askNotes={askNotes} />));
    return askNotes;
  }
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    toasts = [];
    off = onToast((m) => toasts.push(m));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    off();
  });

  it('shows each one with its reason, On or Allow', async () => {
    await mount(fake({ ...ALL, battery: false }));
    expect($('#ps-notes').textContent).toContain('So reminders and the water plan can reach you.');
    expect($('#ps-notes').textContent).toContain('On');
    expect($('#ps-battery').textContent).toContain('Allow');
    expect($('#ps-note').textContent).toBe('1 thing is still off, so some reminders may not come.');
  });
  it('a tap on an Allow row opens that screen and checks again', async () => {
    const p = fake({ notes: false, exact: false, battery: false, mic: false });
    const askNotes = await mount(p);
    await act(async () => $('#ps-battery').click());
    expect(p.askBattery).toHaveBeenCalledTimes(1);
    await act(async () => $('#ps-exact').click());
    expect(p.askExact).toHaveBeenCalledTimes(1);
    await act(async () => $('#ps-notes').click());
    expect(askNotes).toHaveBeenCalledTimes(1);
    expect(p.openNotes).toHaveBeenCalledTimes(1); // the question was refused before: its settings screen
    await act(async () => $('#ps-mic').click());
    expect(p.askMic).toHaveBeenCalledTimes(1);
    expect(toasts).toContain('Allow the microphone for Daily Log Next in phone settings');
    expect(p.status.mock.calls.length).toBeGreaterThanOrEqual(5);
  });
  it('coming back to the app rechecks; an On row does nothing on tap', async () => {
    const p = fake({ ...ALL, battery: false });
    await mount(p);
    p.st = { ...ALL };
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect($('#ps-battery').textContent).toContain('On');
    await act(async () => $('#ps-battery').click());
    expect(p.askBattery).not.toHaveBeenCalled();
  });
  it('Test the silent buzz', async () => {
    const p = fake(ALL);
    await mount(p);
    await act(async () => $('#ps-buzz').click());
    expect(p.testBuzz).toHaveBeenCalledTimes(1);
    expect(toasts).toContain(BUZZ_TOAST);
  });
  it('nothing on the website (no plugin)', async () => {
    await act(async () => root.render(<PhoneSetup plugin={null} />));
    expect(host.textContent).toBe('');
  });
});
