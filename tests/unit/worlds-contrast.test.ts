// Every colour pair the kit uses must stay readable in the living worlds, light and dark (src/design/worlds/skin.css).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WORLD_IDS } from '../../src/lib/settings/look';

const css = readFileSync('src/design/worlds/skin.css', 'utf8');
const lum = (h: string) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const TEXT: Array<[string, string]> = [
  ...['bg', 'surface', 'surface-2'].flatMap((b) => ['text', 'text-2', 'text-3'].map((t) => [t, b] as [string, string])),
  ...['bg', 'surface', 'accent-soft'].map((b) => ['accent', b] as [string, string]),
  ...['good', 'warn', 'bad'].flatMap((c) => ['bg', 'surface', c + '-soft'].map((b) => [c, b] as [string, string])),
  ...['good-soft', 'warn-soft', 'bad-soft', 'water-soft', 'accent-soft'].flatMap((b) =>
    ['text', 'text-2'].map((t) => [t, b] as [string, string]),
  ),
  ['on-accent', 'accent'],
  ['on-accent', 'accent-press'],
  ['water', 'water-soft'],
  ['water', 'surface'],
  ['surface', 'water'],
  ['surface', 'bad'],
];
const CONTROL: Array<[string, string]> = [
  ['ctl', 'surface'],
  ['ctl', 'bg'],
  ...['food', 'meds', 'move', 'sleep', 'mood', 'body'].flatMap((c) =>
    ['surface', 'surface-2'].map((b) => ['cat-' + c, b] as [string, string]),
  ),
];

describe('colours of the living worlds', () => {
  for (const w of WORLD_IDS)
    for (const mode of ['l', 'd'] as const)
      it(`${w} ${mode === 'l' ? 'light' : 'dark'}: text 4.5 to 1, controls 3 to 1`, () => {
        const block = css.match(new RegExp(`\\[data-world='${w}'\\] \\{([^}]*)\\}`))![1];
        const get = (n: string) => {
          const v = new RegExp(`--${mode}-${n}: (#[0-9a-f]{6})`).exec(block);
          if (!v) throw new Error(`${w} has no --${mode}-${n}`);
          return v[1];
        };
        const low = (pairs: Array<[string, string]>, min: number) =>
          pairs
            .map(([a, b]) => ({ p: `${a} on ${b}`, r: ratio(get(a), get(b)) }))
            .filter((x) => x.r < min)
            .map((x) => `${x.p} ${x.r.toFixed(2)}`);
        expect([...low(TEXT, 4.5), ...low(CONTROL, 3)]).toEqual([]);
      });
});
