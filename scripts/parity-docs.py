#!/usr/bin/env python3
"""Build docs/parity from the CI screenshots (the parity-shots branch).

Usage: python3 scripts/parity-docs.py <folder with *-old.png / *-new.png> <out folder, e.g. docs/parity>

For each screen that has both pictures it saves one picture with the old app on the left and the new
app on the right (half size, WebP, to keep the repo small), works out how many pixels differ, and
writes README.md with a table: screen, how different, picture. Screens with only one side are listed too.
Needs Pillow.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

names = sorted({p.name.rsplit('-', 1)[0] for p in src.glob('*-old.png')} | {p.name.rsplit('-', 1)[0] for p in src.glob('*-new.png')})
rows, single = [], []
for n in names:
    a, b = src / f'{n}-old.png', src / f'{n}-new.png'
    if not (a.exists() and b.exists()):
        single.append((n, 'old only' if a.exists() else 'new only'))
        continue
    ia, ib = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if ia.size != ib.size:
        ib = ib.resize(ia.size)
    diff = ImageChops.difference(ia, ib).convert('L').point(lambda v: 255 if v > 24 else 0)
    pct = 100.0 * sum(diff.histogram()[255:]) / (ia.size[0] * ia.size[1])
    w, h = ia.size[0] // 2, ia.size[1] // 2
    pair = Image.new('RGB', (w * 2 + 8, h), 'white')
    pair.paste(ia.resize((w, h)), (0, 0))
    pair.paste(ib.resize((w, h)), (w + 8, 0))
    pair.save(out / f'{n}.webp', 'WEBP', quality=72, method=6)
    rows.append((n, pct))

perf = src / 'perf.json'
lines = [
    '# Old vs new, screen by screen',
    '',
    'Each picture shows the old app on the left and the new app on the right, at 390 x 844, with the same',
    'saved data and the clock fixed at 12 Dec 2026, 10:18. "Different pixels" is the share of pixels that',
    'clearly differ. Small numbers usually mean moving parts (clouds, fireflies, random leaves, a count-up',
    'caught at another moment); look at the picture before reading anything into a number.',
    '',
    'Made by `scripts/parity-docs.py` from the CI screenshots (branch `parity-shots`).',
    '',
    '| Screen | Different pixels | Picture |',
    '| --- | --- | --- |',
]
for n, pct in sorted(rows, key=lambda r: -r[1]):
    lines.append(f'| {n} | {pct:.1f}% | ![{n}]({n}.webp) |')
if single:
    lines += ['', '## Only one side', '', 'The old app cannot reach these in tests (its sign-in library is loaded from the internet, which tests block).', '']
    lines += [f'- {n}: {why}' for n, why in single]
if perf.exists():
    lines += ['', '## Speed', '', '```json', json.dumps(json.loads(perf.read_text()), indent=2), '```']
(out / 'README.md').write_text('\n'.join(lines) + '\n')
print(len(rows), 'pairs,', len(single), 'single')
