// The conversation (#chat-log): bubbles, the cards the AI found, and their picture art.
// Old markup: renderChatLog (~4550-4590) plus the v3 decorations drawn on top of it (~12565-12647, 12704-12732):
// fadeWords, art (water glass + ring, meal chips, pill, to-do, clock), "N things to save", Undo after a
// water card that was saved by itself.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { categoryState, findCategory } from '../../lib/categories/categories';
import { propLabel } from '../../lib/ai/context';
import { notedText, openLabel } from '../../lib/ai/memory';
import { chips, meal, propListHint, propStateLabel, propTextParts, t12, START } from '../../lib/ai/page';
import { emptyChatHint } from '../../lib/ai/tone';
import type { ChatMsg, Proposal } from '../../lib/ai/types';
import { extractWaterMl } from '../../lib/ai/water';
import { store } from '../../lib/storage/store';
import { getDayEntries } from '../../lib/entries/entries';
import { useStore } from '../../app/useStore';
import { COL, Clock, Glass, IC, Pill, RingSvg, START_IC } from './assets.svg';
import { autoUndo, cardAct, editCardText, useChat } from './chatStore';
import { calm } from './fx';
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
        <div className="v3-art">
          <Glass y={y} shownY={start ? 78 : y} />
          <div className="v3-big">
            <b>
              +<Counter from={anim ? 0 : ml} to={ml} play={played} /> ml
            </b>
            <small>
              {fmt(after)} of {fmt(target)} ml today
            </small>
          </div>
          <div className="v3-ring">
            <RingSvg C={C} to={f(after)} offset={start ? f(before) : f(after)} />
            <Counter from={anim ? before : after} to={after} play={played} />
          </div>
        </div>
      ),
    };
  }
  if (cat === 'food')
    return {
      sr: true,
      after: (
        <>
          <div className="v3-art">
            <span className="v3-ic">{IC.bowl}</span>
            <div className="v3-big">
              <b>{meal(p.time, new Date())}</b>
              <small>{(t12(p.time) || 'now') + yday}</small>
            </div>
          </div>
          <div className="v3-chips">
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
        <div className="v3-art">
          <span className="v3-pill">
            <Pill />
          </span>
          <div className="v3-big">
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
        <div className="v3-art v3-todo">
          <span className="v3-cb"></span>
          <b>{p.text}</b>
          {p.time ? (
            <em>
              {IC.bell}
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
        <div className="v3-art">
          <Clock t={p.time} turned={!anim || played} />
          <div className="v3-big">
            <b>
              {t12(p.time) || p.time || ''} <span className="v3-bell">🔔</span>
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
        <span className="prop-old">{parts[0]}</span>
        <span className="prop-arrow"> → </span>
        <span className="prop-new">{parts[1]}</span>
      </>
    );
  return <>{p.text}</>;
}

function PropCard({ p, mi, pi, multi }: { p: Proposal; mi: number; pi: number; multi: boolean }) {
  const s = useStore();
  const [anim] = useState(() => firstTime(cardSeen, (p.id || '') + '|' + mi + '|' + pi));
  const [played, setPlayed] = useState(!anim);
  const [editing, setEditing] = useState(false);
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
        : (c ? c.name : p.cat) + ' · ' + p.time + (p.day === 'yesterday' ? ' · yesterday' : '');
  const a = art(p, anim, played);
  const auto = useChat().autoDoneOf(p);
  const autoLive = !!(auto && p.status === 'added' && Date.now() < auto.until);
  let right: ReactNode;
  if (pending) {
    right = (
      <>
        <button className="prop-btn add" data-m={mi} data-p={pi} data-act="add" onClick={() => cardAct(mi, 'add', pi)}>
          {p.cat === 'action' ? 'Apply' : 'Add'}
        </button>
        <button
          className="prop-btn skip"
          data-m={mi}
          data-p={pi}
          data-act="skip"
          onClick={() => cardAct(mi, 'skip', pi)}
        >
          Skip
        </button>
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
        <span className="prop-state" data-v3={v3}>
          {lab}
        </span>
        {autoLive && auto ? (
          <>
            <button type="button" className="v3-undo" data-v3undo={mi + ':' + pi} onClick={() => autoUndo(mi, pi)}>
              Undo
            </button>
            <span className="v3-undo-line" style={{ animationDuration: auto.until - Date.now() + 'ms' }}></span>
          </>
        ) : null}
      </>
    );
  }
  const cls =
    'prop' +
    (p.cat === 'plan' ? ' is-plan' : '') +
    (pending && p.cat !== 'action' ? ' editable' : '') +
    (p.status === 'added' ? ' is-done' : !pending ? ' is-off' : '') +
    (anim && !multi ? ' v3-anim' : '');
  const finishEdit = (v: string) => {
    setEditing(false);
    editCardText(mi, pi, v);
  };
  return (
    <div className={cls} style={{ ['--c' as string]: COL[p.cat] || COL.notes }}>
      <div className="prop-main">
        <div className="prop-cat">{label}</div>
        {a.before}
        {editing ? (
          <input
            className="prop-edit"
            defaultValue={p.text}
            maxLength={140}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => finishEdit(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <div
            className={'prop-text' + (a.sr ? ' v3-sr' : '')}
            onClick={() => {
              if (pending && p.cat !== 'action') setEditing(true);
            }}
          >
            <PropText p={p} />
          </div>
        )}
        {p.cat === 'plan' && p.plan ? (
          <ol className="prop-steps">
            {p.plan.steps.slice(0, 9).map((x, i) => (
              <li key={i} style={{ animationDelay: 0.2 + i * 0.14 + 's' }}>
                {x.text}
              </li>
            ))}
          </ol>
        ) : null}
        {a.after}
      </div>
      <div className="prop-actions">{right}</div>
    </div>
  );
}

function PropList({ m, mi }: { m: ChatMsg; mi: number }) {
  const P = m.proposals || [];
  const multi = P.length > 1;
  const [listAnim] = useState(() => multi && firstTime(cardSeen, 'L|' + mi + '|' + (P[0].id || '')));
  const pending = P.filter((p) => p.status === 'pending').length;
  const hint = propListHint(P);
  return (
    <div className={'prop-list' + (multi ? ' v3-multi' : '') + (listAnim ? ' v3-anim' : '')}>
      {multi ? <p className="v3-multi-h">{P.length} things to save</p> : null}
      {P.map((p, pi) => (
        <PropCard key={pi} p={p} mi={mi} pi={pi} multi={multi} />
      ))}
      {hint ? <div className="prop-hint">{hint}</div> : null}
      {pending > 1 ? (
        <button className="prop-all" data-m={mi} data-act="all" onClick={() => cardAct(mi, 'all')}>
          Add all ({pending})
        </button>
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
                  <span key={wi} className="v3-w" style={{ animationDelay: Math.min(i++ * 26, 900) + 'ms' }}>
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
      className={'bubble ai' + (pop ? ' pop' : '')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        const t = Date.now();
        taps.current = taps.current.filter((x) => t - x < 900);
        taps.current.push(t);
        if (taps.current.length >= 3) {
          taps.current = [];
          setDbg((d) => !d);
        }
      }}
    >
      {auto ? (
        <span className="v3-autotext">{'Saved ' + fmt(mlAuto) + ' ml of water.'}</span>
      ) : (
        <Words text={m.text} fade={fade} />
      )}
      {m.debug ? (
        <div className="ai-dbg" hidden={!dbg}>
          {m.debug}
        </div>
      ) : null}
      {m.proposals && m.proposals.length ? <PropList m={m} mi={mi} /> : null}
      {m.open ? (
        <button className="open-btn" type="button" data-open={m.open} onClick={() => onGo(m.open || '')}>
          {openLabel(m.open)}
        </button>
      ) : null}
      {m.noted && m.noted.length ? <span className="ai-mem">{notedText(m.noted)}</span> : null}
    </div>
  );
}

/** #chat-log */
export function ChatLog({ onGo, onStart }: { onGo: (t: string) => void; onStart: (i: number) => void }) {
  const chat = useChat();
  const s = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const H = chat.history;
  // messages already there when the log opens do not pop (old MutationObserver `seen` count)
  useState(() => {
    H.forEach((m) => {
      if (!popSeen.has(m)) popSeen.set(m, -1e9);
    });
    return true;
  });
  useLayoutEffect(() => {
    const log = ref.current;
    if (log) log.scrollTop = log.scrollHeight;
  });
  let body: ReactNode;
  if (H.length === 0 && !chat.busy && chat.planMode) {
    body = <div className="chat-hint">{emptyChatHint(s.settings, true)}</div>;
  } else if (H.length === 0 && !chat.busy) {
    body = (
      <>
        <div className="chat-hint">{emptyChatHint(s.settings, false)}</div>
        {s.settings.aiStarters !== false && !chat.planMode ? (
          <>
            <div className="ai-start-h">Try</div>
            <div className="ai-start">
              {START.map((x, i) => (
                <button type="button" key={i} data-start={i} onClick={() => onStart(i)}>
                  <i>{START_IC[x[0]]}</i>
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
          return m.role === 'user' ? (
            <div key={mi} className={'bubble user' + (pop ? ' pop' : '')}>
              {m.text}
            </div>
          ) : (
            <AiBubble key={mi} m={m} mi={mi} pop={pop} onGo={onGo} />
          );
        })}
        {chat.busy ? (
          <div className="bubble ai thinking pop" aria-label="Thinking">
            <i></i>
            <i></i>
            <i></i>
          </div>
        ) : null}
      </>
    );
  }
  return (
    <div id="chat-log" className="chat-log" aria-live="polite" ref={ref}>
      {body}
    </div>
  );
}
