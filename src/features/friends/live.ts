// The board with my own row kept live: a drink or a to-do logged anywhere moves my points (and my place) at once,
// before the server has them. The other rows are the server's.
import type { LbRow } from '../../lib/social/rpc';

export function liveRows(rows: readonly LbRow[], mine: { points: number; daily: number[] }): LbRow[] {
  const at = rows.findIndex((r) => r.is_me);
  if (at < 0) return rows.slice();
  const me = { ...rows[at], daily: mine.daily };
  if (me.points === mine.points) return rows.map((r, i) => (i === at ? me : r));
  me.points = mine.points;
  const others = rows.filter((_, i) => i !== at);
  // a cut-off board (only the best, then me far below) keeps the server's rank until I pass someone on it
  const whole = rows[rows.length - 1].rank <= rows.length;
  let to = others.findIndex((r) => r.points < me.points);
  if (to < 0) to = others.length;
  if (!whole && to >= at) return rows.map((r, i) => (i === at ? me : r));
  const out = [...others.slice(0, to), me, ...others.slice(to)];
  return out.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Plain words for a board that did not load. */
export function boardTrouble(err: string, online: boolean): { offline: boolean; title: string; text: string } {
  const offline = !online || /fetch|network|offline|internet|load failed/i.test(err);
  return offline
    ? {
        offline,
        title: 'No internet right now',
        text: 'Your points are safe on this phone. The board comes back when you are online.',
      }
    : {
        offline,
        title: 'The board did not load',
        text: err.replace(/^Could not load the board\.\s*/, '') || 'Please try once more.',
      };
}
