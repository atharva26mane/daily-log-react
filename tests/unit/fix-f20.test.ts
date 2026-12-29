import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = (p: string) => readFileSync('src/design/' + p, 'utf8');

describe('text size', () => {
  it.each(['l', 'xl'])('%s reaches kit sheets and the world cards', (size) => {
    const rule = `body[data-ts="${size}"] :is(.ds-sheet, .wd-extras) > *, body[data-ts="${size}"] .ww-body > :not(.ww-drift)`;
    expect(css('legacy/01-main.css')).toContain(rule);
  });
});

describe('Himalaya "Same as phone" on a light phone', () => {
  it('keeps the yellow text on primary buttons', () => {
    expect(css('worlds/kit.css')).toMatch(
      /@media not all and \(prefers-color-scheme: dark\) \{\s*html\[data-look='worlds'\]\[data-world='himalaya'\]\[data-mode='device'\][^\n]*color: #ffd34d/,
    );
  });
});
