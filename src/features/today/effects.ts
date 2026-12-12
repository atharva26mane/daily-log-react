// Sparkles and the to-do cheer. Ports `window.__glimmer` (old index.html ~12130) and `cheer` of the home-hero
// block (~13251). Both add short-lived elements to <body>, like the old code.
import { CHEER_MS } from '../../lib/home/hero';
import { reducedMotion } from './homeBus';

const GLIM_COLORS = [
  'var(--c-ffd27a)',
  'var(--c-ff8a5c)',
  'var(--c-7ee0c3)',
  'var(--c-6aa8ff)',
  'var(--c-c48bff)',
  'var(--c-ffffff)',
];

export function glimmer(x: number, y: number, o: { n?: number; spread?: number; colors?: string[] } = {}): void {
  if (reducedMotion()) return;
  const cols = o.colors || GLIM_COLORS;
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

let cheerT: ReturnType<typeof setTimeout> | undefined;
export function cheer(text: string): void {
  let c = document.getElementById('hx-cheer');
  if (!c) {
    c = document.createElement('div');
    c.id = 'hx-cheer';
    c.className = 'hx-cheer';
    c.setAttribute('role', 'status');
    document.body.appendChild(c);
  }
  c.innerHTML = '';
  const i = document.createElement('i');
  i.setAttribute('aria-hidden', 'true');
  i.textContent = '✓';
  c.appendChild(i);
  c.appendChild(document.createTextNode(text));
  c.classList.add('show');
  clearTimeout(cheerT);
  const el = c;
  cheerT = setTimeout(() => el.classList.remove('show'), CHEER_MS);
}
