// History's Best and worst day sheet: best and worst day over a range (this week, last week, this month, last month).
import { useState } from 'react';
import { useStore } from '../../app/useStore';
import { ChoiceChips } from '../../components/kit';
import {
  BW_NOT_ENOUGH,
  BW_RULE,
  RANGE_KINDS,
  bestWorst,
  bwRowText,
  getWaterTotal,
  rangeKeys,
  type DayScore,
  type RangeKind,
} from '../../lib/history';
import { DayObject, useHistoryWorld } from './DayObject';
import { keep } from './keep';
import { openDay } from './openDay';

function Row({ cls, label, d }: { cls: 'best' | 'worst'; label: string; d: DayScore }) {
  const t = bwRowText(d);
  const world = useHistoryWorld();
  return (
    <button type="button" className={'hist-row hist-bw-row ' + cls} data-open={d.k} onClick={() => openDay(d.k)}>
      {world && <DayObject world={world} state={d.met ? 'reached' : 'partly'} />}
      <span className="hist-k">{label}</span>
      <span className="hist-m">
        <b>{t.day}</b>
        <small>{t.sub}</small>
      </span>
      <span className="hist-score" aria-label={'score ' + d.score}>
        {d.score}
      </span>
    </button>
  );
}

export function BestWorst() {
  const s = useStore();
  const [kind, setKind] = useState<RangeKind>(keep.bw);
  const now = new Date();
  const r = bestWorst(
    rangeKeys(kind, now),
    {
      data: s.data,
      todos: s.settings.todos,
      doneLog: s.settings.doneLog,
      target: s.waterTarget,
      waterTotal: getWaterTotal,
    },
    now,
  );
  return (
    <div id="p5-bwcard" className="hist-sheet-body" aria-label="Best and worst day">
      <div role="group" aria-label="Range" style={{ marginBottom: 'var(--sp-2)' }}>
        <ChoiceChips
          options={RANGE_KINDS.map((k) => ({ value: k[0] as RangeKind, label: k[1] as string }))}
          value={kind}
          onChange={(k) => {
            keep.bw = k;
            setKind(k);
          }}
        />
      </div>
      {r.enough && r.best && r.worst ? (
        <div className="hist-bw">
          <Row cls="best" label="Best" d={r.best} />
          <Row cls="worst" label="Worst" d={r.worst} />
        </div>
      ) : (
        <p className="hist-note">{BW_NOT_ENOUGH}</p>
      )}
      <p className="hist-note">{BW_RULE}</p>
    </div>
  );
}
