// #hx (Home view) and #hx-wtitle (Water view title). Ports block "home-next" (old index.html ~2782-2935: items, nextCard,
// row, draw, the click handler) with the hero that block "home-hero" wraps around the proverb and greeting
// (~13159-13240: scene, decorate).
import { useRef, useState } from 'react';
import { useStore } from '../../app/useStore';
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import { heroDate, heroPart, heroScene } from '../../lib/home/hero';
import { homeGreeting } from '../../lib/home/greeting';
import { bottleStepDone, homeItemsInput } from '../../lib/home/inputs';
import {
  ALL_SET,
  homeItems,
  homeView,
  laterRow,
  nextCard,
  type HomeItem,
  type HomeView,
  type NextAction,
} from '../../lib/home/next';
import { proverbFor } from '../../lib/home/proverb';
import { HOME_REDRAW_MS } from '../../lib/home/tabs';
import { store } from '../../lib/storage/store';
import { effectiveTheme } from '../../lib/settings/theme';
import { paceLabel } from '../../lib/water/bottlePace';
import { sipText } from '../../lib/waterPlan/v1/util';
import { openTodos, tickTodo as todosTick } from '../todos';
import { addQuickWater, tickFromHome } from './actions';
import { buzz, useNow } from './homeBus';
import './today.css';

const DROP = 'M12 3.5s-6 6.6-6 10.9A6 6 0 0 0 18 14.4C18 10.1 12 3.5 12 3.5z';
const DropIc = ({ big }: { big?: boolean }) =>
  big ? (
    <svg
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d={DROP} />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={DROP} />
    </svg>
  );
const BellIc = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

/** Theme the hero paints, read from the body like the old `theme()`. */
function bodyTheme() {
  const b = document.body.classList;
  return effectiveTheme(b.contains('theme-volcano') ? 'volcano' : b.contains('theme-himalaya') ? 'himalaya' : 'forest');
}

function pop(b: HTMLElement) {
  b.classList.remove('hx-pop');
  void b.offsetWidth;
  b.classList.add('hx-pop');
}

function Pill({ a, onAct }: { a: NextAction; onAct: (a: NextAction, el: HTMLButtonElement) => void }) {
  const ghost = a.act === 'water' || a.act === 'todos';
  const cls = 'hx-pill' + (ghost ? ' ghost' : '') + (a.act === 'done' ? ' td-check-like' : '');
  return (
    <button
      type="button"
      className={cls}
      data-hx={a.act}
      data-ml={a.act === 'log' ? a.ml : undefined}
      data-id={a.act === 'done' ? a.id : undefined}
      onClick={(e) => onAct(a, e.currentTarget)}
    >
      {a.act === 'log' || a.act === 'bstep' ? <DropIc big /> : null}
      {a.label}
    </button>
  );
}

function NextCardView({
  x,
  now,
  onAct,
}: {
  x: HomeItem;
  now: Date;
  onAct: (a: NextAction, el: HTMLButtonElement) => void;
}) {
  const c = nextCard(x, now, { sipText, bottleLabel: paceLabel });
  const todoId = x.kind === 'todo' ? x.id : undefined;
  return (
    <section className="hx-card hx-next" aria-label="Next up">
      <p className="hx-lab">next up.</p>
      <div className="hx-when">
        <span className="hx-time">{c.time}</span>
        {c.inText !== null && <span className="hx-in">{c.inText}</span>}
      </div>
      <div className="hx-what">{c.what}</div>
      <div className="hx-sub">{c.sub}</div>
      {c.actions.length > 0 && (
        <div className="hx-acts" data-id={todoId}>
          {c.actions.map((a) => (
            <Pill key={a.act} a={a} onAct={onAct} />
          ))}
        </div>
      )}
    </section>
  );
}

function computeView(now: Date): HomeView {
  return homeView(homeItems(homeItemsInput(store.data, store.settings, store.waterTarget, now)));
}

export function HomeNext({ view }: { view: 'home' | 'water' }) {
  useStore();
  useNow(HOME_REDRAW_MS);
  const [, force] = useState(0);
  // while a finished item slides away the list stays as it was (old: redraw 700 ms after the tap). The timer alone
  // ends the hold (like the old setTimeout(draw, 700)); a wall-clock check would never end it if the clock stood still.
  const hold = useRef<HomeView | null>(null);
  const live = computeView(new Date());
  const v = hold.current || live;

  const holdFor = (ms: number) => {
    hold.current = v;
    setTimeout(() => {
      hold.current = null;
      force((n) => n + 1);
    }, ms);
  };

  const onAct = (a: NextAction, el: HTMLButtonElement) => {
    if (a.act === 'log') {
      pop(el);
      if (a.ml > 0) addQuickWater(a.ml);
    } else if (a.act === 'bstep') {
      pop(el);
      const r = bottleStepDone(store.data, store.settings, store.waterTarget, new Date());
      if (r) {
        store.settings = r.settings;
        store.saveSettings();
        buzz(12);
        if (r.toast) toast(r.toast);
      }
    } else if (a.act === 'water') ui.setTab('water');
    else if (a.act === 'todos') openTodos();
    else if (a.act === 'done') doneTodo(a.id, el);
  };
  const doneTodo = (id: string, el: HTMLElement) => {
    const gone = el.closest('.hx-urg, .hx-next, .hx-row');
    holdFor(700);
    if (gone) gone.classList.add('hx-out');
    tickFromHome(id, null);
  };
  const onMore = () => {
    const w = document.getElementById('wp-tl');
    if (w) w.click();
  };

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
                <p className="hx-lab">proverb of the day</p>
                <p id="hx-proverb">{proverbFor(n.getTime())}</p>
              </div>
              <div className="hx-hfoot">
                <h2 className="hx-hi">{homeGreeting(n)}</h2>
                <p className="hx-date">{heroDate(n)}</p>
              </div>
            </section>
            {v.late.map((x) => (
              <div className="hx-urg" role="status" data-id={x.id} key={'u' + x.id}>
                <i className="hx-dot"></i>
                <span className="hx-t">
                  {x.text}
                  <small>{x.why}</small>
                </span>
                <button
                  type="button"
                  className="hx-pill ghost"
                  data-hx="done"
                  data-id={x.id}
                  onClick={(e) => doneTodo(x.id, e.currentTarget)}
                >
                  Done
                </button>
              </div>
            ))}
            {v.first ? (
              <NextCardView x={v.first} now={n} onAct={onAct} />
            ) : (
              <section className="hx-card hx-set" aria-label="Next up">
                <p className="hx-lab">next up.</p>
                <div className="hx-what">{ALL_SET.what}</div>
                <div className="hx-sub">{ALL_SET.sub}</div>
              </section>
            )}
            {v.later.length > 0 && (
              <section className="hx-card hx-later" aria-label="Later today">
                <p className="hx-lab">later today.</p>
                <ul className="hx-list">
                  {v.later.map((x, i) => {
                    const r = laterRow(x, paceLabel);
                    if (r.icon === 'tick')
                      return (
                        <li className="hx-row" data-id={r.id} key={'t' + r.id}>
                          <span className="hx-rt">{r.time}</span>
                          <span className="hx-rx">
                            {r.text}
                            <small>{r.small}</small>
                          </span>
                          <button
                            className="td-check"
                            type="button"
                            aria-label={'Mark done: ' + r.text}
                            onClick={() => r.id && todosTick(r.id)}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M5 12.5l4.5 4.5L19 7.5" />
                            </svg>
                          </button>
                        </li>
                      );
                    return (
                      <li className="hx-row" key={i}>
                        <span className="hx-rt">{r.time}</span>
                        <span className="hx-rx">
                          {r.text}
                          <small>{r.small}</small>
                        </span>
                        <span className="hx-ic">{r.icon === 'drop' ? <DropIc /> : <BellIc />}</span>
                      </li>
                    );
                  })}
                </ul>
                {v.more && (
                  <button type="button" className="hx-more" data-hx="day" onClick={onMore}>
                    See the whole day
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </div>
      <div id="hx-wtitle">
        <p className="hx-lab">water</p>
        <h2 className="hx-hi">today’s water.</h2>
      </div>
    </>
  );
}
