// The "Water sound" plop played when the switch is turned on (old index.html ~9900-9918, `plop`).
import { soundOn } from '../../lib/settings/settings';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';

let actx: AudioContext | null = null;

export function playPlop(): void {
  if (!soundOn(lsGet(KEYS.sound))) return;
  try {
    const W = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Ctx = window.AudioContext || W.webkitAudioContext;
    if (!Ctx) return;
    actx = actx || new Ctx();
    if (actx.state === 'suspended') actx.resume();
    const a = actx;
    (
      [
        [0, 620, 170, 0.16],
        [0.09, 900, 300, 0.07],
      ] as const
    ).forEach((d) => {
      const t = a.currentTime + d[0];
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(d[1], t);
      o.frequency.exponentialRampToValueAtTime(d[2], t + 0.13);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(d[3], t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g);
      g.connect(a.destination);
      o.start(t);
      o.stop(t + 0.22);
    });
  } catch {
    /* ignore */
  }
}
