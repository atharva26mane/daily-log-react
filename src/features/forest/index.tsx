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
import { ForestLegend, ForestScene } from './scene.svg';

const NAME = 'forest';

function ForestBody() {
  useStore();
  const now = new Date();
  const today = getTodayKey(now);
  // old openForest: the sheet opens with today picked
  const [selKey, setSelKey] = useState(today);
  const goal = store.waterTarget;
  const waterOf = (k: string) => getWaterTotal(dayEntries(store.data, k));
  const first = firstDay(store.data, today);
  const st = forestStats(first, today, waterOf, goal);
  const cells = forestCells(first, today, waterOf, goal);
  const K = selKey ? dayKind(selKey, first, today, waterOf, goal) : null;
  return (
    <div id="fr-body">
      <div className="chat-head">
        <h2 className="sheet-title">{FOREST_TITLE}</h2>
        <div className="chat-head-btns">
          <button type="button" data-fr="close" onClick={() => ui.close(NAME)}>
            Done
          </button>
        </div>
      </div>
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
        <ForestScene cells={cells} selKey={selKey} onPick={setSelKey} />
      </div>
      <p className="fr-cap" aria-live="polite">
        {forestCaption(selKey, K)}
      </p>
      <ForestLegend />
      <p className="set-note">{FOREST_NOTE}</p>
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
    <Overlay name={NAME} id="fr-modal" label="Your forest" sheetClass="settings-sheet">
      <ForestBody />
    </Overlay>
  );
}
