// Insights sheet (#insights-modal, FEATURES 18): streak stats, 7-day water bars with the goal line, 5-week heat map,
// trends (weight / sleep / stool) and "Copy last 7 days". Ports the markup (index.html ~2246-2267), the insights
// block (`render`, bar / heat clicks; ~5921-5968), the week note + copy (~6043-6066) and the trends block
// (`weightView`, `barView`, `sleepView`, `stoolView`, `render`; ~6068-6127). Logic: src/lib/insights.
import { useState, type ReactNode } from 'react';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { Button, haptic, pop, SegmentedControl } from '../../components/kit';
import { toast } from '../../components/toast';
import { StateView } from '../states/StateView';
import { categoryState } from '../../lib/categories/categories';
import { formatDayForCopy } from '../../lib/copy/dayCopy';
import {
  STAT_LABELS,
  WEEK_COPIED_TOAST,
  WEEK_COPY_FAIL_TOAST,
  WEEK_EMPTY_TOAST,
  gentleWaterBest,
  gentleWaterStreak,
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
import { openWeekly } from './weekly';
import { Frozen } from '../track/HomeTrack';
import { TrackInsights } from '../track/InsightsTrack';
import { WorldBand } from '../worlds/band';
import { DayLegend, DayObject, useHistoryWorld } from '../history/DayObject';
import { dayState, firstDay } from '../../lib/history';
import './insights.css';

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
  if (ui.tab !== 'home' && ui.tab !== 'water') ui.setTab('home');
  window.scrollTo(0, 0);
}

function Bars({ v, name }: { v: BarView; name: string }) {
  return (
    <>
      <div className="ixt-top">
        <b>{v.top}</b>
        <span>{v.label}</span>
      </div>
      <div className="ixt-bars" role="img" aria-label={`${name}: ${v.top} ${v.label}`}>
        {v.bars.map((b, i) => (
          <i key={i} className={b.good ? 'hi' : ''} style={{ height: b.h + '%' }} title={b.title} />
        ))}
      </div>
      <div className="ixt-days">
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
    if (w.empty) return { html: <div className="ixt-empty">{w.empty}</div>, note: '' };
    return {
      html: (
        <>
          <div className="ixt-top">
            <b>{w.top}</b>
            <span>{w.sub}</span>
          </div>
          <svg
            className="ixt-svg"
            viewBox="0 0 300 110"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Weight, last 30 days: ${w.top}, ${w.sub}`}
          >
            <line className="ixt-axis" x1="0" x2="300" y1="96" y2="96" />
            <path className="ixt-area" d={w.area} />
            <path className="ixt-line" d={w.line} />
            {w.dots.map((c, i) => (
              <circle key={i} className="ixt-dot" cx={c[0]} cy={c[1]} r="3.5" />
            ))}
          </svg>
        </>
      ),
      note: w.note,
    };
  }
  const v = tab === 'sleep' ? sleepView(data, now) : stoolView(data, now);
  if (!v.view)
    return {
      html: <div className="ixt-empty">{v.empty}</div>,
      // the stool words alone don't say what to type
      note: tab === 'stool' ? 'Log "stool" after you go.' : '',
    };
  return { html: <Bars v={v.view} name={tab === 'sleep' ? 'Sleep' : 'Stool'} />, note: v.note };
}

function Body() {
  const s = useStore();
  const [tab, setTab] = useState<TrendTab>(trendTab);
  const world = useHistoryWorld();
  const now = new Date();
  const first = firstDay(s.data);
  const today = getTodayKey(now);
  const c: InsCtx = { data: s.data, target: s.waterTarget, waterTotal: getWaterTotal };
  const st = insightStats(c, now);
  const bars = insightBars(c, now);
  const heat = heatMap(c, now);
  const wk = weekStats(c, now);
  const tr = trend(tab, now);
  const gentle = gentleWaterStreak(c, now);
  const stats = [gentle.n, Math.max(st.best, gentle.n, gentleWaterBest(c, now)), st.avg, st.logged + '/7'];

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
      <WorldBand
        screen="insights"
        title={
          <div className="ix-head">
            <h2>Insights</h2>
            <Button variant="ghost" id="insights-close-btn" onClick={() => ui.close('insights')}>
              Done
            </Button>
          </div>
        }
      />
      {!first && <StateView kind="empty" text='Log water, like "water 250ml", to see your charts.' />}
      <div className="ix-stats" id="ins-stats">
        {STAT_LABELS.map((l, i) => (
          <div className="ix-stat" key={l}>
            <b>{stats[i]}</b>
            <span>{l}</span>
            {i === 0 && <Frozen n={gentle.frozen.length} />}
          </div>
        ))}
      </div>
      <h3 className="ix-sec">Water, last 7 days</h3>
      <div className="ix-chart" id="ins-chart" role="group" aria-label="Water, last 7 days">
        <div className="ix-goal" style={{ bottom: bars.goalBottom + 'px' }} />
        {bars.bars.map((b) => (
          <button
            key={b.k}
            type="button"
            className={'ix-col' + (b.met ? ' met' : '') + (b.today ? ' today' : '')}
            data-date={b.k}
            aria-label={b.label}
            onClick={(e) => {
              haptic('tap');
              pop(e.currentTarget.querySelector('.ins-bar'));
              openDate(b.k);
            }}
          >
            <div className="ix-bar" style={{ height: b.h + 'px' }} />
            <div className="ix-day">{b.day}</div>
          </button>
        ))}
      </div>
      <p className="ix-note" id="ins-chart-note">
        {bars.bars.some((b) => b.ml > 0) ? bars.note : 'No water in 7 days. Log "water 250ml" to fill the bars.'}
      </p>
      <h3 className="ix-sec">Last 5 weeks</h3>
      <div className="ix-heat" id="ins-heat" role="group" aria-label="Water by day, last 5 weeks">
        {heat.map((h, i) =>
          h.k == null ? (
            <span key={'e' + i} className="ix-cell empty" />
          ) : (
            <button
              key={h.k}
              type="button"
              className={'ix-cell h' + h.lvl + (h.now ? ' now' : '')}
              data-date={h.k}
              aria-label={h.label}
              onClick={(e) => {
                haptic('tap');
                pop(e.currentTarget);
                openDate(h.k as string);
              }}
            >
              {world && (
                <DayObject world={world} n={i % 7} state={dayState(h.k, today, first, h.lvl > 0, h.lvl === 3)} />
              )}
            </button>
          ),
        )}
      </div>
      {world ? (
        <DayLegend world={world} />
      ) : (
        <div className="ix-legend">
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
      )}
      <h3 className="ix-sec">Trends</h3>
      <SegmentedControl
        id="tr-seg"
        label="Trend"
        options={TABS.map((t) => ({ value: t[0], label: t[1] }))}
        value={tab}
        onChange={(v) => {
          trendTab = v;
          setTab(v);
        }}
      />
      <div className="ix-trend" id="tr-box">
        {tr.html}
      </div>
      <p className="ix-note" id="tr-note">
        {tr.note}
      </p>
      <TrackInsights tab={tab} />
      <div className="ix-copy">
        <h3 className="ix-sec" style={{ marginTop: 0 }}>
          Weekly summary
        </h3>
        <p className="ix-note" id="ins-week-note" style={{ marginTop: 0 }}>
          {weekNote(wk)}
        </p>
        {/* the weekly summary lives here only (it left History, ask "Simpler screens and More tab") */}
        <Button
          variant="secondary"
          block
          className="ix-act"
          id="ins-see-week"
          data-wk="open"
          onClick={() => openWeekly()}
        >
          See my week
        </Button>
        <Button
          variant="primary"
          block
          className="ix-act"
          id="ins-copy-week"
          icon="copy"
          haptic="success"
          onClick={copyWeek}
        >
          Copy last 7 days
        </Button>
        <p className="ix-note">Paste it into Claude to review your week.</p>
      </div>
    </>
  );
}

/** `#insights-modal`: open it with ui.open('insights'). */
export function InsightsSheet() {
  const { open } = useSheet('insights');
  return (
    <Overlay name="insights" id="insights-modal" sheetClass="settings-sheet ix-sheet" label="Insights">
      {open && <Body />}
    </Overlay>
  );
}
