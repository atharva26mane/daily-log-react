// Forest sheet ('forest', old #fr-modal ~3052-3054, drawn by `drawForest` / `openForest` ~9737-9754, clicks
// ~9863-9869). The Home strip is in src/features/today (Strips.tsx); the ghost race and the crab are in
// src/features/water. This layer also does the old `window.__forest.celebrate()`: when a badge is earned
// (the 'dl:badge-earned' window event of src/features/insights), the crab is happy for 5 s.
import { useEffect, useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  dayKind,
  firstDay,
  forestCaption,
  forestCells,
  forestStatLabels,
  forestStats,
  FOREST_NOTE,
  FOREST_TITLE,
} from '../../lib/forest/forest';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { dayEntries, getWaterTotal } from '../../lib/water/amount';
import { BADGE_EVENT, BadgeRow } from '../insights';
import { crabCelebrate } from '../water';
import { SheetHead } from '../../components/kit';
import { StateView } from '../states/StateView';
import './forest.css';
import { useWorldId } from '../more/look';
import { SheetScene } from '../more/SheetScene';
import { WorldForest, WorldLegend } from './world.svg';
import './forest.worlds.css';
import { ForestLegend, ForestScene } from './scene.svg';

const NAME = 'forest';

function ForestBody() {
  useStore();
  const world = useWorldId();
  const now = new Date();
  const today = getTodayKey(now);
  // old openForest: the sheet opens with today picked
  const [selKey, setSelKey] = useState(today);
  const goal = store.waterTarget;
  const waterOf = (k: string) => getWaterTotal(dayEntries(store.data, k), store.settings);
  const first = firstDay(store.data, today);
  const st = forestStats(first, today, waterOf, goal);
  const cells = forestCells(first, today, waterOf, goal);
  const planted = Object.keys(store.data).some((k) => waterOf(k) > 0);
  const K = selKey ? dayKind(selKey, first, today, waterOf, goal) : null;
  return (
    <div id="fr-body" className="r5-stack">
      <SheetHead
        title={FOREST_TITLE}
        closeLabel="Done"
        closeAttrs={{ 'data-fr': 'close' }}
        onClose={() => ui.close(NAME)}
      />
      <div className="fr-stats">
        {forestStatLabels(st).map(([n, l]) => (
          <div key={l}>
            <b>{n}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <BadgeRow />
      <div className="fr-scene">
        {world ? (
          <WorldForest world={world} cells={cells} selKey={selKey} onPick={setSelKey} />
        ) : (
          <ForestScene cells={cells} selKey={selKey} onPick={setSelKey} />
        )}
      </div>
      <p className="fr-cap" aria-live="polite">
        {forestCaption(selKey, K)}
      </p>
      {planted ? null : <StateView kind="empty" text="Log water to grow your first tree." />}
      {world ? <WorldLegend world={world} /> : <ForestLegend />}
      <p className="r5-note">{FOREST_NOTE}</p>
    </div>
  );
}

export function ForestLayer() {
  const { open } = useSheet(NAME);
  // old openForest closed every other open sheet first
  useEffect(() => {
    if (!open) return;
    ui.openNames().forEach((n) => {
      if (n !== NAME) ui.close(n);
    });
  }, [open]);
  // old window.__forest.celebrate(), called by the badge check
  useEffect(() => {
    const on = () => crabCelebrate();
    window.addEventListener(BADGE_EVENT, on);
    return () => window.removeEventListener(BADGE_EVENT, on);
  }, []);
  return (
    <Overlay name={NAME} id="fr-modal" label="Your forest" sheetClass="settings-sheet r5-sheet">
      <SheetScene place="forest" />
      <ForestBody />
    </Overlay>
  );
}
