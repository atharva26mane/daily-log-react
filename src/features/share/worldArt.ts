// The chosen world on the "Share today" picture: its wide view along the bottom and two of its own things in front.
// If a picture cannot load, the card is drawn as in the previous design.
import type { WorldId } from '../../lib/settings/look';
import { TODAY_H, TODAY_W } from '../../lib/share/todayCard';
import { THINGS, VIEW, type Thing } from '../more/art';

export type DrawArt = (c: CanvasRenderingContext2D, bg: string) => void;

const FRONT: Record<WorldId, readonly [Thing, Thing]> = {
  forest: [THINGS.forest.forest, THINGS.forest.friends],
  volcano: [THINGS.volcano.forest, THINGS.volcano.habits],
  himalaya: [THINGS.himalaya.habits, THINGS.himalaya.forest],
  ocean: [THINGS.ocean.weight, THINGS.ocean.friends],
  monsoon: [THINGS.monsoon.forest, THINGS.monsoon.plans],
};

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => bad(new Error('picture'));
    i.src = src;
  });
}

export async function worldArt(w: WorldId): Promise<DrawArt | null> {
  try {
    const [a, b] = FRONT[w];
    const [view, ia, ib] = await Promise.all([load(VIEW[w]), load(a[0]), load(b[0])]);
    return (c, bg) => {
      const top = 960;
      const h = TODAY_H - top;
      // the lower part of the view, as wide as the picture
      const sh = Math.min(view.height, (h / TODAY_W) * view.width);
      c.drawImage(view, 0, (view.height - sh) * (w === 'volcano' ? 0.1 : 0.7), view.width, sh, 0, top, TODAY_W, h);
      const g = c.createLinearGradient(0, top, 0, top + 170);
      g.addColorStop(0, bg);
      g.addColorStop(1, /^#[0-9a-f]{6}$/i.test(bg) ? bg + '00' : 'transparent');
      c.fillStyle = g;
      c.fillRect(0, top - 2, TODAY_W, 172);
      const put = (img: HTMLImageElement, t: Thing, x: number, k: number) => {
        const n = t[3] || 1;
        const tw = t[1] * k;
        const th = (tw * img.height) / (img.width / n);
        c.drawImage(img, 0, 0, img.width / n, img.height, x - tw / 2, TODAY_H - 24 - th, tw, th);
      };
      put(ia, a, 140, 2.5);
      put(ib, b, TODAY_W - 170, 2.1);
    };
  } catch {
    return null;
  }
}
