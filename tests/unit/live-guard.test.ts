// Live updates guard (docs/LIVE-UPDATES.md): every change goes through the store's one path, so every screen, the
// widgets and the alarms hear about it. This fails when code writes to storage itself, changes the store's data or
// settings in place, or when a screen keeps its own copy of shared data.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SRC = join(ROOT, 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.d\.ts$/.test(n) ? [p] : [];
  });
}

const ALL = files(SRC).map((p) => ({ path: relative(ROOT, p).replace(/\\/g, '/'), text: readFileSync(p, 'utf8') }));
/** Only the store itself (and its helpers) writes to storage. */
const STORAGE = (p: string) => p.startsWith('src/lib/storage/');

/** Code lines only: comments are skipped. */
function lines(text: string): { n: number; line: string }[] {
  return text
    .split('\n')
    .map((line, i) => ({ n: i + 1, line }))
    .filter(({ line }) => !/^\s*(\/\/|\*|\/\*)/.test(line));
}

function hits(rx: RegExp, keep: (p: string) => boolean): string[] {
  const out: string[] = [];
  for (const f of ALL) {
    if (!keep(f.path)) continue;
    for (const { n, line } of lines(f.text)) if (rx.test(line)) out.push(`${f.path}:${n}: ${line.trim()}`);
  }
  return out;
}

describe('live updates guard', () => {
  it('nothing outside the store writes to storage directly', () => {
    const rx = /\b(lsSet|lsSetJson|lsDel)\(|localStorage\.(setItem|removeItem|clear)\(/;
    expect(hits(rx, (p) => !STORAGE(p))).toEqual([]);
  });

  it('nothing outside the store replaces or edits its data or settings in place', () => {
    const assign = /\bstore\.(data|settings)\b(\.\w+|\[[^\]]*\])*\s*(=(?!=)|\+=|-=)/;
    const mutate =
      /Object\.assign\(\s*store\.(data|settings)|delete\s+store\.(data|settings)|\bstore\.(data|settings)(\.\w+|\[[^\]]*\])+\.(push|splice|pop|shift|unshift|sort|reverse)\(/;
    expect(hits(assign, (p) => !STORAGE(p))).toEqual([]);
    expect(hits(mutate, (p) => !STORAGE(p))).toEqual([]);
  });

  it('only the store sends the change (no save or redraw calls of its own)', () => {
    const rx = /\b(saveData|saveSettings|writeQuiet)\(\)|\bstore\.emit\(/;
    expect(hits(rx, (p) => !STORAGE(p))).toEqual([]);
  });

  it('screens change things only through actions', () => {
    const rx = /\bstore\.(commit|patchSettings|updateData|setLocal|setLocalJson|touch|reload|wipe)\(/;
    expect(hits(rx, (p) => p.endsWith('.tsx'))).toEqual([]);
  });

  it('screens keep no copy of shared data (edit drafts are marked live-ok)', () => {
    const out: string[] = [];
    for (const f of ALL) {
      if (!f.path.endsWith('.tsx')) continue;
      const ls = f.text.split('\n');
      ls.forEach((line, i) => {
        if (!/\b(useState|useRef)\b.*\b(store\.|lsGet|lsJson)/.test(line)) return;
        if (/store\.init\(\)/.test(line)) return;
        if (/live-ok:/.test(ls[i - 1] || '') || /live-ok:/.test(line)) return;
        out.push(`${f.path}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(out).toEqual([]);
  });

  it('the guard finds a direct write when there is one', () => {
    expect(/\b(lsSet|lsSetJson|lsDel)\(/.test("lsSet(KEYS.theme, 'x')")).toBe(true);
    expect(/\bstore\.(data|settings)\b(\.\w+|\[[^\]]*\])*\s*(=(?!=)|\+=|-=)/.test('store.settings.todos = []')).toBe(
      true,
    );
    expect(/\bstore\.(data|settings)\b(\.\w+|\[[^\]]*\])*\s*(=(?!=)|\+=|-=)/.test('if (store.settings.x === 1)')).toBe(
      false,
    );
  });
});
