import { describe, expect, it } from 'vitest';
import { heroScene } from '../../src/lib/home/hero';

// Guards against colour names leaking into SVG text as code (e.g. fill=C.c_fff) instead of values.
describe('SVG strings carry real colours', () => {
  for (const th of ['forest', 'volcano', 'himalaya'] as const)
    for (const pt of ['dawn', 'day', 'dusk', 'night'] as const)
      it(`hero ${th} ${pt}`, () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = heroScene(th as any, pt as any);
        expect(s).not.toMatch(/C\.c_|PAL\.c_|=undefined/);
      });
});
