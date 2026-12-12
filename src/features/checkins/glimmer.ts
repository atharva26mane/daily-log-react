// Sparkle burst on the done card. Ports `window.__glimmer` and `reduce` of the check-in block
// (old index.html ~12095, 12129-12140): 22 pieces (every third a star), spread 70, delay up to 90 ms,
// removed after 1.2 s; nothing with reduced motion. Looks come from the old `.glim` CSS.
import { C } from '../../design/jsPalette';

export function reduceMotion(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const COLS = [C.c_ffd27a, C.c_ff8a5c, C.c_7ee0c3, C.c_6aa8ff, C.c_c48bff, C.c_ffffff];

export function glimmer(x: number, y: number, o: { n?: number; spread?: number; colors?: string[] } = {}): void {
  if (reduceMotion()) return;
  const cols = o.colors || COLS;
  const n = o.n || 22;
  const spread = o.spread || 70;
  for (let i = 0; i < n; i++) {
    const g = document.createElement('i');
    const a = Math.random() * Math.PI * 2;
    const d = spread + Math.random() * spread;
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
