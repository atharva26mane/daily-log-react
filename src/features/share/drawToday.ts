// Draws the "Share today" picture (1080 x 1350, portrait) in the current theme: the colours come from the theme's
// tokens on the page, so Forest, Volcano, Himalaya, light and dark each give their own card. Words never get cut:
// a line that is too wide gets a smaller font. The words and numbers: src/lib/share/todayCard.ts.
import type { DrawArt } from './worldArt';
import { TODAY_H, TODAY_W, type TodayCard } from '../../lib/share/todayCard';

type Ctx = CanvasRenderingContext2D;

/** The theme colours and fonts, read from the page. */
export interface CardLook {
  bg: string;
  bg2: string;
  surface: string;
  text: string;
  text2: string;
  accent: string;
  accentSoft: string;
  water: string;
  line: string;
  font: string;
  display: string;
}

export function readLook(el: Element = document.body): CardLook {
  const cs = getComputedStyle(el);
  const v = (n: string, alt: string) => (cs.getPropertyValue(n) || '').trim() || alt;
  const text = v('--text', 'black');
  return {
    bg: v('--bg', 'white'),
    bg2: v('--surface-2', v('--bg', 'white')),
    surface: v('--surface', 'white'),
    text,
    text2: v('--text-2', text),
    accent: v('--accent', text),
    accentSoft: v('--accent-soft', v('--surface-2', 'white')),
    water: v('--cat-water', v('--water', v('--accent', text))),
    line: v('--line', v('--surface-2', 'white')),
    font: v('--font', v('--body', 'sans-serif')),
    display: v('--display', v('--font', 'sans-serif')),
  };
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Sets the largest font (from `size` down) at which `text` fits in `maxW`. Returns the size used. */
export function fitFont(c: Ctx, text: string, maxW: number, size: number, weight: number, family: string): number {
  let s = size;
  for (; s > 12; s -= 2) {
    c.font = weight + ' ' + s + 'px ' + family;
    if (c.measureText(text).width <= maxW) break;
  }
  return s;
}

function say(c: Ctx, t: string, x: number, y: number, maxW: number, size: number, weight: number, family: string) {
  fitFont(c, t, maxW, size, weight, family);
  c.fillText(t, x, y);
}

/** A row of simple trees along the bottom: the Forest touch. */
function forest(c: Ctx, look: CardLook) {
  const base = TODAY_H - 150;
  c.fillStyle = look.accentSoft;
  c.beginPath();
  c.moveTo(0, base + 40);
  c.quadraticCurveTo(TODAY_W * 0.3, base - 30, TODAY_W * 0.55, base + 20);
  c.quadraticCurveTo(TODAY_W * 0.8, base + 60, TODAY_W, base - 10);
  c.lineTo(TODAY_W, TODAY_H);
  c.lineTo(0, TODAY_H);
  c.closePath();
  c.fill();
  const trees: [number, number][] = [
    [90, 150],
    [170, 110],
    [250, 170],
    [820, 130],
    [900, 180],
    [985, 120],
  ];
  c.fillStyle = look.accent;
  c.globalAlpha = 0.85;
  for (const [x, h] of trees) {
    const y = base + 30;
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x + h * 0.32, y);
    c.lineTo(x - h * 0.32, y);
    c.closePath();
    c.fill();
    c.fillRect(x - 5, y, 10, 22);
  }
  c.globalAlpha = 1;
}

/** Draws the card on `c` (1080 x 1350). */
export function drawToday(c: Ctx, card: TodayCard, look: CardLook, art?: DrawArt | null) {
  const W = TODAY_W;
  const g = c.createLinearGradient(0, 0, 0, TODAY_H);
  g.addColorStop(0, look.bg);
  g.addColorStop(1, look.bg2);
  c.fillStyle = g;
  c.fillRect(0, 0, W, TODAY_H);
  if (art) art(c, look.bg);
  else forest(c, look);

  const M = 90;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  c.fillStyle = look.text2;
  say(c, card.who, M, 150, W - 2 * M, 40, 600, look.font);
  c.fillStyle = look.text;
  say(c, card.weekday, M, 240, W - 2 * M, 96, 800, look.display);
  c.fillStyle = look.text2;
  say(c, card.date, M, 300, W - 2 * M, 44, 500, look.font);

  // water ring
  const cx = W / 2;
  const cy = 560;
  const R = 200;
  const lw = 42;
  c.lineCap = 'round';
  c.lineWidth = lw;
  c.strokeStyle = look.line;
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.stroke();
  if (card.pct > 0) {
    c.strokeStyle = look.water;
    c.beginPath();
    c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, card.pct));
    c.stroke();
  }
  c.textAlign = 'center';
  c.fillStyle = look.text;
  say(c, card.water, cx, cy + 18, R * 1.5, 80, 800, look.display);
  c.fillStyle = look.text2;
  say(c, card.goal, cx, cy + 76, R * 1.4, 38, 500, look.font);
  c.fillStyle = look.text2;
  say(c, 'Water', cx, cy - 74, R * 1.2, 34, 600, look.font);

  // three tiles: to-dos, sleep, streak
  const top = 840;
  const gap = 24;
  const tw = (W - 2 * M - 2 * gap) / 3;
  const th = 190;
  const tiles: [string, string][] = [
    [card.todos, card.todosSub],
    [card.sleep, card.sleepSub],
    [card.streak, card.streakSub],
  ];
  tiles.forEach(([big, small], i) => {
    const x = M + i * (tw + gap);
    c.fillStyle = look.surface;
    rr(c, x, top, tw, th, 36);
    c.fill();
    c.fillStyle = look.text;
    say(c, big, x + tw / 2, top + 98, tw - 36, 58, 800, look.display);
    c.fillStyle = look.text2;
    say(c, small, x + tw / 2, top + 148, tw - 36, 30, 500, look.font);
  });

  // small app name (on a plate where the world's view is behind it)
  if (art) {
    c.fillStyle = look.surface;
    rr(c, W / 2 - 130, TODAY_H - 106, 260, 72, 36);
    c.fill();
  }
  c.fillStyle = look.text2;
  say(c, card.app, W / 2, TODAY_H - 56, 400, 32, 700, look.font);
}

/** The card as a PNG, or null when the browser cannot draw. */
export async function todayPng(card: TodayCard, look: CardLook = readLook(), art?: DrawArt | null): Promise<Blob | null> {
  const cv = document.createElement('canvas');
  cv.width = TODAY_W;
  cv.height = TODAY_H;
  const c = cv.getContext('2d');
  if (!c) return null;
  try {
    await document.fonts.ready;
  } catch {
    /* fonts not ready: the fallback font draws */
  }
  drawToday(c, card, look, art);
  return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/png'));
}
