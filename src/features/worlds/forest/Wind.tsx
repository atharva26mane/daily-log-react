// Wind: now and then by itself, on a touch of the trees, and each time something good is logged (from anywhere).
import { useEffect, useRef } from 'react';
import { animateAll, gust, useEvery, useStage } from '../stage';
import type { WorldModel } from '../types';

export function blow(root: HTMLElement | null): void {
  gust(root);
  animateAll(root, '[data-l]', (n) => {
    n.animate?.(
      [{ translate: '0 0' }, { translate: -90 - Number(n.dataset.l) * 14 + 'px 26px' }, { translate: '0 0' }],
      { duration: 3600, easing: 'ease-in-out' },
    );
  });
}

export function Wind({ m, storm }: { m: WorldModel; storm: boolean }) {
  const stage = useStage();
  useEvery(storm ? 5000 : 16_000, () => blow(stage.current));
  useEffect(() => {
    const t = setTimeout(() => blow(stage.current), 1800);
    return () => clearTimeout(t);
  }, [stage]);
  const done = m.todos.rows.filter((t) => t.done).length;
  const last = useRef({ ml: m.water.ml, done });
  useEffect(() => {
    const was = last.current;
    last.current = { ml: m.water.ml, done };
    if (m.water.ml > was.ml || done > was.done) blow(stage.current);
  }, [m.water.ml, done, stage]);
  return null;
}
