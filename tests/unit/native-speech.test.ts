// The Talk to AI mic in the Android app (old NSR branch, index.html ~7417-7441) with a fake speech plugin.
import { describe, expect, it, vi } from 'vitest';
import {
  createNativeVoice,
  nativeSpeechPlugin,
  VOICE_START,
  VOICE_TOASTS,
  type SpeechPlugin,
} from '../../src/lib/native/speech';

function fake(o: { available?: boolean; perm?: string; askPerm?: string; matches?: string[]; fail?: boolean } = {}) {
  const ls: Record<string, (d: unknown) => void> = {};
  const p = {
    available: vi.fn(async () => ({ available: o.available !== false })),
    checkPermissions: vi.fn(async () => ({ speechRecognition: o.perm || 'granted' })),
    requestPermissions: vi.fn(async () => ({ speechRecognition: o.askPerm || o.perm || 'granted' })),
    addListener: vi.fn(async (ev: string, f: (d: unknown) => void) => {
      ls[ev] = f;
      return { remove: async () => {} };
    }),
    start: vi.fn(async () => {
      if (o.fail) throw new Error('busy');
      return { matches: o.matches };
    }),
    stop: vi.fn(async () => {}),
  };
  return { p, ls, plugin: p as unknown as SpeechPlugin };
}

function hooks(text = '') {
  const h = {
    text,
    live: [] as boolean[],
    toasts: [] as string[],
    focused: 0,
    getText: () => h.text,
    setText: (v: string) => {
      h.text = v;
    },
    setLive: (on: boolean) => h.live.push(on),
    focus: () => {
      h.focused++;
    },
    toast: (m: string) => h.toasts.push(m),
  };
  return h;
}

describe('native voice', () => {
  it('no plugin (website) or no recogniser: says voice is not available', async () => {
    const h = hooks();
    await createNativeVoice(async () => null, h).toggle();
    const f = fake({ available: false });
    await createNativeVoice(async () => f.plugin, h).toggle();
    expect(h.toasts).toEqual([VOICE_TOASTS.unavailable, VOICE_TOASTS.unavailable]);
    expect(f.p.start).not.toHaveBeenCalled();
    expect(await nativeSpeechPlugin()).toBeNull();
  });

  it('asks for the microphone; refused gives the phone-settings toast', async () => {
    const f = fake({ perm: 'prompt', askPerm: 'denied' });
    const h = hooks();
    await createNativeVoice(async () => f.plugin, h).toggle();
    expect(f.p.requestPermissions).toHaveBeenCalledTimes(1);
    expect(h.toasts).toEqual([VOICE_TOASTS.why, VOICE_TOASTS.micBlocked]); // the reason first, then Android asks
    expect(f.p.start).not.toHaveBeenCalled();
  });

  it('adds what was said after the typed text, live while listening, and stops on a second tap', async () => {
    const f = fake({ matches: ['two glasses of water'] });
    const h = hooks('I had ');
    const v = createNativeVoice(async () => f.plugin, h);
    const run = v.toggle();
    await run;
    expect(f.p.start).toHaveBeenCalledWith(VOICE_START);
    expect(VOICE_START).toEqual({ language: 'en-IN', maxResults: 1, partialResults: true, popup: false });
    expect(h.text).toBe('I had two glasses of water');
    expect(h.live).toEqual([true]);
    f.ls.partialResults({ matches: ['two glasses'] });
    expect(h.text).toBe('I had two glasses');
    await v.toggle(); // second tap while live
    expect(f.p.stop).toHaveBeenCalledTimes(1);
    expect(h.live).toEqual([true, false]);
    expect(h.focused).toBe(1);
  });

  it('the phone says it stopped listening: the mic turns off; listeners are added once', async () => {
    const f = fake({ matches: [] });
    const h = hooks();
    const v = createNativeVoice(async () => f.plugin, h);
    await v.toggle();
    f.ls.listeningState({ status: 'stopped' });
    expect(v.isLive()).toBe(false);
    await v.toggle();
    expect(f.p.addListener).toHaveBeenCalledTimes(2);
  });

  it('an error turns the mic off with "try typing"', async () => {
    const f = fake({ fail: true });
    const h = hooks();
    await createNativeVoice(async () => f.plugin, h).toggle();
    expect(h.live).toEqual([true, false]);
    expect(h.toasts).toEqual([VOICE_TOASTS.failed]);
  });
});
