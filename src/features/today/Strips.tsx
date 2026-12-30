// The Home strips under the to-do strip: Plans (old index.html ~8328-8336), Snippets (~8733-8742) and Your forest
// (~9757-9768). Each opens its sheet like the old document click handlers (~8387, ~8948, ~9864).
import { useEffect, useRef } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  firstDay,
  forestStats,
  forestStripSub,
  FOREST_REDRAW_MS,
  plantSvg,
  shouldPlant,
  stripDays,
} from '../../lib/forest/forest';
import { planStrip, type PlanItem, type PlanTodo } from '../../lib/plans/plans';
import { stripView } from '../../lib/social/snippets';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { dayEntries, getWaterTotal } from '../../lib/water/amount';
import { reducedMotion, useHomeBus, useNow } from './homeBus';

const Chev = () => (
  <svg className="ps-chev" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export function PlanStrip({ past }: { past: boolean }) {
  useStore();
  const s = store.settings as { plans?: PlanItem[]; todos?: PlanTodo[] };
  const v = planStrip(s.plans, s.todos, past);
  return (
    <button
      className="todo-strip plan-strip"
      id="plan-strip"
      type="button"
      aria-label="Open plans"
      hidden={!v}
      onClick={() => ui.open('plans')}
    >
      {v && (
        <>
          <svg className="ps-ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="6" cy="19" r="3" />
            <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
            <circle cx="18" cy="5" r="3" />
          </svg>
          <span className="ps-main">
            <b>{v.title}</b>
            <small>{v.sub}</small>
          </span>
          <Chev />
        </>
      )}
    </button>
  );
}

export function SnippetsStrip({ past }: { past: boolean }) {
  const bus = useHomeBus();
  const v = stripView({ ...bus.snippets, viewingPastDay: past });
  return (
    <button
      className="todo-strip sn-strip"
      id="sn-strip"
      type="button"
      aria-label="Open Snippets"
      hidden={v.hidden}
      onClick={() => ui.open('snippets', 'tray')}
    >
      {!v.hidden && (
        <>
          <span className="sn-mini" aria-hidden="true">
            <i></i>
            <i></i>
          </span>
          <span className="ps-main">
            <b>Snippets</b>
            <small>{v.sub}</small>
          </span>
          {v.dot ? <span className="sn-dot">{v.dot}</span> : null}
          <Chev />
        </>
      )}
    </button>
  );
}

export function ForestStrip({ past }: { past: boolean }) {
  useStore();
  const now = useNow(FOREST_REDRAW_MS);
  const lastMet = useRef<boolean | null>(null);
  const nowTree = useRef<SVGSVGElement>(null);
  const today = getTodayKey(now);
  const goal = store.waterTarget;
  const waterOf = (k: string) => getWaterTotal(dayEntries(store.data, k), store.settings);
  const first = firstDay(store.data, today);
  const days = stripDays(first, today, waterOf, goal);
  const sub = forestStripSub(forestStats(first, today, waterOf, goal));
  const met = waterOf(today) >= goal;
  useEffect(() => {
    if (past) return;
    if (shouldPlant(lastMet.current, met, reducedMotion())) {
      const t = nowTree.current;
      if (t) {
        t.classList.remove('plant');
        void t.getBoundingClientRect();
        t.classList.add('plant');
      }
    }
    lastMet.current = met;
  });
  return (
    <button
      className="todo-strip fr-strip"
      id="fr-strip"
      type="button"
      aria-label="Open your forest"
      hidden={past}
      onClick={() => ui.open('forest')}
    >
      {!past && (
        <>
          <span className="fr-mini">
            {days.map((d) => (
              <svg
                key={d.key}
                ref={d.now ? nowTree : undefined}
                className={'fr-mini-t' + (d.now ? ' now' : '')}
                viewBox="-18 -48 36 52"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: plantSvg(d.kind.k, d.seed, d.kind.p || 0) }}
              ></svg>
            ))}
          </span>
          <span className="ps-main">
            <b>Your forest</b>
            <small>{sub}</small>
          </span>
          <svg viewBox="0 0 24 24" className="fr-chev" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </>
      )}
    </button>
  );
}
