// Water effects: haptics, splash drops, the number pulse, the goal celebration, fireflies and the plop sound.
// Port of old index.html window.__fx (~3101-3166) and the round-2 sound / fireflies (~9901-9941).
import { toast } from '../../components/toast';
import { withGsap } from '../../lib/lazyGsap';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { soundOn } from '../../lib/water/quick';
import { WC } from './palette.svg';

function reduce(): boolean {
  try {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
/** Old `calm`: read once at start. */
export const calm = reduce();

export function buzz(p: number | number[]): void {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* ignore */
  }
}

function numEl(): HTMLElement | null {
  return document.getElementById('tank-ml');
}

function drops(
  host: HTMLElement,
  x: number,
  y: number,
  n: number,
  o: { spread?: number; min?: number; max?: number; fall?: number; warm?: boolean } = {},
): void {
  if (calm) return;
  withGsap((gsap) => {
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i');
      d.className = 'fx-drop' + (o.warm && i % 3 === 0 ? ' warm' : '');
      d.style.left = x + 'px';
      d.style.top = y + 'px';
      host.appendChild(d);
      const ang = (o.spread != null ? o.spread : 1) * (Math.random() - 0.5) * Math.PI - Math.PI / 2;
      const dist = (o.min || 40) + Math.random() * (o.max || 80);
      gsap.fromTo(
        d,
        { x: 0, y: 0, scale: 0.4, opacity: 1, rotation: 0 },
        {
          x: Math.cos(ang) * dist,
          y: Math.sin(ang) * dist + (o.fall || 0),
          scale: 0.9 + Math.random() * 0.4,
          rotation: (Math.random() - 0.5) * 80,
          duration: 0.55 + Math.random() * 0.3,
          ease: 'power2.out',
          onComplete: () => d.remove(),
        },
      );
      gsap.to(d, { opacity: 0, duration: 0.25, delay: 0.4 + Math.random() * 0.25 });
    }
  });
}

function pulse(): void {
  const n = numEl()?.parentNode as HTMLElement | null;
  if (!n || calm) return;
  withGsap((gsap) =>
    gsap.fromTo(
      n,
      { scale: 1 },
      { scale: 1.03, duration: 0.12, ease: 'power2.out', yoyo: true, repeat: 1, overwrite: 'auto' },
    ),
  );
}

/** Old `__fx.pour(btn)`: 12 ms buzz, drops from the button into the tank, the button springs back. */
export function pour(btn: Element): void {
  buzz(12);
  const tank = document.getElementById('tank');
  if (!tank || calm) return;
  const tr = tank.getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  drops(tank, br.left - tr.left + br.width / 2, br.top - tr.top, 7, { spread: 0.9, min: 50, max: 90, fall: 20 });
  withGsap((gsap) => gsap.fromTo(btn, { scale: 0.92 }, { scale: 1, duration: 0.35, ease: 'back.out(3)' }));
  pulse();
}

/** Old `celebrate()`: buzz, warm drops, the tank bumps, the shore crab hops, fireflies (or a toast). */
export function celebrate(): void {
  // The old tank was always in the page (hidden under Home); here it exists only on the Water view.
  const tank = document.getElementById('tank');
  buzz([15, 70, 25]);
  const n = numEl();
  if (!calm) {
    if (tank && n) {
      const r = n.getBoundingClientRect();
      const t = tank.getBoundingClientRect();
      drops(tank, r.left - t.left + r.width / 2, r.top - t.top + r.height / 2, 22, {
        spread: 2,
        min: 70,
        max: 130,
        fall: 40,
        warm: true,
      });
      withGsap((gsap) =>
        gsap.fromTo(tank, { scale: 1 }, { scale: 1.01, duration: 0.18, ease: 'power2.out', yoyo: true, repeat: 1 }),
      );
    }
    const c = document.getElementById('crab');
    if (c) {
      c.classList.remove('hop');
      void c.offsetWidth;
      c.classList.add('hop');
      setTimeout(() => c.classList.remove('hop'), 700);
    }
  }
  if (!calm) fireflies();
  else toast('Water target reached. Well done.');
}

/** Old `__fx.tank` count-up: tween the shown number from `from` to `to` (max 0.9 s). */
export function countUp(el: HTMLElement, from: number, to: number): void {
  if (calm || from === to) {
    el.textContent = String(to);
    return;
  }
  const o = { v: from };
  withGsap(
    (gsap) =>
      gsap.to(o, {
        v: to,
        duration: Math.min(0.9, 0.3 + Math.abs(to - from) / 900),
        ease: 'power2.out',
        overwrite: 'auto',
        onUpdate: () => {
          el.textContent = String(Math.round(o.v));
        },
        onComplete: () => {
          el.textContent = String(to);
        },
      }),
    () => {
      el.textContent = String(to);
    },
  );
}

/** Old `fireflies()` (window.__fireflies): 30 glowing dots rise from the tank number for about 4 s. */
export function fireflies(): void {
  const host = document.createElement('div');
  host.className = 'ff-host';
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);
  const t = numEl();
  const r = t ? t.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  for (let i = 0; i < 30; i++) {
    const f = document.createElement('i');
    f.className = 'ff';
    host.appendChild(f);
    const a = Math.random() * Math.PI * 2;
    const d = 40 + Math.random() * 90;
    const dx = Math.cos(a) * d;
    const rise = 160 + Math.random() * 260;
    const wob = (Math.random() - 0.5) * 80;
    const dur = 2200 + Math.random() * 1400;
    f.style.left = cx + (Math.random() - 0.5) * 40 + 'px';
    f.style.top = cy + (Math.random() - 0.5) * 20 + 'px';
    if (typeof f.animate === 'function')
      f.animate(
        [
          { transform: 'translate(0,0) scale(0.4)', opacity: 0 },
          { transform: 'translate(' + dx * 0.6 + 'px,' + -rise * 0.3 + 'px) scale(1)', opacity: 1, offset: 0.2 },
          { transform: 'translate(' + (dx + wob) + 'px,' + -rise * 0.7 + 'px) scale(0.9)', opacity: 0.9, offset: 0.6 },
          { transform: 'translate(' + (dx - wob * 0.5) + 'px,' + -rise + 'px) scale(0.5)', opacity: 0 },
        ],
        { duration: dur, delay: Math.random() * 300, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'both' },
      );
  }
  setTimeout(() => host.remove(), 4200);
  const lr = document.getElementById('ff-live');
  if (lr) {
    lr.textContent = '';
    setTimeout(() => {
      lr.textContent = 'Water target reached. Well done.';
    }, 50);
  }
}

// ---------- the plop (Web Audio, two tones) ----------
let actx: AudioContext | null = null;
export function plop(): void {
  if (!soundOn(lsGet(KEYS.sound))) return;
  try {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctx = W.AudioContext || W.webkitAudioContext;
    if (!Ctx) return;
    actx = actx || new Ctx();
    const ac = actx;
    if (ac.state === 'suspended') void ac.resume();
    (
      [
        [0, 620, 170, 0.16],
        [0.09, 900, 300, 0.07],
      ] as const
    ).forEach((d) => {
      const t = ac.currentTime + d[0];
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(d[1], t);
      o.frequency.exponentialRampToValueAtTime(d[2], t + 0.13);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(d[3], t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t);
      o.stop(t + 0.22);
    });
  } catch {
    /* ignore */
  }
}

// ---------- the live water sim, reachable from taps elsewhere (old SIM.plop + wind) ----------
export interface Sim {
  ripple(px: number): void;
  plop(): void;
  push(dx: number, dy: number): void;
}
let sim: Sim | null = null;
export function setSim(s: Sim | null): void {
  sim = s;
}
export function getSim(): Sim | null {
  return sim;
}
/** The forest sways once (old `wind`). */
export function wind(): void {
  const f = document.querySelector('.forest');
  if (!f) return;
  f.classList.remove('sway');
  void (f as HTMLElement).offsetWidth;
  f.classList.add('sway');
  setTimeout(() => f.classList.remove('sway'), 1000);
}
/** A quick-button or plan Log tap: ripple + splash in the live water and a gust in the forest. */
export function splashTap(): void {
  if (sim) {
    sim.plop();
    wind();
  }
}

/** Old `window.__glimmer(x, y, o)`: sparkles from a point (skipped with reduced motion). */
export function glimmer(
  x: number,
  y: number,
  o: { n?: number; spread?: number; colors?: readonly string[] } = {},
): void {
  if (reduce()) return;
  const cols = o.colors || WC.glim;
  const n = o.n || 22;
  for (let i = 0; i < n; i++) {
    const g = document.createElement('i');
    const a = Math.random() * Math.PI * 2;
    const d = (o.spread || 70) + Math.random() * (o.spread || 70);
    const c = cols[i % cols.length];
    g.className = 'glim ' + (i % 3 === 0 ? 't' : 's');
    g.style.left = x + 'px';
    g.style.top = y + 'px';
    g.style.background = c;
    g.style.setProperty('--gc', c);
    g.style.setProperty('--dx', (Math.cos(a) * d).toFixed(0) + 'px');
    g.style.setProperty('--dy', (Math.sin(a) * d - 30).toFixed(0) + 'px');
    g.style.setProperty('--rot', (Math.random() * 360 - 180).toFixed(0) + 'deg');
    g.style.animationDelay = (Math.random() * 90).toFixed(0) + 'ms';
    document.body.appendChild(g);
    setTimeout(() => g.remove(), 1200);
  }
}
