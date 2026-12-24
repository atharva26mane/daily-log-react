// Fails when a raw colour (hex / rgb / rgba) appears outside the palette files and src/design/tokens.css
// (the design kit's theme colours live there, as in the old kit), or when a var(--c-*) is used but not defined.
// Run: npm run check:tokens
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PALETTES = ['src/design/palette.css', 'src/design/palette-extra.css', 'src/design/jsPalette.ts'];
// Files that may hold raw colours (their var(--c-*) uses are still checked).
// The 3D shore scene paints its own sand, sea and shell colours.
const RAW_OK = [...PALETTES, 'src/design/tokens.css', 'src/features/today/shore3d/scene.ts'];
// The living worlds paint scenery: their own folder and palettes hold raw colours.
const RAW_OK_DIRS = ['src/features/worlds/', 'src/design/worlds/'];
const COLOR = /#[0-9a-fA-F]{8}(?![\w-])|#[0-9a-fA-F]{6}(?![\w-])|#[0-9a-fA-F]{3,4}(?![\w-])|rgba?\(\s*\d/g;
function walk(d, out = []) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(css|tsx|ts)$/.test(f)) out.push(p);
  }
  return out;
}
const defined = new Set();
for (const p of PALETTES) for (const m of readFileSync(p, 'utf8').matchAll(/(--c-[\w-]+)\s*:/g)) defined.add(m[1]);
let bad = 0;
for (const f of walk('src')) {
  const rel = f.replaceAll('\\', '/');
  if (PALETTES.includes(rel)) continue;
  const text = readFileSync(f, 'utf8');
  // Allow colours inside data: URIs and SVG markup strings that are marked as assets.
  const scrub = text.replace(/url\([^)]*\)/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const raw0 = (f.endsWith('.css') ? scrub : scrub.replace(/\/\/.*$/gm, '')).match(COLOR);
  const raw =
    raw0 && raw0.length
      ? f.endsWith('.css')
        ? scrub.match(
            /#[0-9a-fA-F]{8}(?![\w-])|#[0-9a-fA-F]{6}(?![\w-])|#[0-9a-fA-F]{3,4}(?![\w-])|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\)/g,
          )
        : raw0
      : null;
  if (raw && !RAW_OK.includes(rel) && !RAW_OK_DIRS.some((d) => rel.startsWith(d)) && !/\.svg\.tsx$|icons\.tsx$/.test(f)) {
    console.log(`raw colour in ${f}: ${[...new Set(raw)].slice(0, 5).join(' ')}`);
    bad++;
  }
  for (const m of text.matchAll(/var\((--c-[\w-]+)/g)) {
    if (!defined.has(m[1])) {
      console.log(`undefined colour token ${m[1]} in ${f}`);
      bad++;
    }
  }
}
if (bad) {
  console.log(`${bad} problem(s)`);
  process.exit(1);
}
console.log('tokens OK');
