// Insights sheet (#insights-modal, FEATURES 18): streak stats, 7-day water bars with the goal line, 5-week heat map,
// trends (weight / sleep / stool) and "Copy last 7 days". Ports the markup (index.html ~2246-2267), the insights
// block (`render`, bar / heat clicks; ~5921-5968), the week note + copy (~6043-6066) and the trends block
// (`weightView`, `barView`, `sleepView`, `stoolView`, `render`; ~6068-6127). Logic: src/lib/insights.
import { useState, type ReactNode } from 'react';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { categoryState } from '../../lib/categories/categories';
import { formatDayForCopy } from '../../lib/copy/dayCopy';
import {
  STAT_LABELS,
  WEEK_COPIED_TOAST,
  WEEK_COPY_FAIL_TOAST,
  WEEK_EMPTY_TOAST,
  heatMap,
  insightBars,
  insightStats,
  sleepView,
  stoolView,
  weekCopyText,
  weekNote,
  weekStats,
  weightView,
  type BarView,
  type InsCtx,
} from '../../lib/insights';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { getWaterTotal } from '../../lib/history/water';
import { extractWaterMl, getWaterTotal as dayWaterTotal } from '../../lib/water/amount';
import { browserCopy } from './clipboard';

type TrendTab = 'weight' | 'sleep' | 'stool';
/** The trend tab stays as it was between openings (old module variable). */
let trendTab: TrendTab = 'weight';

const TABS: [TrendTab, string][] = [
  ['weight', 'Weight'],
  ['sleep', 'Sleep'],
  ['stool', 'Stool'],
];

/** Tap a bar or a heat-map day: close Insights and open that day (old click handler). */
function openDate(k: string) {
  ui.close('insights');
  ui.setDay(k === getTodayKey() ? null : k);
  if (ui.tab === 'history') ui.setTab('home');
  window.scrollTo(0, 0);
}

function Bars({ v }: { v: BarView }) {
  return (
    <>
      <div className="tr-top">
        <b>{v.top}</b>
        <span>{v.label}</span>
      </div>
      <div className="tr-bars">
        {v.bars.map((b, i) => (
          <i key={i} className={b.good ? 'hi' : ''} style={{ height: b.h + '%' }} title={b.title} />
        ))}
      </div>
      <div className="tr-days">
        {v.days.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
    </>
  );
}

function trend(tab: TrendTab, now: Date): { html: ReactNode; note: string } {
  const data = store.data;
  if (tab === 'weight') {
    const w = weightView(data, now);
    if (w.empty) return { html: <div className="tr-empty">{w.empty}</div>, note: '' };
    return {
      html: (
        <>
          <div className="tr-top">
            <b>{w.top}</b>
            <span>{w.sub}</span>
          </div>
          <svg className="tr-svg" viewBox="0 0 300 110" preserveAspectRatio="none" aria-label="Weight, last 30 days">
            <line className="tr-axis" x1="0" x2="300" y1="96" y2="96" />
            <path className="tr-area" d={w.area} />
            <path className="tr-line" d={w.line} />
            {w.dots.map((c, i) => (
              <circle key={i} className="tr-dot" cx={c[0]} cy={c[1]} r="3.5" />
            ))}
          </svg>
        </>
      ),
      note: w.note,
    };
  }
  const v = tab === 'sleep' ? sleepView(data, now) : stoolView(data, now);
  if (!v.view) return { html: <div className="tr-empty">{v.empty}</div>, note: '' };
  return { html: <Bars v={v.view} />, note: v.note };
}

function Body() {
  const s = useStore();
  const [tab, setTab] = useState<TrendTab>(trendTab);
  const now = new Date();
  const c: InsCtx = { data: s.data, target: s.waterTarget, waterTotal: getWaterTotal };
  const st = insightStats(c, now);
  const bars = insightBars(c, now);
  const heat = heatMap(c, now);
  const wk = weekStats(c, now);
  const tr = trend(tab, now);
  const stats = [st.cur, st.best, st.avg, st.logged + '/7'];

  const copyWeek = async () => {
    const now2 = new Date();
    const c2: InsCtx = { data: store.data, target: store.waterTarget, waterTotal: getWaterTotal };
    const st2 = weekStats(c2, now2);
    const cats = categoryState(store.settings).categories;
    const txt = weekCopyText(st2, store.waterTarget, c2, (k) =>
      formatDayForCopy(store.data, k, now2, {
        waterMl: extractWaterMl,
        waterTotal: dayWaterTotal,
        cats,
        goal: store.waterTarget,
      }),
    );
    if (txt == null) {
      toast(WEEK_EMPTY_TOAST);
      return;
    }
    const ok = await browserCopy(txt);
    toast(ok ? WEEK_COPIED_TOAST : WEEK_COPY_FAIL_TOAST);
  };

  return (
    <>
      <div className="chat-head">
        <h2 className="sheet-title">Insights</h2>
        <div className="chat-head-btns">
          <button id="insights-close-btn" onClick={() => ui.close('insights')}>
            Done
          </button>
        </div>
      </div>
      <div className="ins-stats" id="ins-stats">
        {STAT_LABELS.map((l, i) => (
          <div className="ins-stat" key={l}>
            <b>{stats[i]}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <div className="set-label">Water, last 7 days</div>
      <div className="ins-chart" id="ins-chart">
        <div className="ins-goal" style={{ bottom: bars.goalBottom + 'px' }} />
        {bars.bars.map((b) => (
          <button
            key={b.k}
            className={'ins-col' + (b.met ? ' met' : '') + (b.today ? ' today' : '')}
            data-date={b.k}
            aria-label={b.label}
            onClick={() => openDate(b.k)}
          >
            <div className="ins-bar" style={{ height: b.h + 'px' }} />
            <div className="ins-day">{b.day}</div>
          </button>
        ))}
      </div>
      <p className="set-note" id="ins-chart-note">
        {bars.note}
      </p>
      <div className="set-label" style={{ marginTop: 12 }}>
        Last 5 weeks
      </div>
      <div className="ins-heat" id="ins-heat">
        {heat.map((h, i) =>
          h.k == null ? (
            <span key={'e' + i} className="ins-cell empty" />
          ) : (
            <button
              key={h.k}
              className={'ins-cell h' + h.lvl + (h.now ? ' now' : '')}
              data-date={h.k}
              aria-label={h.label}
              onClick={() => openDate(h.k as string)}
            />
          ),
        )}
      </div>
      <div className="ins-legend">
        <span>
          <i className="h3" />
          Goal met
        </span>
        <span>
          <i className="h2" />
          Some water
        </span>
        <span>
          <i className="h1" />
          Logged
        </span>
        <span>
          <i className="h0" />
          Nothing
        </span>
      </div>
      <div className="set-label" style={{ marginTop: 16 }}>
        Trends
      </div>
      <div className="seg" id="tr-seg" role="tablist">
        {TABS.map((t) => (
          <button
            key={t[0]}
            className={tab === t[0] ? 'on' : undefined}
            data-t={t[0]}
            onClick={() => {
              trendTab = t[0];
              setTab(t[0]);
            }}
          >
            {t[1]}
          </button>
        ))}
      </div>
      <div className="tr-box" id="tr-box">
        {tr.html}
      </div>
      <p className="set-note" id="tr-note">
        {tr.note}
      </p>
      <div className="ins-copy">
        <div className="set-label">Weekly summary</div>
        <p className="set-note" id="ins-week-note" style={{ margin: '0 4px 8px' }}>
          {weekNote(wk)}
        </p>
        <button className="btn-primary" id="ins-copy-week" onClick={copyWeek}>
          Copy last 7 days
        </button>
        <p className="set-note" style={{ margin: '8px 4px 0' }}>
          Paste it into Claude to review your week.
        </p>
      </div>
    </>
  );
}

/** `#insights-modal`: open it with ui.open('insights'). */
export function InsightsSheet() {
  const { open } = useSheet('insights');
  return (
    <Overlay name="insights" id="insights-modal" sheetClass="settings-sheet" label="Insights">
      {open && <Body />}
    </Overlay>
  );
}
