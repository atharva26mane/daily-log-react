// The conversation (#chat-log): bubbles, the cards the AI found, and their picture art.
// Old markup: renderChatLog (~4550-4590) plus the v3 decorations drawn on top of it (~12565-12647, 12704-12732):
// fadeWords, art (water glass + ring, meal chips, pill, to-do, clock), "N things to save", Undo after a
// water card that was saved by itself.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { categoryState, findCategory } from '../../lib/categories/categories';
import { PASSED_ASK, propLabel, timePassed } from '../../lib/ai/context';
import { notedText, openLabel } from '../../lib/ai/memory';
import { chips, propListHint, propStateLabel, propTextParts, t12, START } from '../../lib/ai/page';
import { emptyChatHint } from '../../lib/ai/tone';
import type { ChatMsg, Proposal } from '../../lib/ai/types';
import { labelOf } from '../../lib/ai/fix';
import { MEAL_TAG_NAME } from '../../lib/ai/meals';
import { cloud } from '../../app/cloud';
import { ui } from '../../app/ui';
import { extractWaterMl } from '../../lib/ai/water';
import { store } from '../../lib/storage/store';
import { getDayEntries } from '../../lib/entries/entries';
import { useStore } from '../../app/useStore';
import { getTodayKey } from '../../lib/time/day';
import { Brief } from './Brief';
import { dayLabel } from './days';
import { Button, Icon } from '../../components/kit';
import { Clock, Glass, Pill, RingSvg, START_IC } from './assets.svg';
import { catColor } from '../../design/catColor';
import {
  autoUndo,
  cardAct,
  cardCups,
  cardTomorrow,
  editCardMeal,
  editCardText,
  retryLine,
  saveLine,
  STOPPED_MSG,
  useChat,
} from './chatStore';
import { isDeletion } from '../../lib/ai/actions';
import { MealPick } from '../reminders/MealPick';
import { useWorldLook } from '../add/world/look';
import { WorldObject } from '../add/world/objects';
import type { PlusTileId } from '../../lib/plus/tiles';
import { calm } from './fx';
import './ai.css';
import { activeDay } from './world';

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// first time a card / list / message was drawn (old `seen` Set and `shown` WeakSet)
const cardSeen = new Map<string, number>();
const msgSeen = new WeakMap<ChatMsg, number>();
const popSeen = new WeakMap<ChatMsg, number>();
const FIRST_MS = 300;

function firstTime(map: Map<string, number>, key: string): boolean {
  const t = map.get(key);
  const n = now();
  if (t === undefined) {
    map.set(key, n);
    return true;
  }
  return n - t < FIRST_MS;
}

/** A number that counts from `from` to `to` in 1.1 s once `play` turns true (old play() counters). */
function Counter({ from, to, play }: { from: number; to: number; play: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const n = ref.current;
    if (!n || !play) return;
    if (from === to || calm()) {
      n.textContent = fmt(to);
      return;
    }
    const t0 = now();
    const dur = 1100;
    let raf = 0;
    const f = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      n.textContent = fmt(from + (to - from) * e);
      if (k < 1) raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [play, from, to]);
  return (
    <span ref={ref} data-count={Math.round(to)} data-from={Math.round(from)}>
      {fmt(from)}
    </span>
  );
}

function todayMl(): number {
  let t = 0;
  try {
    getDayEntries(store.data, activeDay()).forEach((e) => {
      if (e.cat === 'water') t += extractWaterMl(e.text) || 0;
    });
  } catch {
    /* ignore */
  }
  return t;
}

/** The picture part of a card (old art()). `where` = drawn before or after the card text. */
function art(p: Proposal, anim: boolean, played: boolean): { before?: ReactNode; after?: ReactNode; sr: boolean } {
  const cat = p.cat;
  const target = store.waterTarget || 2500;
  const yday = p.day === 'yesterday' ? ' · yesterday' : '';
  if (cat === 'water') {
    const ml = extractWaterMl(p.text) || 0;
    const tot = todayMl();
    const after = p.status === 'added' ? tot : p.status === 'pending' ? tot + ml : tot;
    const before = p.status === 'added' ? Math.max(0, tot - ml) : tot;
    const y = 70 - 62 * Math.max(0, Math.min(1, after / target));
    const C = 2 * Math.PI * 27;
    const f = (v: number) => (C * (1 - Math.max(0, Math.min(1, v / target)))).toFixed(1);
    const start = anim && !played;
    return {
      sr: true,
      before: (
        <div className="r2-art">
          <Glass y={y} shownY={start ? 78 : y} />
          <div className="r2-big">
            <b>
              +<Counter from={anim ? 0 : ml} to={ml} play={played} /> ml
            </b>
            <small>
              {fmt(after)} of {fmt(target)} ml today
            </small>
          </div>
          <div className="r2-ring">
            <RingSvg C={C} to={f(after)} offset={start ? f(before) : f(after)} />
            <Counter from={anim ? before : after} to={after} play={played} />
          </div>
        </div>
      ),
    };
  }
  const guess = p.guess ? ' · my guess' : '';
  if (cat === 'food' && p.drink)
    return {
      sr: true,
      after: (
        <div className="r2-art is-drink">
          <span className="r2-art-ic">
            <Icon name="coffee" />
          </span>
          <div className="r2-big">
            <b>{p.drink.charAt(0).toUpperCase() + p.drink.slice(1)}</b>
            <small>{(t12(p.time) || 'now') + guess + yday + ' · caffeine'}</small>
          </div>
        </div>
      ),
    };
  if (cat === 'food')
    return {
      sr: true,
      after: (
        <>
          <div className="r2-art">
            <span className="r2-art-ic">
              <Icon name="bowl" />
            </span>
            <div className="r2-big">
              <b data-meal={labelOf(p, store.settings)}>{MEAL_TAG_NAME[labelOf(p, store.settings)]}</b>
              <small>{(t12(p.time) || 'now') + guess + yday}</small>
            </div>
          </div>
          <div className="r2-meal-chips">
            {chips(p.text).map((x, i) => (
              <span key={i} style={{ animationDelay: 0.12 + i * 0.08 + 's' }}>
                {x}
              </span>
            ))}
          </div>
        </>
      ),
    };
  if (cat === 'medicines' || cat === 'fibre' || cat === 'gudlax')
    return {
      sr: true,
      before: (
        <div className="r2-art">
          <span className="r2-pill">
            <Pill />
          </span>
          <div className="r2-big">
            <b style={{ whiteSpace: 'normal', fontSize: '22px' }}>{p.text}</b>
            <small>{(t12(p.time) || 'now') + yday}</small>
          </div>
        </div>
      ),
    };
  if (cat === 'todo')
    return {
      sr: true,
      after: (
        <div className="r2-art is-todo">
          <span className="r2-cb"></span>
          <b>{p.text}</b>
          {p.time ? (
            <em>
              <Icon name="bell" size="sm" />
              {t12(p.time) || p.time}
            </em>
          ) : null}
        </div>
      ),
    };
  if (cat === 'reminder' && !p.remove)
    return {
      sr: true,
      before: (
        <div className="r2-art">
          <Clock t={p.time} turned={!anim || played} />
          <div className="r2-big">
            <b>
              {t12(p.time) || p.time || ''}{' '}
              <span className="r2-bell">
                <Icon name="bell" size="sm" fill />
              </span>
            </b>
            <small>{p.text}</small>
          </div>
        </div>
      ),
    };
  return { sr: false };
}

function PropText({ p }: { p: Proposal }) {
  const parts = propTextParts(p);
  if (parts)
    return (
      <>
        <span className="r2-old">{parts[0]}</span>
        <span className="r2-arrow"> → </span>
        <span className="r2-new">{parts[1]}</span>
      </>
    );
  return <>{p.text}</>;
}

function PropCard({ p, mi, pi, multi }: { p: Proposal; mi: number; pi: number; multi: boolean }) {
  const s = useStore();
  const [anim] = useState(() => firstTime(cardSeen, (p.id || '') + '|' + mi + '|' + pi));
  const [played, setPlayed] = useState(!anim);
  const [editing, setEditing] = useState(false);
  // a text edit is saved once: Enter saves it, the blur that follows does not
  const editDone = useRef(false);
  useEffect(() => {
    if (!anim) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setPlayed(true));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [anim]);
  const st = categoryState(s.settings);
  const c = findCategory(st, p.cat);
  const pending = p.status === 'pending';
  const label =
    p.cat === 'action'
      ? p.title || ''
      : p.cat === 'todo' || p.cat === 'reminder' || p.cat === 'plan'
        ? propLabel(p, new Date())
        : multi && p.drink
          ? 'Drink · ' + p.time + ' · caffeine' + (p.day === 'yesterday' ? ' · yesterday' : '')
          : (c ? c.name : p.cat) +
            (multi && p.cat === 'food' ? ' · ' + MEAL_TAG_NAME[labelOf(p, s.settings)] : '') +
            ' · ' +
            p.time +
            (multi && p.guess ? ' · my guess' : '') +
            (p.day === 'yesterday' ? ' · yesterday' : '');
  const a = art(p, anim, played);
  const auto = useChat().autoDoneOf(p);
  const autoLive = !!(auto && p.status === 'added' && Date.now() < auto.until);
  let right: ReactNode;
  if (pending) {
    right = (
      <>
        <Button
          variant="ghost"
          className="r2-skip"
          data-m={mi}
          data-p={pi}
          data-act="skip"
          onClick={() => cardAct(mi, 'skip', pi)}
        >
          Skip
        </Button>
        <Button
          variant="secondary"
          className="r2-add"
          haptic="success"
          data-m={mi}
          data-p={pi}
          data-act="add"
          onClick={() => cardAct(mi, 'add', pi)}
        >
          {p.cat === 'action' ? 'Apply' : 'Add'}
        </Button>
      </>
    );
  } else {
    const lab = propStateLabel(p);
    const v3 = autoLive
      ? 'Saved'
      : /^✓ /.test(lab)
        ? lab.replace(/^✓ (Added|Saved)$/, 'Saved').replace(/^✓ /, '')
        : undefined;
    right = (
      <>
        <span className="r2-state" data-v3={v3}>
          {p.status === 'added' ? <Icon name="check" size="sm" fill /> : null}
          {lab}
        </span>
        {autoLive && auto ? (
          <>
            <Button
              variant="ghost"
              data-v3undo={mi + ':' + pi}
              onClick={() => {
                if (p.id) autoUndo(p.id);
              }}
            >
              Undo
            </Button>
            <span className="r2-undo-line" style={{ animationDuration: auto.until - Date.now() + 'ms' }}></span>
          </>
        ) : null}
      </>
    );
  }
  const cls =
    'r2-card' +
    (p.cat === 'plan' ? ' is-plan' : '') +
    (pending && p.cat !== 'action' ? ' is-editable' : '') +
    (p.status === 'added' ? ' is-done' : !pending ? ' is-off' : '') +
    (anim && !multi ? ' is-anim' : '');
  const finishEdit = (v: string) => {
    if (editDone.current) return;
    editDone.current = true;
    setEditing(false);
    editCardText(mi, pi, v);
  };
  const startEdit = () => {
    editDone.current = false;
    setEditing(true);
  };
  return (
    <div className={cls} style={{ ['--c' as string]: catColor(p.cat) }}>
      <div className="r2-card-main">
        <div className="r2-card-cat">{label}</div>
        {a.before}
        {editing ? (
          <input
            className="ds-input r2-edit"
            aria-label="Edit text"
            defaultValue={p.text}
            maxLength={140}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => finishEdit(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                finishEdit(e.currentTarget.value);
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div
            className={'r2-card-text' + (a.sr ? ' ds-sr' : '')}
            onClick={() => {
              if (pending && p.cat !== 'action') startEdit();
            }}
          >
            <PropText p={p} />
          </div>
        )}
        {p.cat === 'plan' && p.plan ? (
          <ol className="r2-steps">
            {p.plan.steps.slice(0, 9).map((x, i) => (
              <li key={i} style={{ animationDelay: 0.2 + i * 0.14 + 's' }}>
                {x.text}
              </li>
            ))}
          </ol>
        ) : null}
        {timePassed(p, new Date()) ? (
          <div className="r2-passed" id={'r2-passed-' + mi + '-' + pi} role="status">
            <span>{PASSED_ASK}</span>
            <Button variant="secondary" id={'r2-tmrw-' + mi + '-' + pi} onClick={() => cardTomorrow(mi, pi)}>
              Set for tomorrow
            </Button>
          </div>
        ) : null}
        {p.cat === 'reminder' && p.meal && pending && !p.remove ? (
          <MealPick id={'r2-meal-' + mi + '-' + pi} link={p.meal} onChange={(l) => editCardMeal(mi, pi, l)} />
        ) : null}
        {a.after}
        {p.drink && pending ? (
          <div className="r2-cups" role="group" aria-label="Cups">
            <button
              type="button"
              className="ds-icon-btn r2-cups-btn"
              aria-label="One cup less"
              data-cups="-1"
              disabled={(p.cups || 1) <= 1}
              onClick={() => cardCups(mi, pi, -1)}
            >
              <Icon name="minus" size="sm" />
            </button>
            <span className="r2-cups-n" aria-live="polite">
              {(p.cups || 1) + ((p.cups || 1) === 1 ? ' cup' : ' cups')}
            </span>
            <button
              type="button"
              className="ds-icon-btn r2-cups-btn"
              aria-label="One cup more"
              data-cups="1"
              disabled={(p.cups || 1) >= 9}
              onClick={() => cardCups(mi, pi, 1)}
            >
              <Icon name="plus" size="sm" />
            </button>
          </div>
        ) : null}
      </div>
      <div className="r2-card-actions">{right}</div>
    </div>
  );
}

function PropList({ m, mi }: { m: ChatMsg; mi: number }) {
  const P = m.proposals || [];
  const multi = P.length > 1;
  const [listAnim] = useState(() => multi && firstTime(cardSeen, 'L|' + mi + '|' + (P[0].id || '')));
  // "Add all" never applies a removal: those keep their own Apply tap
  const addable = P.filter((p) => p.status === 'pending' && !isDeletion(p));
  const holds = P.filter((p) => p.status === 'pending' && isDeletion(p)).length;
  const hint = propListHint(P);
  return (
    <div className={'r2-cards' + (multi ? ' is-multi' : '') + (listAnim ? ' is-anim' : '')}>
      {multi ? <p className="r2-multi-h">{P.length} things to save</p> : null}
      {P.map((p, pi) => (
        <PropCard key={pi} p={p} mi={mi} pi={pi} multi={multi} />
      ))}
      {hint ? <div className="r2-hint">{hint}</div> : null}
      {holds ? (
        <div className="r2-hint">
          {holds === 1 ? 'A removal waits for its own Apply.' : holds + ' removals wait for their own Apply.'}
        </div>
      ) : null}
      {addable.length > 1 ? (
        <Button
          variant="secondary"
          className="r2-all"
          haptic="success"
          data-m={mi}
          data-act="all"
          onClick={() => cardAct(mi, 'all')}
        >
          Add all ({addable.length})
        </Button>
      ) : null}
    </div>
  );
}

/** AI words fade in once (old fadeWords): one span per word, 26 ms apart, at most 900 ms. */
function Words({ text, fade }: { text: string; fade: boolean }) {
  const lines = String(text).split('\n');
  let i = 0;
  return (
    <>
      {lines.map((ln, li) => (
        <span key={li} style={{ display: 'contents' }}>
          {li > 0 ? <br /> : null}
          {fade
            ? ln.split(/(\s+)/).map((w, wi) =>
                !w ? null : /^\s+$/.test(w) ? (
                  w
                ) : (
                  <span key={wi} className="r2-w" style={{ animationDelay: Math.min(i++ * 26, 900) + 'ms' }}>
                    {w}
                  </span>
                ),
              )
            : ln}
        </span>
      ))}
    </>
  );
}

function AiBubble({ m, mi, pop, onGo }: { m: ChatMsg; mi: number; pop: boolean; onGo: (t: string) => void }) {
  const chat = useChat();
  const [fade] = useState(() => {
    const t = msgSeen.get(m);
    const n = now();
    if (t === undefined) {
      msgSeen.set(m, n);
      return true;
    }
    return n - t < FIRST_MS;
  });
  const [dbg, setDbg] = useState(false);
  const taps = useRef<number[]>([]);
  const auto = chat.isAutoMsg(m);
  let mlAuto = 0;
  if (auto) mlAuto = extractWaterMl(((m.proposals || [])[0] || { text: '' }).text) || 0;
  return (
    <div
      className={'r2-msg r2-msg--ai' + (pop ? ' is-pop' : '') + (m.text === STOPPED_MSG ? ' is-stopped' : '')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        const t = Date.now();
        taps.current = taps.current.filter((x) => t - x < 2500);
        taps.current.push(t);
        // which server answered and its size: for the admin only, seven taps (three came by accident)
        if (taps.current.length >= 7 && cloud.me?.admin) {
          taps.current = [];
          setDbg((d) => !d);
        }
      }}
    >
      {auto ? (
        <span className="r2-autotext">{'Saved ' + fmt(mlAuto) + ' ml of water.'}</span>
      ) : (
        <Words text={m.text} fade={fade} />
      )}
      {m.debug ? (
        <div className="r2-dbg" hidden={!dbg}>
          {m.debug}
        </div>
      ) : null}
      {m.proposals && m.proposals.length ? <PropList m={m} mi={mi} /> : null}
      {m.open ? (
        <Button variant="outline" className="r2-open" data-open={m.open} onClick={() => onGo(m.open || '')}>
          {openLabel(m.open)}
        </Button>
      ) : null}
      {m.count ? (
        <Button
          variant="outline"
          className="r2-open"
          data-count=""
          onClick={() => {
            ui.openNames().forEach((n) => ui.close(n));
            if (m.count?.id) ui.open('counter', m.count.id);
            else ui.open('counter-maker', { say: m.count?.words || '' });
          }}
        >
          {m.count.id ? 'Open the counter' : 'Make this counter'}
        </Button>
      ) : null}
      {m.noted && m.noted.length ? <span className="r2-note">{notedText(m.noted)}</span> : null}
      <KeptLine m={m} />
    </div>
  );
}

/** A line that got no answer is kept: send it again, or put it in the day as a note. */
function KeptLine({ m }: { m: ChatMsg }) {
  const chat = useChat();
  const k = chat.keptOf(m);
  if (!k) return null;
  return (
    <div className="wa-kept">
      <p>{k.saved ? 'Your message is saved in your day as a note.' : 'Your message is kept.'}</p>
      {!k.saved && (
        <div className="wa-kept-b">
          <Button variant="secondary" data-retry="" disabled={chat.busy} onClick={() => retryLine(m)}>
            Try again
          </Button>
          <Button variant="outline" data-keep="" haptic="success" onClick={() => saveLine(m)}>
            Save as a note
          </Button>
        </div>
      )}
    </div>
  );
}

/** After 7 s of thinking: say that it is slow and that nothing is lost. */
function SlowNote() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 7000);
    return () => clearTimeout(t);
  }, []);
  return on ? <span className="wa-slow">Still thinking. You can leave this page, the answer will be here.</span> : null;
}

/** Things of the world on the starter buttons (same order as START). */
const START_OBJ: PlusTileId[] = ['todo', 'habits', 'entry', 'water'];
const START_ICON = ['sun', 'list', 'bowl', 'drop'] as const;

/** Within this many pixels of the end counts as "at the bottom". */
const NEAR_BOTTOM = 80;

/** #chat-log */
export function ChatLog({
  onGo,
  onStart,
  onSend,
}: {
  onGo: (t: string) => void;
  onStart: (i: number) => void;
  onSend: (text: string) => void;
}) {
  const chat = useChat();
  const s = useStore();
  const world = useWorldLook();
  const ref = useRef<HTMLDivElement>(null);
  const H = chat.history;
  // messages already there when the log opens do not pop (old MutationObserver `seen` count)
  useState(() => {
    H.forEach((m) => {
      if (!popSeen.has(m)) popSeen.set(m, -1e9);
    });
    return true;
  });
  // follow the newest line only for a new message, a new wait, or when already at the bottom
  const stick = useRef(true);
  const seen = useRef({ last: undefined as ChatMsg | undefined, busy: false, waiting: 0 });
  const [away, setAway] = useState(false);
  const toBottom = () => {
    const log = ref.current;
    if (log) log.scrollTop = log.scrollHeight;
    stick.current = true;
    setAway(false);
  };
  useLayoutEffect(() => {
    const log = ref.current;
    if (!log) return;
    const was = seen.current;
    const last = H[H.length - 1];
    const fresh = last !== was.last || (chat.busy && !was.busy) || chat.waiting.length > was.waiting;
    seen.current = { last, busy: chat.busy, waiting: chat.waiting.length };
    if (fresh || stick.current) {
      log.scrollTop = log.scrollHeight;
      stick.current = true;
      if (away) setAway(false);
    }
  });
  const onScroll = () => {
    const log = ref.current;
    if (!log) return;
    stick.current = log.scrollHeight - log.scrollTop - log.clientHeight < NEAR_BOTTOM;
    setAway(!stick.current);
  };
  const today = getTodayKey(new Date());
  let lastDay = today;
  let body: ReactNode;
  if (H.length === 0 && !chat.busy && chat.planMode) {
    body = <div className="r2-hint-empty">{emptyChatHint(s.settings, true)}</div>;
  } else if (H.length === 0 && !chat.busy) {
    body = (
      <>
        <Brief onSend={onSend} />
        <div className="r2-hint-empty">{emptyChatHint(s.settings, false)}</div>
        {s.settings.aiStarters !== false && !chat.planMode ? (
          <>
            <div className="r2-start-h">Try</div>
            <div className="r2-start">
              {START.map((x, i) => (
                <button type="button" key={i} data-start={i} onClick={() => onStart(i)}>
                  {world ? (
                    <WorldObject world={world} id={START_OBJ[i]} icon={START_ICON[i]} />
                  ) : (
                    <i>{START_IC[x[0]]}</i>
                  )}
                  <span>
                    {x[1]}
                    <small>{x[2]}</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </>
    );
  } else {
    body = (
      <>
        {H.map((m, mi) => {
          let t = popSeen.get(m);
          if (t === undefined) {
            t = now();
            popSeen.set(m, t);
          }
          const pop = now() - t < 600;
          const day = m.at ? getTodayKey(new Date(m.at)) : '';
          const sep = day && (mi === 0 ? day !== today : day !== lastDay) ? dayLabel(day) : '';
          if (day) lastDay = day;
          return (
            <Fragment key={mi}>
              {sep ? <div className="r2-day">{sep}</div> : null}
              {m.role === 'user' ? (
                <div className={'r2-msg r2-msg--user' + (pop ? ' is-pop' : '')}>{m.text}</div>
              ) : (
                <AiBubble m={m} mi={mi} pop={pop} onGo={onGo} />
              )}
            </Fragment>
          );
        })}
        {!chat.busy && !chat.planMode && !H.some((m) => !m.at || getTodayKey(new Date(m.at)) === today) ? (
          <Brief onSend={onSend} />
        ) : null}
        {chat.busy ? (
          <div className="r2-msg r2-msg--ai r2-thinking is-pop" role="status" aria-label="Thinking">
            <i></i>
            <i></i>
            <i></i>
            {world && <SlowNote />}
          </div>
        ) : null}
        {chat.waiting.map((t, i) => (
          <div key={'w' + i} className="r2-msg r2-msg--user is-waiting">
            {t}
            <small>Waits for the answer above</small>
          </div>
        ))}
      </>
    );
  }
  return (
    <>
      <div id="chat-log" className="r2-log" aria-live="polite" ref={ref} onScroll={onScroll}>
        {body}
      </div>
      {away && H.length ? (
        <div className="r2-jump">
          <button type="button" id="chat-jump" onClick={toBottom}>
            <Icon name="caret-down" size="sm" />
            Latest
          </button>
        </div>
      ) : null}
    </>
  );
}
