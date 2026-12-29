// jsdom render checks of the PIN lock (old #lock-screen + #lock-modal, p5-lock block) and the Android update banner.
// Covers the old rewards-lock-tests step C items left for Phase 4: the screen and inert (C4), Settings > Lock (C1),
// the Forgot PIN paths (C11, C12) and the lock after 60 s in the background.
import { webcrypto } from 'node:crypto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { LockLayer } from '../../src/features/lock';
import { onVisibility, resetLockForTest } from '../../src/features/lock/controller';
import { createLock, FG_OFFLINE, NO_CRYPTO_NOTE } from '../../src/lib/lock';
import type { LockState } from '../../src/lib/storage/types';

const nat = vi.hoisted(() => ({ native: false, opened: [] as string[], level: 3 }));
vi.mock('../../src/lib/native/platform', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/native/platform')>()),
  isNative: () => nat.native,
  openBrowser: async (u: string) => {
    nat.opened.push(u);
  },
}));
vi.mock('@capacitor/core', async (orig) => {
  const real = await orig<typeof import('@capacitor/core')>();
  return {
    ...real,
    Capacitor: { ...real.Capacitor, isPluginAvailable: () => true },
    registerPlugin: () => ({ info: async () => ({ level: nat.level }) }),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'daily_log_lock_v1';
const PIN = '4827';
let root: Root;
let host: HTMLDivElement;
let toasts: string[];
let offToast: () => void;
let saved: LockState;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const shown = (s: string) => !!$(s) && !$(s).hidden;

beforeEach(async () => {
  // one PIN made once (150,000 rounds) and reused
  if (!saved)
    saved = await createLock(PIN, null, webcrypto.subtle as unknown as SubtleCrypto, (a) =>
      webcrypto.getRandomValues(a),
    );
});

async function mount() {
  resetLockForTest();
  host = document.createElement('div');
  host.id = 'root';
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<LockLayer />));
}
async function key(k: string) {
  await act(async () => (document.querySelector(`#lk-pad [data-k="${k}"]`) as HTMLElement).click());
}
/** Type 4 digits and wait until the PIN check (PBKDF2) has finished. */
async function type(pin: string, until: () => boolean) {
  for (const c of pin) await key(c);
  await vi.waitFor(() => expect(until()).toBe(true), { timeout: 5000, interval: 20 });
}
const lockOf = () => JSON.parse(localStorage.getItem(KEY) || 'null') as LockState | null;

beforeEach(() => {
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  toasts = [];
  offToast = onToast((m) => toasts.push(m));
  nat.native = false;
  nat.opened = [];
  cloud.gate = 'loading';
  cloud.me = null;
  cloud.syncText = 'Synced';
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetLockForTest();
});

describe('Lock screen', () => {
  it('stays hidden with no lock', async () => {
    await mount();
    expect($('#lock-screen')).toBeTruthy();
    expect($('#lock-screen').hidden).toBe(true);
    expect(host.hasAttribute('inert')).toBe(false);
  });

  it('shows the old markup at start when a lock is set, with everything else inert', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    await mount();
    const el = $('#lock-screen');
    expect(el.parentElement).toBe(document.body);
    expect(el.hidden).toBe(false);
    expect(el.className).toContain('lk');
    expect(el.getAttribute('aria-label')).toBe('App lock');
    expect($('#lk-title').textContent).toBe('Enter your PIN');
    expect($('#lk-msg').textContent).toBe('');
    expect(document.querySelectorAll('#lk-dots i').length).toBe(4);
    expect(Array.from(document.querySelectorAll('#lk-pad button')).map((b) => (b as HTMLElement).dataset.k)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '0',
      'del',
    ]);
    expect($('#lk-pad [data-k="del"]').getAttribute('aria-label')).toBe('Delete');
    expect(shown('#lk-forgot')).toBe(true);
    expect(shown('#lk-cancel')).toBe(false);
    expect(shown('#lk-confirm')).toBe(false);
    expect(host.getAttribute('inert')).toBe('');
    expect(host.getAttribute('data-lk-inert')).toBe('1');
    expect(el.hasAttribute('inert')).toBe(false);
  });

  it('fills dots, deletes, counts wrong tries and opens on the right PIN', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    const buzz = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true });
    await mount();
    await key('1');
    await key('2');
    expect(document.querySelectorAll('#lk-dots i.on').length).toBe(2);
    await key('del');
    expect(document.querySelectorAll('#lk-dots i.on').length).toBe(1);
    await type('999', () => $('#lk-msg').textContent !== '');
    expect($('#lk-msg').textContent).toBe('Wrong PIN. 4 tries left before a wait.');
    expect(document.querySelectorAll('#lk-dots i.on').length).toBe(0);
    expect($('#lk-box').classList.contains('bad')).toBe(true);
    expect(buzz).toHaveBeenCalledWith(20);
    expect(lockOf()!.fails).toBe(1);
    // number keys on a keyboard work too
    for (const c of PIN) await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: c })));
    await vi.waitFor(() => expect($('#lock-screen').hidden).toBe(true), { timeout: 5000, interval: 20 });
    expect(lockOf()!.fails).toBe(0);
    expect(host.hasAttribute('inert')).toBe(false);
    expect(host.hasAttribute('data-lk-inert')).toBe(false);
  });

  it('a saved wait greys the pad and counts down', async () => {
    const now = Date.now();
    localStorage.setItem(KEY, JSON.stringify({ ...saved, level: 1, lockUntil: now + 30000 }));
    await mount();
    expect($('#lk-msg').textContent).toBe('Too many tries. Try again in 0:30');
    expect($('#lk-pad').classList.contains('lk-wait')).toBe(true);
    expect($('#lk-pad').getAttribute('aria-disabled')).toBe('true');
    await key('1');
    expect(document.querySelectorAll('#lk-dots i.on').length).toBe(0);
    vi.spyOn(Date, 'now').mockReturnValue(now + 31000);
    await vi.waitFor(() => expect($('#lk-msg').textContent).toBe('You can try again.'), {
      timeout: 2000,
      interval: 50,
    });
    expect($('#lk-pad').classList.contains('lk-wait')).toBe(false);
  });

  it('locks again after 60 s or more in the background, not after less', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    await mount();
    await type(PIN, () => $('#lock-screen').hidden);
    const t0 = Date.now();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(t0);
    act(() => onVisibility(true));
    now.mockReturnValue(t0 + 59000);
    act(() => onVisibility(false));
    expect($('#lock-screen').hidden).toBe(true);
    act(() => onVisibility(true));
    now.mockReturnValue(t0 + 59000 + 60000);
    act(() => onVisibility(false));
    expect($('#lock-screen').hidden).toBe(false);
    expect($('#lk-title').textContent).toBe('Enter your PIN');
  });
});

describe('Forgot PIN', () => {
  it('opens the confirm card and goes back', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    await mount();
    await act(async () => $('#lk-forgot').click());
    expect(shown('#lk-confirm')).toBe(true);
    expect(shown('#lk-box')).toBe(false);
    expect($('#lk-confirm').getAttribute('role')).toBe('alertdialog');
    expect($('#lk-fg-go').textContent).toBe('Remove lock and sign out');
    // keys do nothing while the card shows
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: '1' })));
    await act(async () => $('#lk-fg-no').click());
    expect(shown('#lk-confirm')).toBe(false);
    expect(document.querySelectorAll('#lk-dots i.on').length).toBe(0);
  });

  it('signed out: removes the lock', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    cloud.gate = 'signin';
    await mount();
    await act(async () => $('#lk-forgot').click());
    await act(async () => $('#lk-fg-go').click());
    expect(localStorage.getItem(KEY)).toBeNull();
    expect($('#lock-screen').hidden).toBe(true);
    expect(toasts).toEqual(['Lock removed']);
  });

  it('not synced yet: keeps the lock and asks for the internet', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    cloud.gate = 'open';
    cloud.me = { uid: 'u1', email: 'e@x.com', name: 'E', status: 'approved', ai: false, admin: false };
    cloud.syncText = 'Waiting for internet';
    await mount();
    await act(async () => $('#lk-forgot').click());
    await act(async () => $('#lk-fg-go').click());
    expect($('#lk-fg-msg').textContent).toBe(FG_OFFLINE);
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it('unsure: says it is checking, then gives up after about 3 s', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    await mount();
    await act(async () => $('#lk-forgot').click());
    vi.useFakeTimers();
    await act(async () => $('#lk-fg-go').click());
    expect($('#lk-fg-msg').textContent).toBe('Checking your account...');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect($('#lk-fg-msg').textContent).toBe('Could not check your account. Try again in a moment.');
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it('synced: signs out, then removes the lock', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    cloud.gate = 'open';
    cloud.me = { uid: 'u1', email: 'e@x.com', name: 'E', status: 'approved', ai: false, admin: false };
    let keyAtSignOut: string | null = 'unset';
    const out = vi.spyOn(cloud, 'signOut').mockImplementation(async () => {
      keyAtSignOut = localStorage.getItem(KEY);
    });
    await mount();
    await act(async () => $('#lk-forgot').click());
    await act(async () => $('#lk-fg-go').click());
    expect(out).toHaveBeenCalledTimes(1);
    expect(keyAtSignOut).not.toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe('Settings > Lock', () => {
  it('turns the lock on with the PIN typed twice (a mismatch starts over)', async () => {
    await mount();
    await act(async () => ui.open('lock'));
    expect($('#lock-modal .sheet').getAttribute('aria-label')).toBe('App lock');
    expect($('#lock-body .ds-title').textContent).toBe('Lock');
    const sw = () => $('#lk-sw') as HTMLInputElement;
    expect(sw().checked).toBe(false);
    expect(sw().disabled).toBe(false);
    expect($('#lock-body [data-lk="change"]')).toBeNull();
    await act(async () => sw().click());
    expect(sw().checked).toBe(false);
    expect($('#lock-screen').hidden).toBe(false);
    expect($('#lk-title').textContent).toBe('Choose a 4-digit PIN');
    expect(shown('#lk-cancel')).toBe(true);
    expect(shown('#lk-forgot')).toBe(false);
    expect(host.hasAttribute('inert')).toBe(false);
    await type('1111', () => $('#lk-title').textContent === 'Type it again');
    await type('2222', () => $('#lk-title').textContent === 'Choose a 4-digit PIN');
    expect($('#lk-msg').textContent).toBe('The two PINs did not match. Start again.');
    await type('1111', () => $('#lk-title').textContent === 'Type it again');
    await type('1111', () => $('#lock-screen').hidden);
    expect(toasts).toEqual(['Lock is on']);
    expect(lockOf()).toMatchObject({ on: true, iter: 150000, fails: 0, level: 0, lockUntil: 0 });
    expect(sw().checked).toBe(true);
    expect($('#lock-body [data-lk="change"]').textContent).toBe('Change PINNeeds the old one');
  });

  it('Cancel leaves the setup without a lock', async () => {
    await mount();
    await act(async () => ui.open('lock'));
    await act(async () => ($('#lk-sw') as HTMLInputElement).click());
    await act(async () => $('#lk-cancel').click());
    expect($('#lock-screen').hidden).toBe(true);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(ui.isOpen('lock')).toBe(true);
  });

  it('changes the PIN (needs the old one) and turns the lock off (needs the PIN)', async () => {
    localStorage.setItem(KEY, JSON.stringify(saved));
    await mount();
    await type(PIN, () => $('#lock-screen').hidden);
    await act(async () => ui.open('lock'));
    await act(async () => $('#lock-body [data-lk="change"]').click());
    expect($('#lk-title').textContent).toBe('Enter your current PIN');
    await type(PIN, () => $('#lk-title').textContent === 'Choose a new PIN');
    await type('5555', () => $('#lk-title').textContent === 'Type the new PIN again');
    await type('5555', () => $('#lock-screen').hidden);
    expect(toasts).toEqual(['PIN changed']);
    expect(lockOf()!.hash).not.toBe(saved.hash);
    await act(async () => ($('#lk-sw') as HTMLInputElement).click());
    expect($('#lk-title').textContent).toBe('Enter your PIN to turn the lock off');
    await type('5555', () => $('#lock-screen').hidden);
    expect(toasts).toEqual(['PIN changed', 'Lock is off']);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(($('#lk-sw') as HTMLInputElement).checked).toBe(false);
  });

  it('without WebCrypto the switch is off and disabled with the old note', async () => {
    vi.spyOn(window, 'crypto', 'get').mockReturnValue(undefined as unknown as Crypto);
    await mount();
    await act(async () => ui.open('lock'));
    expect(($('#lk-sw') as HTMLInputElement).disabled).toBe(true);
    expect($('#lk-nocrypto').textContent).toBe(NO_CRYPTO_NOTE);
  });
});

describe('Android update banner', () => {
  it('never shows on the website', async () => {
    vi.useFakeTimers();
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect($('#apk-up')).toBeNull();
  });

  it("shows on an old app 4 s after start; Install opens this app's release and snoozes", async () => {
    nat.native = true;
    nat.level = 3;
    vi.useFakeTimers();
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3900);
    });
    expect($('#apk-up')).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect($('#apk-up').className).toContain('apk-up');
    expect($('#apk-up').getAttribute('aria-label')).toBe('App update');
    expect($('#apk-up b').textContent).toBe('App update ready');
    await act(async () => $('#apk-up [data-k="go"]').click());
    expect(nat.opened).toEqual([
      'https://github.com/atharva26mane/daily-log-react/releases/download/next-latest/DailyLogNext.apk',
    ]);
    expect($('#apk-up')).toBeNull();
    expect(Number(localStorage.getItem('dl_apk_snooze'))).toBe(Date.now());
  });

  it('stays away when snoozed in the last 20 h or when the app is new enough', async () => {
    nat.native = true;
    vi.useFakeTimers();
    localStorage.setItem('dl_apk_snooze', String(Date.now() - 19 * 3600000));
    nat.level = 3;
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect($('#apk-up')).toBeNull();
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    nat.level = 4;
    await mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect($('#apk-up')).toBeNull();
  });
});
