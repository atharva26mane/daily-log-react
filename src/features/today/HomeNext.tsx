// #hx (Home view) and #hx-wtitle (Water view title). Home is built from the design kit, like the old repo's PR #15
// ("Phase 2: Home built from the design kit", index.html at 87fa6e1: blocks home-next ~2816-2960 and home-p2):
// scene card, week strip, morning line, (welcome card slot), next up, check-in, weekly summary, today's to-dos.
// Below the scene card the cards follow Customise Home (order and hidden ones, src/lib/home/layout.ts). Rules: src/design/RULES.md.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  Button,
  Icon,
  ListRowCard,
  pop,
  SwipeList,
  SwipeRow,
  SwipeRowContent,
  Tick,
  WeekStrip,
} from '../../components/kit';
import { heroDate, heroPart, heroScene } from '../../lib/home/hero';
import { ShoreScene } from './ShoreScene';
import { crabPlan, homeItemsInput, todayWater } from '../../lib/home/inputs';
import { bottleStepDrank } from '../water/actions';
import { useHold } from '../water/hold';
import { homeItems } from '../../lib/home/next';
import {
  ALL_SET_P2,
  checkinCard,
  fallbackSip,
  homeGreetingP2,
  nextCardP2,
  pickNext,
  todoRows,
  weekDays,
  type NextButton,
  type NextCardP2,
  type TodoRow,
  type TodoRows,
} from '../../lib/home/p2';
import { proverbFor } from '../../lib/home/proverb';
import { HOME_REDRAW_MS } from '../../lib/home/tabs';
import { effectiveTheme } from '../../lib/settings/theme';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { waterUnits } from '../../lib/water/amount';
import { paceLabel } from '../../lib/water/bottlePace';
import { sipText } from '../../lib/waterPlan/v1/util';
import { wp2On } from '../../lib/waterPlan/v2/ui';
import { welcome } from '../../lib/welcome';
import { showHistoryDay } from '../history/showDay';
import {
  doubleTap,
  homeRemove,
  homeRestore,
  openTodos,
  swipeEdit,
  tickTodo as todosTick,
  type HomeUndo,
} from '../todos/model';
import { addQuickWater, tickFromHome } from './actions';
import { tooSoon } from './tapOnce';
import { FriendsCard } from './HomeCards';
import { CustomiseHome, TodayStrip } from './HomeLayout';
import { homeLayout, shownCards, type HomeCardId } from '../../lib/home/layout';
import { useNow } from './homeBus';
import './home.css';

/** Theme the hero paints, read from the body like the old `theme()`. */
function bodyTheme() {
  const b = document.body.classList;
  return effectiveTheme(b.contains('theme-volcano') ? 'volcano' : b.contains('theme-himalaya') ? 'himalaya' : 'forest');
}

function hxPop(b: HTMLElement) {
  b.classList.remove('hx-pop');
  void b.offsetWidth;
  b.classList.add('hx-pop');
}

/** What Next up shows now (old draw: items, then the fallback glass). */
export function computeNext(now: Date): NextCardP2 | null {
  const s = store.settings;
  const I = homeItems(homeItemsInput(store.data, s, store.waterTarget, now));
  const fb = fallbackSip(I, {
    now,
    waterTotal: todayWater(store.data, now),
    goal: store.waterTarget,
    settings: s,
    v1: crabPlan(store.data, s, now),
    glass: waterUnits(s).glass,
  });
  const first = pickNext(I, fb);
  return first ? nextCardP2(first, now, { sipText, bottleLabel: paceLabel }) : null;
}

function NextBtn({
  b,
  primary,
  onAct,
}: {
  b: NextButton;
  primary?: boolean;
  onAct: (b: NextButton, el: HTMLButtonElement) => void;
}) {
  const strong = b.act === 'log' || b.act === 'done' || b.act === 'bstep';
  const hold = useHold(() => ui.open('bottle', { mode: 'step', ml: b.ml || 100 }));
  const holdOn = b.act === 'bstep' ? hold.props : {};
  return (
    <Button
      variant={primary ? 'primary' : 'ghost'}
      icon={b.icon}
      haptic={strong ? 'success' : 'tap'}
      data-hx={b.act}
      data-ml={b.act === 'log' ? b.ml : undefined}
      data-id={b.act === 'done' ? b.id : undefined}
      onClick={(e) => {
        if (b.act === 'bstep' && hold.took()) return;
        onAct(b, e.currentTarget);
      }}
      {...holdOn}
    >
      {b.label}
    </Button>
  );
}

/** Next up (#hx-next): one filled button, one quiet one. "All set" when nothing is left today. */
function NextUp() {
  useStore();
  const [, force] = useState(0);
  // while a finished to-do slides away the card stays as it was (old: redraw 700 ms after the tap)
  const held = useRef<NextCardP2 | null | undefined>(undefined);
  const ref = useRef<HTMLElement>(null);
  const live = computeNext(new Date());
  const c = held.current !== undefined ? held.current : live;

  // Drawn again after the hold: the card shows again. (OLD-BUG not kept: the old #hx-next kept .hx-out for good,
  // so after "Mark done" Next up stayed invisible until the page was opened again.)
  useEffect(() => {
    if (held.current === undefined && ref.current) ref.current.classList.remove('hx-out');
  });

  const onAct = (b: NextButton, el: HTMLButtonElement) => {
    if (b.act === 'log' || b.act === 'done' || b.act === 'bstep') {
      if (tooSoon(el)) return;
      pop(el);
    }
    if (b.act === 'log') {
      hxPop(el);
      if (b.ml && b.ml > 0) addQuickWater(b.ml);
    } else if (b.act === 'bstep') {
      hxPop(el);
      bottleStepDrank();
    } else if (b.act === 'water') ui.setTab('water');
    else if (b.act === 'todos') openTodos();
    else if (b.act === 'rems') ui.open('reminders');
    else if (b.act === 'done' && b.id) {
      held.current = c;
      setTimeout(() => {
        held.current = undefined;
        force((n) => n + 1);
      }, 700);
      if (ref.current) ref.current.classList.add('hx-out');
      const r = el.getBoundingClientRect();
      tickFromHome(b.id, r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    }
  };

  if (!c)
    return (
      <section className="ds-card hx-next is-set" id="hx-next" aria-label="Next up" ref={ref}>
        <div className="ds-card-head">
          <h2 className="ds-h3">Next up</h2>
        </div>
        <div className="hx-nu-main">
          <span className="ds-badge-ic" style={{ '--ic-c': 'var(--good)' } as CSSProperties}>
            <Icon name="check-circle" />
          </span>
          <span className="ds-row-main">
            <span className="ds-row-title hx-what">{ALL_SET_P2.what}</span>
            <span className="ds-row-sub">{ALL_SET_P2.sub}</span>
          </span>
        </div>
      </section>
    );
  return (
    <section className="ds-card hx-next" id="hx-next" aria-label="Next up" ref={ref}>
      <div className="ds-card-head">
        <h2 className="ds-h3">Next up</h2>
        <span className="ds-caption hx-when">{c.when}</span>
      </div>
      <div className="hx-nu-main">
        <span className="ds-badge-ic" style={{ '--ic-c': c.color } as CSSProperties}>
          <Icon name={c.icon} />
        </span>
        <span className="ds-row-main">
          <span className="ds-row-title hx-what">{c.what}</span>
          <span className="ds-row-sub">{c.sub}</span>
        </span>
      </div>
      <div className="ds-hero-actions">
        {c.primary && <NextBtn b={c.primary} primary onAct={onAct} />}
        <NextBtn b={c.ghost} onAct={onAct} />
      </div>
    </section>
  );
}

/** Week strip: Monday to Sunday, a ring per day for the water goal. Tap a day: History opens on that day. */
function Week() {
  useStore();
  const now = new Date();
  const days = weekDays(store.data, now, store.waterTarget);
  return (
    <>
      <section className="ds-card hx-week-card" aria-label="This week">
        <WeekStrip
          id="hx-week"
          key={getTodayKey(now)}
          days={days.map((d) => ({ ...d, dayKey: d.key }))}
          onPick={(_i, d) => {
            if (!d.dayKey) return;
            const btn = document.querySelector<HTMLElement>('#hx-week .ds-day[data-key="' + d.dayKey + '"]');
            if (btn) pop(btn);
            showHistoryDay(d.dayKey);
          }}
        />
      </section>
      {bodyTheme() === 'forest' && <ShoreScene onPick={showHistoryDay} />}
    </>
  );
}

/** Morning line: the morning welcome's one-line summary once it is answered ("Slept well · 8h · up at 7:00"). */
export function MorningLine() {
  useStore();
  let line = '';
  try {
    line = welcome.summaryLine() || '';
  } catch {
    line = '';
  }
  return (
    <p className="hx-morning" id="hx-morning" hidden={!line}>
      {line ? (
        <>
          <Icon name="moon" />
          <span>{line}</span>
        </>
      ) : null}
    </p>
  );
}

/**
 * The slot for the "Log last night's sleep" card (after noon, while the welcome is not answered). HomeNext puts the
 * card in it (children: it opens the morning welcome at step 2); data-want says whether the card is wanted.
 */
export function WelcomeCardSlot({ children }: { children?: ReactNode }) {
  useStore();
  let want = false;
  try {
    want = welcome.cardShouldShow();
  } catch {
    want = false;
  }
  return (
    <div className="hx-slot" id="hx-welcome-card" data-want={want ? '1' : ''} hidden={!want || !children}>
      {want ? children : null}
    </div>
  );
}

/** Check-in: while one is open now, this card brings back the swipe cards. */
export function CheckinCard() {
  const { settings, data } = useStore();
  let c = null;
  try {
    c = checkinCard(settings, data, new Date(), { wp2On: wp2On(settings), ciSkip: lsGet(KEYS.wp2CiSkip) });
  } catch {
    c = null;
  }
  return (
    <div className="hx-slot" id="hx-checkin" hidden={!c}>
      {c && (
        <ListRowCard
          icon={c.icon}
          color="var(--cat-sleep)"
          title={c.title}
          sub={c.sub}
          data-hx="checkin"
          data-slot={c.slot}
          onClick={() => ui.open('checkin', c.slot)}
        />
      )}
    </div>
  );
}

/** One row of Today's to-dos: tick, text, time; swipe right to edit, left to delete (with Undo). */
function TodoRowView({ t, onTick }: { t: TodoRow; onTick: (t: TodoRow) => void }) {
  const undo = useRef<HomeUndo | null>(null);
  return (
    <SwipeRow
      rowKey={t.id}
      dataId={t.id}
      done={t.done}
      late={t.late}
      deletedText="To-do deleted"
      onEdit={() => swipeEdit(t.id)}
      onDelete={() => {
        undo.current = homeRemove(t.id);
      }}
      onUndo={() => homeRestore(undo.current)}
    >
      <SwipeRowContent
        lead={<Tick className="td-check" label={'Done: ' + t.text} checked={t.done} onChange={() => onTick(t)} />}
        title={t.text}
        sub={t.sub}
        time={t.time ?? undefined}
      />
    </SwipeRow>
  );
}

/** Today's to-dos (#hx-todos): open ones (late ones first), then the ones done today. */
function TodayTodos() {
  const { settings } = useStore();
  const [, force] = useState(0);
  // a ticked row stays where it is for a moment, shown ticked at once (old: the to-do list saved it after its
  // 620 ms animation and Home was drawn again 700 ms after the tap)
  const held = useRef<TodoRows | null | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const live = todoRows(settings.todos, new Date());
  const v = held.current !== undefined ? held.current : live;

  const onTick = (t: TodoRow) => {
    if (doubleTap('tick:' + t.id)) return;
    const tick = document.querySelector<HTMLElement>('#hx-todos .ds-swipe[data-id="' + t.id + '"] .ds-tick');
    if (tick) pop(tick);
    held.current = v
      ? { ...v, rows: v.rows.map((r) => (r.id === t.id ? { ...r, done: !r.done, late: r.done ? r.late : false } : r)) }
      : v;
    todosTick(t.id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      held.current = undefined;
      force((n) => n + 1);
    }, 700);
    force((n) => n + 1);
  };

  if (!v) return <section className="hx-todos" id="hx-todos" aria-label="Today's to-dos" hidden />;
  return (
    <section className="hx-todos" id="hx-todos" aria-label="Today's to-dos">
      <div className="ds-card-head">
        <h2 className="ds-h3">Today's to-dos</h2>
        <Button variant="ghost" data-hx="todos" onClick={() => openTodos()}>
          {v.seeAll}
        </Button>
      </div>
      <SwipeList>
        {v.rows.map((t) => (
          <TodoRowView key={t.id} t={t} onTick={onTick} />
        ))}
      </SwipeList>
    </section>
  );
}

/** One customisable Home card (Customise Home: src/lib/home/layout.ts). */
function HomeCard({ id }: { id: HomeCardId }) {
  switch (id) {
    case 'today':
      return <TodayStrip />;
    case 'week':
      return <Week />;
    case 'sleep':
      return (
        <>
          <MorningLine />
          <WelcomeCardSlot>
            <ListRowCard
              icon="moon"
              color="var(--cat-sleep)"
              title="Log last night's sleep"
              sub="Two quick taps. It keeps your water plan right."
              data-wl="card"
              onClick={() => ui.open('welcome', 2)}
            />
          </WelcomeCardSlot>
        </>
      );
    case 'next':
      return <NextUp />;
    case 'checkin':
      // the weekly summary lives in Insights only (See my week)
      return <CheckinCard />;
    case 'todos':
      return <TodayTodos />;
    case 'friends':
      return <FriendsCard />;
  }
}

export function HomeNext({ view }: { view: 'home' | 'water' }) {
  useStore();
  useNow(HOME_REDRAW_MS);
  const n = new Date();
  const th = bodyTheme();
  const pt = heroPart(n);
  return (
    <>
      <div id="hx" className="hx">
        {view === 'home' && (
          <>
            <section className="hx-hero" aria-label="Today">
              <div className="hx-scene" dangerouslySetInnerHTML={{ __html: heroScene(th, pt) }}></div>
              <div className="hx-prov">
                <p className="hx-lab">Proverb of the day</p>
                <p id="hx-proverb">{proverbFor(n.getTime())}</p>
              </div>
              <div className="hx-hfoot">
                <h2 className="hx-hi">{homeGreetingP2(n)}</h2>
                <p className="hx-date">{heroDate(n)}</p>
              </div>
            </section>
            {shownCards(homeLayout(store.settings)).map((id) => (
              <HomeCard key={id} id={id} />
            ))}
            <CustomiseHome />
          </>
        )}
      </div>
      <div id="hx-wtitle">
        <p className="hx-lab">Water</p>
        <h2 className="hx-hi">Today’s water</h2>
      </div>
    </>
  );
}
