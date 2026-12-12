// History tab (FEATURES section 25): calendar, selected day, search, best and worst day, weekly summary button and
// the old "All days" list. Ports the #history-screen markup (index.html ~1960-1995), `renderHistory` (~5033-5058),
// the close-history / history-list handlers (~5686-5717) and the p5-history UI (`renderCal`, `renderDay`,
// `fillCats`, `runSearch`, `renderBW`, events, swipe; ~10387-10484). Logic: src/lib/history. The header's sky
// (.sky-fx, shared with Home) and forest (./Forest.tsx) are what buildFx / buildForest added to every .sky / .forest.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { categoryColor, categoryName, categoryState, findCategory } from '../../lib/categories/categories';
import {
  BW_NOT_ENOUGH,
  BW_RULE,
  DOWS,
  MAXRES,
  RANGE_KINDS,
  SEARCH_HINT,
  bestWorst,
  bwRowText,
  getWaterTotal,
  dayPanel,
  hitWhen,
  monthGrid,
  rangeKeys,
  search,
  searchActive,
  searchCountText,
  stepMonth,
  swipeNav,
  toggleSelected,
  type CalMonth,
  type DayScore,
  type RangeKind,
} from '../../lib/history';
import { getTodayKey, keyToDate, shortDate, weekdayLong } from '../../lib/time/day';
import { openWeekly } from '../insights/weekly';
import { openDay } from './openDay';
import { HistoryForest } from './Forest';
import { SkyFx, useMood } from '../today/Scene';
import { viewingPastDay } from '../today/actions';

export { openDay } from './openDay';
export { useHistoryBackground } from './background';

// Kept between visits, like the old module variables and the search inputs that stayed in the page.
const keep: {
  cal: CalMonth | null;
  sel: string | null;
  bw: RangeKind;
  q: string;
  cat: string;
  from: string;
  to: string;
} = { cal: null, sel: null, bw: 'week', q: '', cat: '', from: '', to: '' };

function reduced(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const cVar = (c: string) => ({ '--c': c }) as CSSProperties;

function Calendar({ sel, onSel }: { sel: string | null; onSel: (k: string) => void }) {
  const s = useStore();
  const now = new Date();
  const today = getTodayKey(now);
  const td = keyToDate(today);
  const [cal, setCal] = useState<CalMonth>(() => keep.cal || { y: td.getFullYear(), m: td.getMonth() });
  const [slide, setSlide] = useState('');
  const box = useRef<HTMLElement>(null);
  const cats = categoryState(s.settings);
  const g = monthGrid(
    cal,
    { data: s.data, target: s.waterTarget, categoryIds: cats.categories.map((c) => c.id), selected: sel },
    now,
  );
  const nav = (d: number) => {
    if (d < 0 ? !g.canPrev : !g.canNext) return;
    const next = stepMonth(cal, d);
    keep.cal = next;
    setCal(next);
    setSlide(d > 0 ? 'l' : 'r');
  };
  // Swipe left / right 50 px changes the month (same as pressing the arrow).
  const navRef = useRef(nav);
  navRef.current = nav;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let sx = 0;
    let sy = 0;
    let on = false;
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        on = false;
        return;
      }
      on = true;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    };
    const end = (e: TouchEvent) => {
      if (!on) return;
      on = false;
      const t = e.changedTouches[0];
      const d = swipeNav(t.clientX - sx, t.clientY - sy);
      if (d) navRef.current(d);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchend', end);
    };
  }, []);

  return (
    <section className="p5-card" id="p5-cal" aria-label="Calendar" ref={box}>
      <div className="p5-cal-head">
        <button
          type="button"
          className="p5-nav"
          data-nav="-1"
          aria-label="Previous month"
          disabled={!g.canPrev}
          onClick={() => nav(-1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <b>{g.title}</b>
        <button
          type="button"
          className="p5-nav"
          data-nav="1"
          aria-label="Next month"
          disabled={!g.canNext}
          onClick={() => nav(1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
      <div key={cal.y * 12 + cal.m} className={'p5-grid' + (slide && !reduced() ? ' slide-' + slide : '')} role="grid">
        {DOWS.map((d) => (
          <div className="p5-dow" aria-hidden="true" key={d}>
            {d}
          </div>
        ))}
        {Array.from({ length: g.lead }, (_, i) => (
          <span className="p5-d pad" key={'pad' + i} />
        ))}
        {g.cells.map((c) => (
          <button
            key={c.k}
            type="button"
            className={
              'p5-d' + (c.met ? ' met' : '') + (c.today ? ' today' : '') + (c.sel ? ' sel' : '') + (c.fut ? ' fut' : '')
            }
            data-k={c.k}
            aria-label={c.label}
            disabled={c.fut || undefined}
            aria-pressed={c.sel ? 'true' : undefined}
            onClick={() => {
              setSlide('');
              onSel(c.k);
            }}
          >
            {c.d}
            <span className="p5-dots">
              {c.dots.map((id) => (
                <i key={id} style={cVar(categoryColor(cats, id))} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="p5-legend">
        <span>
          <i className="dot" />
          has entries
        </span>
        <span>
          <i />
          water goal met
        </span>
      </div>
    </section>
  );
}

function DayCard({ sel }: { sel: string | null }) {
  const s = useStore();
  if (!sel) return <section className="p5-card" id="p5-day" aria-live="polite" hidden />;
  const cats = categoryState(s.settings);
  const p = dayPanel(sel, s.data, new Date(), getWaterTotal);
  return (
    <section className="p5-card" id="p5-day" aria-live="polite">
      <div className="p5-day-h">
        <b>{p.head}</b>
        <span>{p.sub}</span>
      </div>
      {p.empty ? (
        <p className="p5-empty">{p.empty}</p>
      ) : (
        <ul className="p5-list">
          {p.entries.map((e) => (
            <li key={e.id}>
              <button type="button" data-open={sel} data-id={e.id} onClick={() => openDay(sel, e.id)}>
                <span className="p5-t">{e.time || ''}</span>
                <span className="p5-c" style={cVar(categoryColor(cats, e.cat))}>
                  <i />
                  {categoryName(cats, e.cat)}
                </span>
                <span className="p5-tx">{e.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {p.viewOnly && <p className="p5-empty">{p.viewOnly}</p>}
      <button type="button" className="p5-btn" data-open={sel} onClick={() => openDay(sel)}>
        {p.button}
      </button>
    </section>
  );
}

function SearchCard() {
  const s = useStore();
  const cats = categoryState(s.settings);
  const [q, setQ] = useState(keep.q);
  const [qRun, setQRun] = useState(keep.q);
  const [cat0, setCat] = useState(keep.cat);
  const [from, setFrom] = useState(keep.from);
  const [to, setTo] = useState(keep.to);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // A category that no longer exists falls back to "All categories" (old fillCats).
  const cat = cat0 && findCategory(cats, cat0) ? cat0 : '';
  keep.q = q;
  keep.cat = cat;
  keep.from = from;
  keep.to = to;
  const runNow = (v: string) => {
    clearTimeout(timer.current);
    setQRun(v);
  };
  const on = searchActive(qRun, cat, from, to);
  const r = on ? search(s.data, qRun, cat, from, to) : [];
  return (
    <section className="p5-card" id="p5-search" aria-label="Search entries">
      <h2 className="p5-title">Search</h2>
      <div className="p5-row">
        <input
          id="p5-q"
          className="p5-field"
          type="search"
          placeholder="Search all entries"
          enterKeyHint="search"
          autoComplete="off"
          aria-label="Search all entries"
          value={q}
          onChange={(e) => {
            const v = e.target.value;
            setQ(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setQRun(v), 150);
          }}
          onBlur={(e) => runNow(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runNow((e.target as HTMLInputElement).value);
          }}
        />
      </div>
      <div className="p5-row">
        <select
          id="p5-cat"
          className="p5-field"
          aria-label="Category"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
        >
          <option value="">All categories</option>
          {cats.categories.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name + (c.hidden ? ' (hidden)' : '')}
            </option>
          ))}
        </select>
      </div>
      <div className="p5-row">
        <label>
          From
          <input id="p5-from" className="p5-field" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input id="p5-to" className="p5-field" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="p5-empty" id="p5-count" aria-live="polite">
        {on ? searchCountText(r.length) : SEARCH_HINT}
      </div>
      <div id="p5-results">
        {r.slice(0, MAXRES).map((x) => (
          <button
            type="button"
            className="p5-res"
            data-open={x.k}
            data-id={x.e.id}
            key={x.k + '/' + x.e.id}
            onClick={() => openDay(x.k, x.e.id)}
          >
            <span className="p5-when">{hitWhen(x.k)}</span>
            <span className="p5-t">{x.e.time || ''}</span>
            <span className="p5-c" style={cVar(categoryColor(cats, x.e.cat))}>
              <i />
              {categoryName(cats, x.e.cat)}
            </span>
            <span className="p5-tx">{x.e.text}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        id="p5-clear"
        className="p5-btn ghost"
        hidden={!on}
        onClick={() => {
          setQ('');
          runNow('');
          setCat('');
          setFrom('');
          setTo('');
        }}
      >
        Clear search
      </button>
    </section>
  );
}

function BwRow({ cls, label, d }: { cls: string; label: string; d: DayScore }) {
  const t = bwRowText(d);
  return (
    <button type="button" className={'p5-bw ' + cls} data-open={d.k} onClick={() => openDay(d.k)}>
      <span className="p5-k">{label}</span>
      <span className="p5-m">
        <b>{t.day}</b>
        <small>{t.sub}</small>
      </span>
      <span className="p5-s" aria-label={'score ' + d.score}>
        {d.score}
      </span>
    </button>
  );
}

function BestWorstCard() {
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
    <section className="p5-card" id="p5-bwcard" aria-label="Best and worst day">
      <h2 className="p5-title">Best and worst day</h2>
      <div className="p5-chips" role="group" aria-label="Range">
        {RANGE_KINDS.map((k) => (
          <button
            type="button"
            key={k[0]}
            data-kind={k[0]}
            aria-pressed={k[0] === kind}
            onClick={() => {
              keep.bw = k[0];
              setKind(k[0]);
            }}
          >
            {k[1]}
          </button>
        ))}
      </div>
      {r.enough && r.best && r.worst ? (
        <>
          <BwRow cls="best" label="Best" d={r.best} />
          <BwRow cls="worst" label="Worst" d={r.worst} />
        </>
      ) : (
        <p className="p5-empty">{BW_NOT_ENOUGH}</p>
      )}
      <p className="p5-foot">{BW_RULE}</p>
    </section>
  );
}

/** Old `renderHistory`: every day with entries, newest first. */
function AllDays() {
  const s = useStore();
  const todayKey = getTodayKey();
  const keys = Object.keys(s.data)
    .filter((k) => Array.isArray(s.data[k]) && s.data[k].length > 0)
    .sort((a, b) => b.localeCompare(a));
  if (!keys.length)
    return (
      <div id="history-list" className="history-list">
        <div className="empty-state">No saved days yet. Log something on the main page and it will show up here.</div>
      </div>
    );
  return (
    <div id="history-list" className="history-list">
      {keys.map((key) => {
        const entries = s.data[key];
        const water = getWaterTotal(entries);
        const pct = Math.min(100, Math.round((water / s.waterTarget) * 100));
        const n = entries.length;
        return (
          <button className="history-item" data-date={key} key={key} onClick={() => openDay(key)}>
            <div className="h-main">
              <div className="h-day">
                {weekdayLong(key)}
                {key === todayKey ? ' (today)' : ''}
              </div>
              <div className="h-date">{shortDate(key)}</div>
            </div>
            <div className="h-side">
              <div className="h-water">
                {water}
                <span> ml</span>
              </div>
              <div className="h-bar">
                <i style={{ width: pct + '%' }} />
              </div>
              <div className="h-count">{n + (n === 1 ? ' entry' : ' entries')}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/** The History tab page (#history-screen). */
export function HistoryPage() {
  const [sel, setSel] = useState<string | null>(keep.sel);
  const pick = (k: string) => {
    const n = toggleSelected(sel, k);
    keep.sel = n;
    setSel(n);
  };
  // The old applyMood ran on every tab (every 60 s), so the History sky and forest follow the time of day too.
  useMood(viewingPastDay());
  // The tab bar hides while the keyboard is up on a page field.
  useEffect(() => () => document.body.classList.remove('kb-open'), []);
  return (
    <div
      id="history-screen"
      className="screen active"
      data-testid="screen-history"
      onFocus={(e) => {
        if ((e.target as Element).matches?.('input')) document.body.classList.add('kb-open');
      }}
      onBlur={() => document.body.classList.remove('kb-open')}
    >
      <div className="sky">
        <SkyFx />
        <div className="container">
          <header className="top">
            <div>
              <h1>History</h1>
              <div className="top-sub">Tap a day to open it</div>
            </div>
            <div className="top-actions">
              <button
                className="pill-btn"
                id="close-history-btn"
                onClick={() => {
                  ui.setDay(null);
                  ui.setTab('home');
                  window.scrollTo(0, 0);
                }}
              >
                Today
              </button>
            </div>
          </header>
        </div>
        <HistoryForest />
      </div>
      <div className="ground">
        <div className="container">
          <Calendar sel={sel} onSel={pick} />
          <DayCard sel={sel} />
          <SearchCard />
          <BestWorstCard />
          <section className="p5-card" id="wk-hist" aria-label="Weekly summary">
            <h2 className="p5-title">Weekly summary</h2>
            <button type="button" className="p5-btn" data-wk="open" onClick={() => openWeekly()}>
              See my week
            </button>
          </section>
          <h2 className="more-title" id="p5-all">
            All days
          </h2>
          <AllDays />
        </div>
      </div>
    </div>
  );
}
