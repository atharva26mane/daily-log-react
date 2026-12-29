// A small drawing for each world, in the theme's own colours.
import type { WorldId } from '../../lib/settings/look';

const SHAPES: Record<WorldId, string> = {
  forest: 'M60 22 36 62h12L32 88h56L72 62h12zM56 88h8v12h-8z',
  volcano: 'M48 42h24l24 54H24zM54 36a6 6 0 1 0 .1 0M68 22a8 8 0 1 0 .1 0',
  himalaya: 'M14 94 48 36l14 24 12-18 32 52z',
  ocean:
    'M16 62q11-12 22 0t22 0t22 0t22 0v10q-11-12-22 0t-22 0t-22 0t-22 0zM16 82q11-12 22 0t22 0t22 0t22 0v10q-11-12-22 0t-22 0t-22 0t-22 0z',
  monsoon:
    'M36 56a14 14 0 0 1 4-28 20 20 0 0 1 37-2 15 15 0 0 1 4 30zM40 68l-6 18h8l6-18zM60 68l-6 18h8l6-18zM80 68l-6 18h8l6-18z',
};

export function StateArt({ world }: { world: WorldId }) {
  return (
    <svg viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="58" style={{ fill: 'var(--accent-soft)' }} />
      <path d={SHAPES[world]} style={{ fill: 'var(--accent)' }} />
    </svg>
  );
}
