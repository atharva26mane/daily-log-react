/** How big to draw the groups of five in a w x h space, and how many old marks do not fit (always whole fives). */
export function fit(count: number, w: number, h: number): { scale: number; hidden: number } {
  const groups = Math.ceil(count / 5);
  const room = (s: number, height: number) => {
    const cols = Math.max(1, Math.floor((w + 8) / (56 * s + 8)));
    const rows = Math.max(1, Math.floor((height + 6) / (44 * s + 6)));
    return cols * rows;
  };
  for (const scale of [1.5, 1.2, 1, 0.8, 0.65]) if (room(scale, h) >= groups) return { scale, hidden: 0 };
  const shown = room(0.65, h - 18); // one line goes to "+N before"
  return { scale: 0.65, hidden: Math.max(0, groups - shown) * 5 };
}
