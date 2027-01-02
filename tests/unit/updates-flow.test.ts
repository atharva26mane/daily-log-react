// The update flow on the phone, with the plugin faked: a broken version must not be reported as started (so the
// phone goes back by itself), and is not offered for ever.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const URL = 'https://github.com/atharva26mane/daily-log-react/releases/download/next-latest/web-bundle.zip';
const plugin = {
  notifyAppReady: vi.fn(async () => ({})),
  list: vi.fn(async () => ({ bundles: [] as { id: string; version: string; status: string }[] })),
  download: vi.fn(async (o: { version: string }) => ({ id: 'new', version: o.version })),
  set: vi.fn(async () => {}),
  addListener: vi.fn<(n: string, f: (e: unknown) => void) => Promise<{ remove: () => Promise<void> }>>(async () => ({
    remove: async () => {},
  })),
};
const get = vi.fn(async () => ({ status: 200, data: { version: 'abcdef1', url: URL } }));

async function load() {
  vi.resetModules();
  vi.stubGlobal('__BUILD_ID__', '1111111');
  vi.doMock('../../src/lib/native/platform', () => ({ isNative: () => true }));
  vi.doMock('@capgo/capacitor-updater', () => ({ CapacitorUpdater: plugin }));
  vi.doMock('@capacitor/core', () => ({ CapacitorHttp: { get } }));
  vi.doMock('@capacitor/app', () => ({ App: { addListener: vi.fn(async () => ({})) } }));
  return import('../../src/lib/native/updates');
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  Object.values(plugin).forEach((f) => f.mockClear());
  get.mockClear();
  vi.useFakeTimers();
});

describe('in-app update flow', () => {
  it('reports "started" only once the first screen is there', async () => {
    const u = await load();
    const p = u.startUpdates();
    await vi.advanceTimersByTimeAsync(1000);
    expect(plugin.notifyAppReady).not.toHaveBeenCalled();
    document.getElementById('root')!.innerHTML = '<main></main>';
    await vi.advanceTimersByTimeAsync(2000);
    await p;
    expect(plugin.notifyAppReady).toHaveBeenCalledTimes(1);
  });

  it('never reports a white page or a crash as started', async () => {
    const white = await load();
    const p1 = white.startUpdates();
    await vi.advanceTimersByTimeAsync(12000);
    await p1;
    document.getElementById('root')!.innerHTML = '<main id="app-crash"></main>';
    const crash = await load();
    crash.markCrashed();
    const p2 = crash.startUpdates();
    await vi.advanceTimersByTimeAsync(12000);
    await p2;
    expect(plugin.notifyAppReady).not.toHaveBeenCalled();
  });

  it('uses a version that is already on the phone instead of downloading it again', async () => {
    plugin.list.mockResolvedValueOnce({ bundles: [{ id: 'old', version: 'abcdef1', status: 'pending' }] });
    const u = await load();
    expect(await u.checkForUpdate()).toBe('ready');
    expect(plugin.download).not.toHaveBeenCalled();
    await u.applyUpdate();
    expect(plugin.set).toHaveBeenCalledWith({ id: 'old' });
  });

  it('a tap during the check made at opening waits for it, instead of saying it is the latest', async () => {
    const u = await load();
    const [a, b] = await Promise.all([u.checkForUpdate(), u.checkForUpdate()]);
    expect([a, b]).toEqual(['ready', 'ready']);
    expect(plugin.download).toHaveBeenCalledTimes(1);
  });

  it('says so when the phone cannot switch to the download', async () => {
    plugin.set.mockRejectedValueOnce(new Error('gone'));
    const u = await load();
    await u.checkForUpdate();
    expect(await u.applyUpdate()).toBe(false);
    expect(u.hasWaiting()).toBe(false);
  });

  it('stops offering a version that did not start twice', async () => {
    for (let i = 0; i < 2; i++) {
      const u = await load(); // the phone went back to 1111111
      expect(await u.checkForUpdate()).toBe('ready');
      await u.applyUpdate();
    }
    const u = await load();
    expect(await u.checkForUpdate()).toBe('broken');
  });

  it('switches to a downloaded update at the next opening', async () => {
    const first = await load();
    expect(await first.checkForUpdate()).toBe('ready');
    const next = await load(); // the app was closed and opened again
    expect(next.hasWaiting()).toBe(true);
    expect(await next.applyWaiting()).toBe(true);
    expect(plugin.set).toHaveBeenCalledWith({ id: 'new' });
  });

  it('opens normally when the phone no longer has the downloaded update', async () => {
    const first = await load();
    await first.checkForUpdate();
    plugin.set.mockRejectedValueOnce(new Error('gone'));
    const next = await load();
    expect(await next.applyWaiting()).toBe(false);
    expect(next.hasWaiting()).toBe(false);
  });

  // "Could not check right now" came up now and then: each merge deletes the release and makes it again, so for a
  // while update.json is not there (404). The app now looks a second time, and says what really happened.
  it('looks again when update.json is missing for a moment, as during a release', async () => {
    get.mockResolvedValueOnce({ status: 404, data: 'Not Found' } as never);
    const u = await load();
    const p = u.checkForUpdate();
    await vi.advanceTimersByTimeAsync(u.RETRY_MS + 10);
    expect(await p).toBe('ready');
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('says a new version is being published when update.json stays missing', async () => {
    get.mockResolvedValueOnce({ status: 404, data: 'Not Found' } as never);
    get.mockResolvedValueOnce({ status: 404, data: 'Not Found' } as never);
    const u = await load();
    const p = u.checkForUpdate();
    await vi.advanceTimersByTimeAsync(u.RETRY_MS + 10);
    expect(await p).toBe('publishing');
  });

  it('tells a failed download apart from a failed check', async () => {
    plugin.download.mockRejectedValueOnce(new Error('timeout'));
    const u = await load();
    expect(await u.checkForUpdate()).toBe('download');
    expect(u.hasWaiting()).toBe(false);
  });

  it('reports how far the download is, and clears it at the end or on a failure', async () => {
    const u = await load();
    const a = await import('../../src/lib/activity');
    const seen: (number | null)[] = [];
    let say: (e: unknown) => void = () => {};
    const remove = vi.fn(async () => {});
    plugin.addListener.mockImplementation(async (_n, f) => {
      say = f;
      return { remove };
    });
    plugin.download.mockImplementationOnce(async (o) => {
      seen.push(a.activities()[0].percent);
      say({ percent: 40, bundle: { version: 'abcdef1' } });
      say({ percent: 10, bundle: { version: 'abcdef1' } });
      say({ percent: 90, bundle: { version: '9999999' } });
      seen.push(a.activities()[0].percent);
      return { id: 'new', version: o.version };
    });
    expect(await u.checkForUpdate()).toBe('ready');
    expect(seen).toEqual([null, 40]);
    expect(a.activities()).toEqual([]);
    expect(remove).toHaveBeenCalledTimes(1);

    const u2 = await load();
    const a2 = await import('../../src/lib/activity');
    plugin.download.mockRejectedValueOnce(new Error('offline'));
    expect(await u2.checkForUpdate()).toBe('download');
    expect(a2.activities()).toEqual([]);
  });
});
