// Check-ins as a stack of swipeable cards (after waking, before meals, before sleep). Ports the check-in block of
// the old index.html (`#ck` built by `ensure`, `body`, `draw`, `go`, `finish`, `summary`, `onClick`, `onInput`,
// the submit handler, the swipe `onDown`/`onMove`/`onUp`, `open`, `later`, `close`, `auto`; ~11762-12127).
// The logic lives in src/lib/checkins; this file draws it and applies what `finishCheckin` returns.
// Open by hand with ui.open('checkin') (forced), ui.open('checkin', 'wake') or ui.open('checkin', { slot: 'wake' }).
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from 'react';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { toast } from '../../components/toast';
import {
  addEntries,
  addFood,
  addTomorrow,
  answered,
  AUTO_EVERY_MS,
  AUTO_FIRST_MS,
  AUTO_RESUME_MS,
  autoAdvanceMs,
  autoCheck,
  BATT,
  cards as cardsFor,
  ckMeals,
  ckNowMin,
  ckToMin,
  counter,
  doneCard,
  FACE5,
  finishCheckin,
  fix,
  FLY_MS,
  fmtT,
  foods,
  goNext,
  hm,
  isOneTap,
  laterSnooze,
  markCheckin,
  MEALTIME_OPTS,
  medReminder,
  nextLabel,
  nudgeMeal,
  pickSlot,
  QTY,
  QTY_SKIP_MS,
  recent,
  restoreMeals,
  setQty,
  SIGS,
  stepBy,
  stepChip,
  stepLabel,
  TITLE,
  todayRems,
  toggleFood,
  toggleMed,
  toggleSignal,
  typeMeal,
  URINE,
  waterLine,
  type Card,
  type FoodAnswer,
  type Meal,
  type MealsAnswer,
  type MedsAnswer,
  type Signals,
  type Slot,
} from '../../lib/checkins';
import { isNative } from '../../lib/native/platform';
import { remAdd } from '../../lib/reminders';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsJson } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { planToday, saveCheckin, setSignal, wp2On } from '../../lib/waterPlan/v2/ui';
import { isWelcomeOpen, subscribeWelcomeOpen, WELCOME_CLOSED_CHECKIN_MS } from '../../lib/welcome/gate';
import { todoAdd } from '../todos/model';
import { useDraft } from '../states/draft';
import './checkins.css';
import './checkins.worlds.css';
import { glimmer, reduceMotion } from './glimmer';
import { DropSwatch, Face, Ic } from './icons';
import { setData, setSettings, setPrefJson } from '../../app/actions';

const SLOT_IC: Record<Slot, string> = {
  wake: 'sun',
  breakfast: 'plate',
  lunch: 'plate',
  dinner: 'plate',
  sleep: 'moon',
};
const MEAL_IC: Record<Meal, string> = { breakfast: 'sun', lunch: 'plate', dinner: 'moon' };
const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
const DOUBLE_TAP_MS = 200;

interface DeckState {
  slot: Slot;
  cards: Card[];
  i: number;
  a: Record<string, unknown>;
  done: Record<string, boolean>;
  /** lines of the done card */
  lines: string[];
  /** when the deck was opened (ms) */
  at: number;
}

function buzz(p: number): void {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* ignore */
  }
}

/** Old alertsOn(): native -> alerts turned on here; web -> notification permission granted. */
function alertsOn(): boolean {
  if (isNative()) return lsGet(KEYS.push) === '1';
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/** A meal moved for one day goes back to its usual time on the next. */
function restoreOldMeals(now: Date): void {
  const s = restoreMeals(store.settings, getTodayKey(now));
  if (s) setSettings(s);
}

/** Old `finish()`: save the answers (see finishCheckin for the order) and return the done card lines. */
function saveDeck(d: DeckState): string[] {
  // left open past 4 AM: the answers belong to the day the deck was opened
  const real = new Date();
  const now = getTodayKey(real) === getTodayKey(new Date(d.at)) ? real : new Date(d.at);
  restoreOldMeals(now);
  const r = finishCheckin({
    slot: d.slot,
    a: d.a,
    done: d.done,
    settings: store.settings,
    now,
    wp2Available: true,
    data: store.data,
  });
  const lines = r.lines.slice();
  let s: Settings = store.settings;
  if (r.mealTimes) s = { ...s, mealTimes: r.mealTimes };
  if (r.mealUndo) s = { ...s, mealUndo: r.mealUndo } as Settings;
  if (r.wp2Ci) {
    s = saveCheckin(s, r.wp2Ci as Record<string, unknown>, getTodayKey(now), now.getTime());
    try {
      const P = planToday({ data: store.data, settings: s, now });
      if (P) lines.unshift(waterLine(P));
    } catch {
      /* ignore, like the old try */
    }
  }
  if (r.entries.length) {
    setData(addEntries(store.data, r.entries, now));
  }
  r.signals.forEach(([k, v]) => {
    s = setSignal(s, k, v, now.getTime());
  });
  r.marks.forEach(([slot, val]) => {
    s = { ...s, checkins: markCheckin(s.checkins, slot, val, now) };
  });
  setSettings(s);
  return lines;
}

// ---------- card bodies (old `body(c)`) ----------

function MealInput({ meal, value, onValue }: { meal: Meal; value: string; onValue: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.value !== value) ref.current.value = value;
  }, [value]);
  return (
    <input
      type="time"
      data-meal={meal}
      defaultValue={value}
      aria-label={meal + ' time'}
      ref={ref}
      onChange={(e) => onValue(e.currentTarget.value)}
    />
  );
}

function AddForm({
  form,
  onAdd,
  children,
}: {
  form: 'food' | 'rem' | 'todo';
  onAdd: (text: string, f: HTMLFormElement) => void;
  children: ReactNode;
}) {
  // the typed name stays if the deck is closed before Add
  const [draft, setDraft, clearDraft] = useDraft('checkin-' + form);
  return (
    <form
      className="ck-add"
      data-form={form}
      ref={(f) => {
        const inp = f?.querySelector<HTMLInputElement>('input[type=text]');
        if (inp && !inp.value && draft) inp.value = draft;
      }}
      onInput={(e) => {
        const t = e.target as HTMLInputElement;
        if (t.type === 'text') setDraft(t.value);
      }}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const f = e.currentTarget;
        const inp = f.querySelector<HTMLInputElement>('input[type=text]');
        const v = (inp?.value || '').trim();
        if (!inp || !v) return;
        onAdd(v, f);
        inp.value = '';
        clearDraft();
        inp.focus();
      }}
    >
      {children}
    </form>
  );
}

function CardBody({
  c,
  a,
  settings,
  set,
  pick,
}: {
  c: Card;
  a: unknown;
  settings: Settings;
  /** store an answer (redraw only) */
  set: (v: unknown) => void;
  /** a one-tap answer (data-v): store, buzz, move on soon */
  pick: (v: number) => void;
}) {
  const now = new Date();
  if (c.t === 'faces')
    return (
      <div className="ck-faces" role="radiogroup" aria-label={c.q}>
        {FACE5.map((l, i) => (
          <button
            key={i}
            type="button"
            className={'ck-face' + (a === i ? ' on' : '')}
            data-v={i}
            role="radio"
            aria-checked={a === i}
            onClick={() => pick(i)}
          >
            <Face m={i} />
            <span>{l}</span>
          </button>
        ))}
      </div>
    );
  if (c.t === 'battery') {
    const lv = a == null ? -1 : (a as number);
    return (
      <>
        <div className="ck-batt">
          <div className="ck-batt-body" role="radiogroup" aria-label="Energy">
            {BATT.map((b, i) => (
              <button
                key={i}
                type="button"
                className={'ck-cell' + (i <= lv ? ' on' : '')}
                style={{ '--cc': lv >= 0 ? BATT[lv][1] : b[1] } as CSSProperties}
                data-v={i}
                role="radio"
                aria-checked={lv === i}
                aria-label={b[0]}
                onClick={() => pick(i)}
              ></button>
            ))}
          </div>
        </div>
        <div className="ck-batt-l">
          <span>Drained</span>
          <b>{lv >= 0 ? BATT[lv][0] : ''}</b>
          <span>Full</span>
        </div>
      </>
    );
  }
  if (c.t === 'stepper') {
    const n = a == null ? 0 : (a as number);
    return (
      <>
        <div className="ck-step">
          <button type="button" data-step="-1" aria-label="One less" onClick={() => set(stepBy(a, -1))}>
            −
          </button>
          <output aria-live="polite">{stepLabel(n)}</output>
          <button type="button" data-step="1" aria-label="One more" onClick={() => set(stepBy(a, 1))}>
            +
          </button>
        </div>
        <div className="ck-chips" style={{ justifyContent: 'center' }}>
          {[0, 1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              type="button"
              className={'ck-chip' + (n === v ? ' on' : '')}
              aria-pressed={n === v}
              data-set={v}
              onClick={() => set(v)}
            >
              {stepChip(v)}
            </button>
          ))}
        </div>
      </>
    );
  }
  if (c.t === 'swatch') {
    const u = a as number | undefined;
    return (
      <>
        <div className="ck-sw" role="radiogroup" aria-label={c.q}>
          {URINE.map((x, i) => (
            <button
              key={i}
              type="button"
              className={'ck-drop' + (u === i ? ' on' : '')}
              data-v={i}
              role="radio"
              aria-checked={u === i}
              aria-label={x[1]}
              onClick={() => pick(i)}
            >
              <DropSwatch c={x[0]} />
            </button>
          ))}
        </div>
        <div className="ck-sw-scale">
          <span>Clear</span>
          <span>Dark</span>
        </div>
        <div className="ck-note" aria-live="polite">
          {u != null ? (
            <>
              <b>{URINE[u][1]}.</b> {URINE[u][2]}
            </>
          ) : (
            'Tap the closest colour.'
          )}
        </div>
      </>
    );
  }
  if (c.t === 'choice')
    return (
      <div className="ck-opts" role="radiogroup" aria-label={c.q}>
        {(c.o || []).map((o, i) => (
          <button
            key={i}
            type="button"
            className={'ck-opt' + (a === i ? ' on' : '')}
            data-v={i}
            role="radio"
            aria-checked={a === i}
            onClick={() => pick(i)}
          >
            {o[2] ? (
              <i>
                <Ic name={o[2]} />
              </i>
            ) : null}
            <span>
              {o[0]}
              {o[1] ? <small>{o[1]}</small> : null}
            </span>
          </button>
        ))}
      </div>
    );
  if (c.t === 'meals') {
    const v = (a as MealsAnswer) || ckMeals(settings);
    return (
      <div className="ck-meals">
        {MEALS.map((k) => (
          <label className="ck-meal" key={k}>
            <i>
              <Ic name={MEAL_IC[k]} />
            </i>
            <b>{k.charAt(0).toUpperCase() + k.slice(1)}</b>
            <button
              type="button"
              data-nudge={k}
              data-d="-15"
              aria-label="15 minutes earlier"
              onClick={() => set(nudgeMeal(a, settings, k, -15))}
            >
              -15
            </button>
            <MealInput
              meal={k}
              value={v[k]}
              onValue={(val) => {
                const m = typeMeal(a, settings, k, val);
                if (m) set(m);
              }}
            />
            <button
              type="button"
              data-nudge={k}
              data-d="15"
              aria-label="15 minutes later"
              onClick={() => set(nudgeMeal(a, settings, k, 15))}
            >
              +15
            </button>
          </label>
        ))}
      </div>
    );
  }
  if (c.t === 'mealtime') {
    const t0 = ckMeals(settings)[c.meal as Meal];
    return (
      <div className="ck-chips">
        {MEALTIME_OPTS.map((x, i) => (
          <button
            key={i}
            type="button"
            className={'ck-chip' + (a === i ? ' on' : '')}
            aria-pressed={a === i}
            data-v={i}
            onClick={() => pick(i)}
          >
            {x[0]}
            {typeof x[1] === 'number' ? (
              <>
                {' '}
                <small style={{ opacity: 0.6 }}>{fmtT(hm((ckToMin(t0) ?? 0) + x[1]))}</small>
              </>
            ) : null}
          </button>
        ))}
      </div>
    );
  }
  if (c.t === 'food') {
    const f = (a as FoodAnswer) || { items: [], qty: 'normal' };
    const list = foods(store.data, c.meal as Meal, now);
    f.items.forEach((x) => {
      if (list.indexOf(x) < 0) list.push(x);
    });
    return (
      <>
        <div className="ck-chips">
          {list.map((x) => (
            <button
              key={x}
              type="button"
              className={'ck-chip' + (f.items.indexOf(x) >= 0 ? ' on' : '')}
              aria-pressed={f.items.indexOf(x) >= 0}
              data-food={x}
              onClick={() => set(toggleFood(a, x))}
            >
              {x}
            </button>
          ))}
        </div>
        <AddForm
          form="food"
          onAdd={(v) => {
            const r = addFood(a, v);
            if (r) set(r);
          }}
        >
          <input
            type="text"
            maxLength={40}
            placeholder="Something else"
            aria-label="Something else you ate"
            autoComplete="off"
          />
          <button type="submit">Add</button>
        </AddForm>
        <div className="ck-lab">How much</div>
        <div className="ck-seg" role="group" aria-label="How much">
          {QTY.map((q) => (
            <button
              key={q[0]}
              type="button"
              aria-pressed={f.qty === q[0]}
              data-qty={q[0]}
              className={f.qty === q[0] ? 'on' : undefined}
              onClick={() => set(setQty(a, q[0]))}
            >
              {q[1]}
            </button>
          ))}
        </div>
      </>
    );
  }
  if (c.t === 'signals') {
    const s = (a as Signals) || {};
    return (
      <div className="ck-chips">
        {SIGS.map((x) => (
          <button
            key={x[0]}
            type="button"
            className={'ck-chip' + (s[x[0]] ? ' on' : '')}
            aria-pressed={!!s[x[0]]}
            data-sig={x[0]}
            onClick={() => set(toggleSignal(a, x[0]))}
          >
            <Ic name={x[3]} />
            {x[2]}
          </button>
        ))}
        <button
          type="button"
          className={'ck-chip' + (s.fine ? ' on' : '')}
          aria-pressed={!!s.fine}
          data-sig="fine"
          onClick={() => set(toggleSignal(a, 'fine'))}
        >
          <Ic name="check" />
          All good
        </button>
      </div>
    );
  }
  if (c.t === 'meds') {
    const md = (a as MedsAnswer) || { took: [] };
    const meds = recent(store.data, 'medicines', now, 8);
    const rems = todayRems(settings, now);
    const nm = ckNowMin(now);
    return (
      <>
        {meds.length ? (
          <div className="ck-chips">
            {meds.map((x) => (
              <button
                key={x}
                type="button"
                className={'ck-chip' + (md.took.indexOf(x) >= 0 ? ' on' : '')}
                aria-pressed={md.took.indexOf(x) >= 0}
                data-med={x}
                onClick={() => set(toggleMed(a, x))}
              >
                <Ic name={md.took.indexOf(x) >= 0 ? 'check' : 'pill'} />
                {x}
              </button>
            ))}
          </div>
        ) : (
          <p className="ck-sub" style={{ margin: 0 }}>
            No medicines logged yet. Add a daily reminder below if you take one.
          </p>
        )}
        <div className="ck-lab">Reminders today</div>
        <div className="ck-rems">
          {rems.length ? (
            <>
              {rems.slice(0, 4).map((r) => (
                <div className="ck-rem" key={r.id}>
                  <b>{fmtT(r.time)}</b>
                  <span>{r.label}</span>
                  {(fix(ckToMin(r.time)) ?? 0) < nm ? <small>passed</small> : null}
                </div>
              ))}
              {rems.length > 4 ? (
                <div className="ck-rem">
                  <span>and {rems.length - 4} more</span>
                </div>
              ) : null}
            </>
          ) : (
            <div className="ck-rem">
              <span>No reminders today.</span>
            </div>
          )}
        </div>
        <AddForm
          form="rem"
          onAdd={(v, f) => {
            const tm = f.querySelector<HTMLInputElement>('input[type=time]')?.value || '09:00';
            const p = medReminder(v, tm);
            if (!p) return;
            // old window.__remAdd({ text, time, repeat: 'daily' })
            const r = remAdd(store.settings.reminders?.custom, p, { now: new Date(), alertsOn: alertsOn() });
            if (r.changed) {
              setSettings({
                ...store.settings,
                reminders: { ...(store.settings.reminders || {}), custom: r.custom },
              });
            }
            if (r.todo) todoAdd(r.todo.text, r.todo.when, r.todo.time, r.todo.due);
            toast(r.toast);
          }}
        >
          <input type="text" maxLength={40} placeholder="Medicine name" aria-label="Medicine name" autoComplete="off" />
          <input type="time" defaultValue="09:00" aria-label="Reminder time" />
          <button type="submit" aria-label="Add daily reminder">
            Add
          </button>
        </AddForm>
      </>
    );
  }
  if (c.t === 'tomorrow') {
    const tl = (a as string[]) || [];
    return (
      <>
        {tl.length ? (
          <div className="ck-rems">
            {tl.map((x, i) => (
              <div className="ck-rem" key={i}>
                <Ic
                  name="check"
                  width={16}
                  height={16}
                  style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 2.4 }}
                />
                <span>{x}</span>
              </div>
            ))}
          </div>
        ) : null}
        <AddForm
          form="todo"
          onAdd={(v) => {
            const r = addTomorrow(a, v);
            if (!r) return;
            todoAdd(r.todo, 'tomorrow', '');
            set(r.list);
          }}
        >
          <input
            type="text"
            maxLength={80}
            placeholder="Add a to-do for tomorrow"
            aria-label="To-do for tomorrow"
            autoComplete="off"
          />
          <button type="submit">Add</button>
        </AddForm>
      </>
    );
  }
  return null;
}

// ---------- the deck ----------

export function CheckinsLayer() {
  const { settings } = useStore();
  const sheet = useSheet('checkin');
  const [S, setS] = useState<DeckState | null>(null);
  const [out, setOut] = useState(false);
  const sRef = useRef<DeckState | null>(null);
  const closing = useRef(false);
  const flying = useRef(false);
  /** a deck closed half way (Later, backdrop, Escape): its answers come back when it opens again the same day */
  const kept = useRef<DeckState | null>(null);
  const lastTap = useRef(-Infinity);
  const autoT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);

  const put = (d: DeckState | null) => {
    sRef.current = d;
    setS(d);
  };

  const openDeck = (force: boolean, slot?: Slot | null): boolean => {
    const now = new Date();
    if (cloud.gate === 'open') restoreOldMeals(now);
    const s = store.settings;
    const sl = pickSlot(s, now, force, slot);
    if (!sl) return false;
    const list = cardsFor(sl, s, store.data, now);
    if (!list.length) return false;
    clearTimeout(autoT.current);
    closing.current = false;
    flying.current = false;
    setOut(false);
    let deck: DeckState = { slot: sl, cards: list, i: 0, a: {}, done: {}, lines: [], at: now.getTime() };
    const k = kept.current;
    if (k && k.slot === sl && getTodayKey(new Date(k.at)) === getTodayKey(now)) {
      // by card id: the list can have changed (a meal logged meanwhile drops its card)
      const left = k.cards.slice(k.i).map((c) => c.id);
      const j = list.findIndex((c) => left.indexOf(c.id) >= 0);
      deck = { ...deck, i: j < 0 ? 0 : j, a: k.a, done: k.done };
    }
    kept.current = null;
    put(deck);
    document.body.classList.add('ck-open');
    return true;
  };

  const close = () => {
    if (!sRef.current || closing.current) return;
    clearTimeout(autoT.current);
    document.body.classList.remove('ck-open');
    if (reduceMotion()) {
      put(null);
      return;
    }
    closing.current = true;
    setOut(true);
    setTimeout(() => {
      closing.current = false;
      setOut(false);
      put(null);
    }, 250);
  };

  const later = () => {
    const d = sRef.current;
    if (!d) return close();
    if (d.i < d.cards.length) kept.current = d;
    const z = laterSnooze(d.slot, d.i < d.cards.length, new Date());
    if (z) setPrefJson(KEYS.ckSnooze, z);
    close();
  };

  /** Old go(dir, skip): the card flies away, then the next one (or the done card) shows. */
  const go = (dir: number, skip: boolean) => {
    const d = sRef.current;
    if (!d || closing.current || flying.current || d.i >= d.cards.length) return;
    const step = () => {
      flying.current = false;
      const cur = sRef.current;
      if (!cur) return;
      const next: DeckState = { ...cur, ...goNext(cur, cur.cards, skip) };
      if (next.i >= next.cards.length) next.lines = saveDeck(next);
      put(next);
    };
    const card = rootRef.current?.querySelector('.ck-card[data-card]');
    if (card && !reduceMotion()) {
      flying.current = true;
      card.classList.add(dir < 0 ? 'fly-l' : 'fly-r');
      setTimeout(step, FLY_MS);
    } else step();
  };

  /** Skip / Next button: a double tap counts once (by time, so quick taps on new cards still count). */
  const tap = (at: number, dir: number, skip: boolean) => {
    if (at - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = at;
    go(dir, skip);
  };

  const setAns = (v: unknown) => {
    const d = sRef.current;
    const c = d && d.cards[d.i];
    if (!d || !c) return;
    put({ ...d, a: { ...d.a, [c.id]: v } });
  };

  const goSoon = (id: string, ms: number) => {
    clearTimeout(autoT.current);
    autoT.current = setTimeout(() => {
      const cur = sRef.current;
      if (cur && cur.cards[cur.i] && cur.cards[cur.i].id === id) go(1, false);
    }, ms);
  };

  const pick = (v: number) => {
    const d = sRef.current;
    const c = d && d.cards[d.i];
    if (!c || !isOneTap(c)) return;
    setAns(v);
    buzz(8);
    goSoon(c.id, autoAdvanceMs(c));
  };

  const setFood = (v: unknown) => {
    const d = sRef.current;
    const c = d && d.cards[d.i];
    setAns(v);
    if (c && (v as FoodAnswer).qty === 'skipped') goSoon(c.id, QTY_SKIP_MS);
  };

  // ui.open('checkin', arg): open by hand (forced), then drop the sheet name so it does not count as a sheet.
  useEffect(() => {
    if (!sheet.open) return;
    const arg = sheet.arg as unknown;
    const slot =
      typeof arg === 'string'
        ? (arg as Slot)
        : arg && typeof arg === 'object'
          ? ((arg as { slot?: Slot }).slot ?? null)
          : null;
    ui.close('checkin');
    openDeck(true, slot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.open]);

  // Escape = Later
  const showing = !!S;
  useEffect(() => {
    if (!showing) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') later();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  // sparkles on the done card (old celebrate)
  const doneNow = !!S && S.i >= S.cards.length;
  useEffect(() => {
    if (!doneNow) return;
    const b = rootRef.current?.querySelector('.ck-big');
    if (!b) return;
    const r = b.getBoundingClientRect();
    glimmer(r.left + r.width / 2, r.top + r.height / 2);
  }, [doneNow]);

  // pop up by themselves (old auto)
  useEffect(() => {
    const auto = () => {
      try {
        const now = new Date();
        if (cloud.gate === 'open') restoreOldMeals(now);
        const s = store.settings;
        const r = autoCheck({
          settings: s,
          now,
          showing: !!sRef.current,
          wp2On: wp2On(s),
          pastDay: !!ui.day && ui.day !== getTodayKey(now),
          skipDay: lsGet(KEYS.wp2CiSkip),
          // the morning welcome counts as an open sheet (old: it had class "overlay open")
          sheetOpen: ui.openNames().length > 0 || document.body.classList.contains('set-page') || isWelcomeOpen(),
          gateShown: cloud.gate !== 'open',
          snooze: lsJson<unknown>(KEYS.ckSnooze, null),
        });
        if (r.action === 'markOld') {
          setSettings({ ...s, checkins: markCheckin(s.checkins, 'wake', { old: 1 }, now) });
        } else if (r.action === 'open') openDeck(false, r.slot);
      } catch {
        /* ignore, like the old try */
      }
    };
    const first = setTimeout(auto, AUTO_FIRST_MS);
    let resume: ReturnType<typeof setTimeout> | undefined;
    const vis = () => {
      if (!document.hidden) resume = setTimeout(auto, AUTO_RESUME_MS);
    };
    document.addEventListener('visibilitychange', vis);
    const every = setInterval(() => {
      if (!document.hidden) auto();
    }, AUTO_EVERY_MS);
    // the morning welcome closed (saved, skipped, Escape): look again 400 ms later (old welcome close():
    // setTimeout(__checkin.auto, 400))
    let afterW: ReturnType<typeof setTimeout> | undefined;
    const offW = subscribeWelcomeOpen((o) => {
      if (o) return;
      clearTimeout(afterW);
      afterW = setTimeout(auto, WELCOME_CLOSED_CHECKIN_MS);
    });
    return () => {
      clearTimeout(first);
      clearTimeout(resume);
      clearInterval(every);
      clearTimeout(afterW);
      offW();
      document.removeEventListener('visibilitychange', vis);
      document.body.classList.remove('ck-open');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // swipe: drag the top card sideways; far enough throws it (left = skip, right = next)
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    const t = e.target as Element;
    const card = t.closest<HTMLElement>('.ck-card[data-card]');
    if (!card || card.dataset.card === 'done') return;
    if (t.closest('input, .ck-batt-body, .ck-sw')) return;
    const drag = { x: e.clientX, y: e.clientY, card, dx: 0, on: false, id: e.pointerId };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.x;
      const dy = ev.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
        drag.on = true;
        drag.card.classList.remove('live', 'snap');
      }
      drag.dx = dx;
      drag.card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 22 + 'deg)';
      const l = drag.card.querySelector<HTMLElement>('.ck-stamp.l');
      const r = drag.card.querySelector<HTMLElement>('.ck-stamp.r');
      const p = Math.min(1, Math.abs(dx) / 90);
      if (l) l.style.opacity = String(dx < 0 ? p : 0);
      if (r) r.style.opacity = String(dx > 0 ? p : 0);
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (!drag.on) return;
      const stop = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
        document.removeEventListener('click', stop, true);
      };
      document.addEventListener('click', stop, true);
      setTimeout(() => document.removeEventListener('click', stop, true), 50);
      if (Math.abs(drag.dx) > 90) {
        const d = sRef.current;
        drag.card.style.transform = '';
        if (drag.dx < 0) go(-1, true);
        else if (d && d.cards[d.i]) go(1, !answered(d.cards[d.i], d.a[d.cards[d.i].id]));
        return;
      }
      drag.card.classList.add('snap');
      drag.card.style.transform = '';
      drag.card.querySelectorAll<HTMLElement>('.ck-stamp').forEach((s) => (s.style.opacity = '0'));
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  };

  if (!S) return null;
  const total = S.cards.length;
  const i = S.i;
  const c = i < total ? S.cards[i] : null;
  const a = c ? S.a[c.id] : undefined;
  const dc = c ? null : doneCard(S.slot, S.lines, settings, new Date());

  return (
    <div
      id="ck"
      className={'ck' + (out ? ' out' : '')}
      role="dialog"
      aria-modal="true"
      aria-label="Check-in"
      data-slot={S.slot}
      ref={rootRef}
      onPointerDown={onDown}
    >
      <div className="ck-scrim" data-ck="later" onClick={later}></div>
      <div className="ck-deck">
        <div className="ck-head">
          <span className="ck-pill">
            <i>
              <Ic name={SLOT_IC[S.slot]} />
            </i>
            {TITLE[S.slot]}
          </span>
          <span className="ck-count">{counter(i, total)}</span>
          <button type="button" className="ck-later" data-ck="later" onClick={later}>
            {i < total ? 'Later' : 'Close'}
          </button>
        </div>
        <div className="ck-stack">
          {c ? (
            <>
              {i + 2 < total ? (
                <div className="ck-card back b2" aria-hidden="true">
                  <div className="ck-body"></div>
                  <div className="ck-foot">
                    <button>x</button>
                  </div>
                </div>
              ) : null}
              {i + 1 < total ? (
                <div className="ck-card back b1" aria-hidden="true">
                  <div className="ck-body"></div>
                  <div className="ck-foot">
                    <button>x</button>
                  </div>
                </div>
              ) : null}
              <article className="ck-card live" data-card={c.id} key={c.id}>
                <span className="ck-stamp l">Skip</span>
                <span className="ck-stamp r">Next</span>
                <div className="ck-top">
                  <i className="ck-ic">
                    <Ic name={c.ic} />
                  </i>
                  <span className="ck-eb">{c.eb}</span>
                </div>
                <h3 className="ck-q">{c.q}</h3>
                {c.sub ? <p className="ck-sub">{c.sub}</p> : null}
                <div className="ck-body">
                  <CardBody c={c} a={a} settings={settings} set={c.t === 'food' ? setFood : setAns} pick={pick} />
                </div>
                <div className="ck-foot">
                  <button
                    type="button"
                    className="ck-skip"
                    data-ck="skip"
                    onClick={(e) => tap(e.timeStamp, -1, true)}
                  >
                    Skip
                  </button>
                  <span className="ck-dots" aria-hidden="true">
                    {S.cards.map((x, k) => (
                      <b key={x.id} className={k === i ? 'on' : k < i ? 'done' : ''}></b>
                    ))}
                  </span>
                  <button
                    type="button"
                    className="ck-next"
                    data-ck="next"
                    disabled={!answered(c, a)}
                    onClick={(e) => tap(e.timeStamp, 1, false)}
                  >
                    {nextLabel(i, total)}
                  </button>
                </div>
              </article>
            </>
          ) : dc ? (
            <article className="ck-card live" data-card="done" key="done">
              <div className="ck-done">
                <div className="ck-big">
                  <Ic name="check" />
                </div>
                <h3 className="ck-q" style={{ marginTop: 0 }}>
                  {dc.head}
                </h3>
                {dc.lines.length ? (
                  <ul>
                    {dc.lines.map((l, k) => (
                      <li key={k}>{l}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="ck-sub">{dc.empty}</p>
                )}
                {dc.next ? (
                  <p className="ck-sub" style={{ margin: '12px 0 0' }}>
                    {dc.next}
                  </p>
                ) : null}
                <div className="ck-foot">
                  <button
                    type="button"
                    className="ck-next"
                    data-ck="close"
                    style={{ margin: '0 auto' }}
                    onClick={close}
                  >
                    Done
                  </button>
                </div>
              </div>
            </article>
          ) : null}
        </div>
        {i === 0 ? <div className="ck-hint">Swipe a card to skip it</div> : null}
      </div>
    </div>
  );
}
