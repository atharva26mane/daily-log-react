// The five instruments (and the plain bell of the previous design), made with Web Audio only.
import type { WorldId } from '../../../lib/settings/look';
import { setPref } from '../../../app/actions';
import { lsGet } from '../../../lib/storage/local';

export const MUTE_KEY = 'daily_log_tune_muted_v1';
export const readMuted = () => lsGet(MUTE_KEY) === '1';
export const saveMuted = (m: boolean) => setPref(MUTE_KEY, m ? '1' : '0');

/** Each mark its own pitch, per instrument (Hz). */
export const PITCH: Record<WorldId | 'classic', readonly number[]> = {
  classic: [523, 392, 330, 262],
  forest: [587, 440, 370, 294],
  volcano: [660, 494, 392, 330],
  himalaya: [440, 330, 264, 220],
  ocean: [780, 620, 490, 390],
  monsoon: [988, 784, 587, 494],
};

export interface Player {
  note: (mark: number) => void;
  /** Silences whatever is still ringing. */
  hush: () => void;
  close: () => void;
}

export function createPlayer(world: WorldId | null): Player {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let hiss: AudioBuffer | null = null;

  /** Made on the first tap (a user gesture); null when the phone has no audio. */
  function ready(): AudioContext | null {
    try {
      if (!ctx) {
        const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const C = w.AudioContext || w.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === 'suspended') void ctx.resume();
      if (!out) {
        out = ctx.createGain();
        out.gain.value = 0.8;
        out.connect(ctx.destination);
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function envelope(c: AudioContext, peak: number, attack: number, len: number, to: AudioNode) {
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(to);
    return g;
  }
  function tone(
    c: AudioContext,
    f: number,
    peak: number,
    len: number,
    o?: { type?: OscillatorType; attack?: number; from?: number; to?: AudioNode },
  ) {
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = o?.type ?? 'sine';
    if (o?.from) {
      osc.frequency.setValueAtTime(f * o.from, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    } else osc.frequency.value = f;
    osc.connect(envelope(c, peak, o?.attack ?? 0.008, len, o?.to ?? out!));
    osc.start(t);
    osc.stop(t + len + 0.05);
  }
  function noise(c: AudioContext, f: number, q: number, peak: number, len: number) {
    if (!hiss) {
      hiss = c.createBuffer(1, Math.ceil(c.sampleRate * 0.25), c.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = hiss;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = f;
    band.Q.value = q;
    src.connect(band);
    band.connect(envelope(c, peak, 0.002, len, out!));
    src.start();
    src.stop(c.currentTime + len + 0.02);
  }

  const VOICE: Record<WorldId | 'classic', (c: AudioContext, f: number) => void> = {
    classic: (c, f) => tone(c, f, 0.25, 0.45, { type: 'triangle', attack: 0.02 }),
    // wooden xylophone: a knock, a round body and a short bright overtone
    forest: (c, f) => {
      noise(c, f * 3, 2, 0.2, 0.03);
      tone(c, f, 0.35, 0.38);
      tone(c, f * 3.93, 0.1, 0.09);
    },
    // anvil / steel drum: partials that do not line up
    volcano: (c, f) => {
      noise(c, 5200, 1, 0.18, 0.05);
      tone(c, f, 0.18, 0.6, { type: 'triangle' });
      tone(c, f * 2.01, 0.1, 0.45, { type: 'square' });
      tone(c, f * 3.94, 0.07, 0.25);
    },
    // singing bowl: two near pitches beating, long tail
    himalaya: (c, f) => {
      tone(c, f, 0.2, 2.4, { attack: 0.04 });
      tone(c, f * 1.006, 0.16, 2.2, { attack: 0.04 });
      tone(c, f * 2.76, 0.06, 1.2, { attack: 0.02 });
    },
    // water drop: a pitch that leaps up, then one soft echo
    ocean: (c, f) => {
      const echo = c.createDelay(0.5);
      echo.delayTime.value = 0.17;
      const soft = c.createGain();
      soft.gain.value = 0.35;
      echo.connect(soft);
      soft.connect(out!);
      tone(c, f, 0.32, 0.22, { from: 0.45 });
      tone(c, f, 0.32, 0.22, { from: 0.45, to: echo });
    },
    // rain on a tin roof: a ringing patter
    monsoon: (c, f) => {
      noise(c, f * 2, 14, 0.9, 0.14);
      noise(c, f * 3.4, 20, 0.5, 0.09);
      tone(c, f, 0.14, 0.16, { type: 'triangle', attack: 0.002 });
    },
  };

  const hush = () => {
    try {
      out?.disconnect();
    } catch {
      /* already gone */
    }
    out = null;
  };
  return {
    note(mark) {
      const c = ready();
      const look = world ?? 'classic';
      if (!c) return;
      try {
        VOICE[look](c, PITCH[look][mark % 4]);
      } catch {
        /* no sound on this phone */
      }
    },
    hush,
    close() {
      hush();
      try {
        void ctx?.close()?.catch(() => {});
      } catch {
        /* already closed */
      }
      ctx = null;
    },
  };
}
