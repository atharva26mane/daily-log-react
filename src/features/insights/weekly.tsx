// Weekly summary (FEATURES 26): the Home card (#wk-card, Sunday evening) and the sheet (#wk-modal, "This week" /
// "Last week"). Ports `weekHtml`, `wkCard`, `wkSheet`, `wkOpen` and the [data-wk] click handler of the p5-rewards
// block (index.html ~10630-10665) and the #wk-modal markup (~3060). Logic: src/lib/rewards/weekly.ts.
import { useEffect, useState } from 'react';
import { ui, useSheet, useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { Button, SegmentedControl } from '../../components/kit';
import { toast } from '../../components/toast';
import { getWaterTotal } from '../../lib/history/water';
import {
  WK_HIDDEN_TOAST,
  copyToast,
  hideKey,
  showWeekCard,
  weekData,
  weekText,
  weekView,
  type WeekCtx,
} from '../../lib/rewards';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { browserCopy } from './clipboard';
import { WorldBand } from '../worlds/band';
import { StateView } from '../states/StateView';
import './insights.css';
import { setPref } from '../../app/actions';

/** Sheet name of the weekly summary (old #wk-modal). */
export const WEEKLY_SHEET = 'weekly';

/** Old `wkOpen`: every other sheet closes, the sheet opens on "This week". */
export function openWeekly() {
  ui.openNames().forEach((n) => ui.close(n));
  ui.open(WEEKLY_SHEET, { off: 0 });
}

function ctx(): WeekCtx {
  const s = store.settings;
  return {
    data: store.data,
    todos: s.todos,
    doneLog: s.doneLog,
    target: store.waterTarget,
    badges: s.badges,
    waterTotal: getWaterTotal,
  };
}

function copyWeek(off: number) {
  const txt = weekText(weekData(off, ctx(), new Date()));
  browserCopy(txt).then((ok) => toast(copyToast(ok)));
}

/** Old `weekHtml(d, mode)`. */
function WeekBody({ off, mode, onHide }: { off: number; mode: 'home' | 'sheet'; onHide?: () => void }) {
  const v = weekView(weekData(off, ctx(), new Date()));
  return (
    <>
      <div className="wk-h">
        <h3>{v.title}</h3>
        <span>{v.range}</span>
      </div>
      <div className="wk-grid">
        {v.tiles.map((t) => (
          <div key={t.label}>
            <b>{t.value}</b>
            <span>{t.label}</span>
          </div>
        ))}
      </div>
      <p className="wk-line">
        <b>Best day:</b> {v.best}
      </p>
      <p className="wk-line">
        <b>Badges this week:</b> {v.badges}
      </p>
      <div className="wk-btns">
        <Button variant="secondary" data-wk="copy" onClick={() => copyWeek(off)}>
          Copy summary
        </Button>
        {mode === 'home' && (
          <Button variant="ghost" data-wk="hide" onClick={onHide}>
            Hide this week
          </Button>
        )}
      </div>
    </>
  );
}

/** Ticks every 60 s and when the app comes back (old `tick`), so the Sunday 18:00 card appears on time. */
function useMinuteTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const bump = () => set((n) => n + 1);
    const t = setInterval(bump, 60000);
    const vis = () => {
      if (!document.hidden) bump();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
}

/** `<section class="wk-card wk" id="wk-card">` for the Home page: Sunday 18:00 until the Monday 4 AM rollover. */
export function WeekCard() {
  useStore();
  const day = useUi().day;
  useMinuteTick();
  const [, redraw] = useState(0);
  const now = new Date();
  const past = day != null && day !== getTodayKey(now);
  const show = showWeekCard(now, lsGet(hideKey(now)) === '1', past);
  if (!show) return <section className="wk-card wk" id="wk-card" aria-label="Weekly summary" hidden />;
  return (
    <section className="wk-card wk" id="wk-card" aria-label="Weekly summary">
      <WeekBody
        off={0}
        mode="home"
        onHide={() => {
          setPref(hideKey(new Date()), '1');
          redraw((n) => n + 1);
          toast(WK_HIDDEN_TOAST);
        }}
      />
    </section>
  );
}

function SheetBody() {
  useStore();
  const arg = ui.arg<{ off?: number }>(WEEKLY_SHEET);
  const [seen, setSeen] = useState(arg);
  const [off, setOff] = useState(0);
  if (arg !== seen) {
    setSeen(arg);
    setOff(0);
  }
  const d = weekData(off, ctx(), new Date());
  const v = weekView(d);
  const empty = d.any === 0 && d.todos === 0 && d.badges.length === 0;
  return (
    <div id="wk-body">
      <WorldBand
        screen="insights"
        title={
          <div className="ix-head">
            <h2>Weekly summary</h2>
            <Button variant="ghost" data-wk="close" onClick={() => ui.close(WEEKLY_SHEET)}>
              Done
            </Button>
          </div>
        }
      />
      <SegmentedControl
        id="wk-seg"
        label="Week"
        options={[
          { value: 'off0', label: 'This week' },
          { value: 'off1', label: 'Last week' },
        ]}
        value={off === 0 ? 'off0' : 'off1'}
        onChange={(x) => setOff(x === 'off0' ? 0 : -1)}
      />
      <div className="wks-head" style={{ marginTop: 'var(--sp-4)' }}>
        <h3 className="ds-h3">{v.title}</h3>
        <p className="wks-range">{v.range}</p>
      </div>
      {empty ? (
        <StateView kind="empty" text='No logs this week. Log water, like "water 250ml".' />
      ) : (
        <>
          <div className="wks-grid">
            {v.tiles.map((t) => (
              <div key={t.label}>
                <b>{t.value}</b>
                <span>{t.label}</span>
              </div>
            ))}
          </div>
          <p className="wks-line">
            <b>Best day:</b> {v.best}
          </p>
          <p className="wks-line">
            <b>Badges this week:</b> {v.badges}
          </p>
          <Button
            variant="primary"
            block
            className="ix-act"
            icon="copy"
            haptic="success"
            data-wk="copy"
            onClick={() => copyWeek(off)}
          >
            Copy summary
          </Button>
        </>
      )}
    </div>
  );
}

/** `#wk-modal`, opened from History ("See my week") with openWeekly(). */
export function WeeklySheet() {
  const { open } = useSheet(WEEKLY_SHEET);
  return (
    <Overlay name={WEEKLY_SHEET} id="wk-modal" sheetClass="settings-sheet ix-sheet" label="Weekly summary">
      {open && <SheetBody />}
    </Overlay>
  );
}
