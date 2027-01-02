// Onboarding ('onboarding', old #onb, a full-screen page, not an overlay). Markup: old index.html ~2286-2291 (static)
// and the step views of the questionnaire (`VIEWS`, `chip`, `slider`, `draw` ~6917-6965), the rank drag (`bindRank`
// ~6966-6978), the AI step (`askAi` ~6980-6996), `finish` (~6997-7004), the buttons (~7005-7009) and the first-run
// check (~7011-7017: after sign-in, only when nothing is logged; else onboarded = 'existing').
// Argument: true (first run) or 'redo' (Settings > My plan); both start from the saved answers, like the old `open`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { readLook } from '../../app/body';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { toast } from '../../components/toast';
import { categoryState } from '../../lib/categories/categories';
import {
  ACTIVITY,
  AI_PLAN_TIMEOUT_MS,
  aiPlanRequest,
  BODY_RANGES,
  clearAiPlan,
  EXTRA_MAX,
  finishOnboarding,
  firstRun,
  GOALS,
  liveSteps,
  NAME_MAX,
  onbBack,
  onbButtons,
  onbDefaults,
  onbDots,
  onbNext,
  onbSkip,
  ONB_TEXTS,
  keepsCats,
  newAiCats,
  planShown,
  planCats,
  planView,
  planWater,
  toggleGoal,
  withAiPlan,
  type OnbAnswers,
} from '../../lib/settings/onboarding';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { Icon, type IconName } from '../../components/kit';
import { aiClient, aiOn } from '../ai/world';
import { Ic } from '../checkins/icons';
import { WorldBand } from '../worlds/band';
import './onboarding.worlds.css';
import { patchSettings, setSettings } from '../../app/actions';
import { readDraft, useDraft } from '../states/draft';

const NAME = 'onboarding';

/** Answers typed so far, kept so closing the app loses nothing. */
function savedRun(): { P?: Partial<OnbAnswers>; step?: number } {
  try {
    return (JSON.parse(readDraft(NAME)) as { P?: Partial<OnbAnswers>; step?: number } | null) || {};
  } catch {
    return {};
  }
}
const inWorlds = () => readLook() === 'worlds';

/** New look: drawn icons in place of the emojis. */
const ICONS: Record<string, IconName> = {
  water: 'drop',
  gain: 'arrow-up',
  lose: 'arrow-down',
  food: 'food',
  digestion: 'leaf',
  sleep: 'moon',
  meds: 'pill',
  diary: 'note',
  moderate: 'walk',
  active: 'barbell',
};
function Mark({ id, em }: { id: string; em: string }) {
  if (!inWorlds()) return <>{em}</>;
  return ICONS[id] ? <Icon name={ICONS[id]} /> : <Ic name="sofa" />;
}
/** The small headings are typed in capitals in the previous design: normal sentence case in the new one. */
const head = (t: string) => (inWorlds() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
/** A step's heading (in the new look it stands in the scene above the steps). */
const H = ({ children }: { children: ReactNode }) => (inWorlds() ? null : <h1 className="onb-h">{children}</h1>);
function stepTitle(id: string, P: OnbAnswers): string {
  if (id === 'plan') return planView(P, store.settings).title;
  return ONB_TEXTS[(id + 'H') as 'welcomeH'];
}
type Upd = (f: (P: OnbAnswers) => OnbAnswers) => void;

function Chip({
  on,
  em,
  t,
  sm,
  attr,
  onClick,
}: {
  on: boolean;
  em: ReactNode;
  t: string;
  sm: string;
  attr: Record<string, string>;
  onClick: () => void;
}) {
  return (
    <button type="button" className={'onb-chip' + (on ? ' on' : '')} aria-pressed={on} {...attr} onClick={onClick}>
      <span className="em">{em}</span>
      <span>
        {t}
        {sm ? <small>{sm}</small> : null}
      </span>
    </button>
  );
}

function Slider({
  id,
  label,
  unit,
  range,
  val,
  onInput,
}: {
  id: string;
  label: string;
  unit: string;
  range: readonly [number, number];
  val: number | string;
  onInput: (v: number) => void;
}) {
  return (
    <>
      <div className="onb-big" id={id + '-v'}>
        {String(val)}
        <small>{unit}</small>
      </div>
      <input
        className="onb-range"
        id={id}
        type="range"
        min={range[0]}
        max={range[1]}
        value={val}
        aria-label={label}
        onChange={(e) => onInput(+e.target.value)}
      />
    </>
  );
}

/** Old `bindRank`: drag the grip to reorder. The drag moves the list items itself (as the old code did); on release
 * the new order is read and the list is drawn again from it. */
function Rank({ goals, onDone }: { goals: string[]; onDone: (order: string[]) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const ul = ref.current;
    if (!ul) return;
    let cur: HTMLElement | null = null;
    let startY = 0;
    const renum = () =>
      ul.querySelectorAll('li').forEach((li, i) => {
        const n = li.querySelector('.n');
        if (n) n.textContent = String(i + 1);
      });
    const down = (e: PointerEvent) => {
      const g = (e.target as HTMLElement).closest('.grip') as HTMLElement | null;
      if (!g) return;
      cur = g.parentNode as HTMLElement;
      startY = e.clientY;
      cur.classList.add('drag');
      try {
        g.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      if (!cur) return;
      const c = cur;
      c.style.transform = 'translateY(' + (e.clientY - startY) + 'px) scale(1.03)';
      const items = ([].slice.call(ul.children) as HTMLElement[]).filter((x) => x !== c);
      const r = c.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      for (let i = 0; i < items.length; i++) {
        const b = items[i].getBoundingClientRect();
        if (mid < b.top + b.height / 2) {
          if (c.nextSibling !== items[i]) {
            const before = c.getBoundingClientRect().top;
            ul.insertBefore(c, items[i]);
            startY += c.getBoundingClientRect().top - before;
            c.style.transform = 'translateY(' + (e.clientY - startY) + 'px) scale(1.03)';
          }
          renum();
          return;
        }
      }
      if (ul.lastElementChild !== c) {
        const b0 = c.getBoundingClientRect().top;
        ul.appendChild(c);
        startY += c.getBoundingClientRect().top - b0;
        c.style.transform = 'translateY(' + (e.clientY - startY) + 'px) scale(1.03)';
        renum();
      }
    };
    const end = () => {
      if (!cur) return;
      cur.classList.remove('drag');
      cur.style.transform = '';
      cur = null;
      const order = ([].slice.call(ul.children) as HTMLElement[]).map((li) => li.dataset.g || '');
      renum();
      done.current(order);
    };
    ul.addEventListener('pointerdown', down);
    ul.addEventListener('pointermove', move);
    ul.addEventListener('pointerup', end);
    ul.addEventListener('pointercancel', end);
    return () => {
      ul.removeEventListener('pointerdown', down);
      ul.removeEventListener('pointermove', move);
      ul.removeEventListener('pointerup', end);
      ul.removeEventListener('pointercancel', end);
    };
  }, []);
  return (
    <ul className="onb-rank" id="o-rank" ref={ref}>
      {goals.map((g, i) => {
        const d = GOALS.filter((x) => x[0] === g)[0];
        return (
          <li data-g={g} key={g}>
            <span className="n">{i + 1}</span>
            {inWorlds() && d ? (
              <span className="onb-rk">
                <Mark id={g} em="" />
                {d[2]}
              </span>
            ) : (
              <span>{d ? d[1] + ' ' + d[2] : g}</span>
            )}
            <span className="grip" role="img" aria-label="Drag to reorder">
              ⋮⋮
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StepView({ id, P, upd }: { id: string; P: OnbAnswers; upd: Upd }) {
  // the rank list is drawn again (new key) after each drag, because the drag moved its items
  const [rankKey, setRankKey] = useState(0);
  const [badTime, setBadTime] = useState('');
  if (id === 'welcome')
    return (
      <>
        <H>{ONB_TEXTS.welcomeH}</H>
        <p className="onb-p">{ONB_TEXTS.welcomeP}</p>
        <input
          className="onb-in"
          id="o-name"
          placeholder={ONB_TEXTS.namePh}
          maxLength={NAME_MAX}
          autoComplete="off"
          defaultValue={P.name}
          onInput={(e) => {
            const v = (e.target as HTMLInputElement).value.trim();
            upd((p) => ({ ...p, name: v }));
          }}
        />
      </>
    );
  if (id === 'goals')
    return (
      <>
        <H>{ONB_TEXTS.goalsH}</H>
        <p className="onb-p">{ONB_TEXTS.goalsP}</p>
        <div className="onb-chips">
          {GOALS.map((g) => (
            <Chip
              key={g[0]}
              on={P.goals.indexOf(g[0]) >= 0}
              em={<Mark id={g[0]} em={g[1]} />}
              t={g[2]}
              sm={g[3]}
              attr={{ 'data-g': g[0] }}
              onClick={() => upd((p) => ({ ...p, goals: toggleGoal(p.goals, g[0]) }))}
            />
          ))}
        </div>
      </>
    );
  if (id === 'rank')
    return (
      <>
        <H>{ONB_TEXTS.rankH}</H>
        <p className="onb-p">{ONB_TEXTS.rankP}</p>
        <Rank
          key={rankKey}
          goals={P.goals}
          onDone={(order) => {
            upd((p) => ({ ...p, goals: order }));
            setRankKey((k) => k + 1);
          }}
        />
      </>
    );
  if (id === 'body') {
    const set = (k: 'age' | 'height' | 'weight') => (v: number) =>
      upd((p) => ({ ...p, [k]: v, touched: { ...p.touched, [k]: 1 } }));
    return (
      <>
        <H>{ONB_TEXTS.bodyH}</H>
        <p className="onb-p">{ONB_TEXTS.bodyP}</p>
        <div className="onb-card">
          <h4>{head('AGE')}</h4>
          <Slider id="o-age" label="Age" unit=" yrs" range={BODY_RANGES.age} val={P.age} onInput={set('age')} />
        </div>
        <div className="onb-card" style={{ marginTop: '10px' }}>
          <h4>{head('HEIGHT')}</h4>
          <Slider
            id="o-h"
            label="Height"
            unit=" cm"
            range={BODY_RANGES.height}
            val={P.height}
            onInput={set('height')}
          />
        </div>
        <div className="onb-card" style={{ marginTop: '10px' }}>
          <h4>{head('WEIGHT')}</h4>
          <Slider
            id="o-w"
            label="Weight"
            unit=" kg"
            range={BODY_RANGES.weight}
            val={P.weight}
            onInput={set('weight')}
          />
        </div>
      </>
    );
  }
  if (id === 'activity')
    return (
      <>
        <H>{ONB_TEXTS.activityH}</H>
        <p className="onb-p">{ONB_TEXTS.activityP}</p>
        <div className="onb-chips">
          {ACTIVITY.map((a) => (
            <Chip
              key={a[0]}
              on={P.activity === a[0]}
              em={<Mark id={a[0]} em={a[1]} />}
              t={a[2]}
              sm={a[3]}
              attr={{ 'data-a': a[0] }}
              onClick={() => upd((p) => ({ ...p, activity: a[0] }))}
            />
          ))}
        </div>
      </>
    );
  if (id === 'rhythm') {
    const row = (l: string, k: 'wake' | 'breakfast' | 'lunch' | 'dinner' | 'bed') => (
      <>
        <label className="onb-time">
          <span>{l}</span>
          <input
            type="time"
            data-k={k}
            defaultValue={P[k]}
            aria-invalid={badTime === k || undefined}
            onChange={(e) => {
              const v = e.target.value;
              setBadTime(v ? '' : k);
              if (v) upd((p) => ({ ...p, [k]: v }));
            }}
          />
        </label>
        {badTime === k ? (
          <p className="onb-err" role="alert">
            Set a time. Still {P[k]}.
          </p>
        ) : null}
      </>
    );
    return (
      <>
        <H>{ONB_TEXTS.rhythmH}</H>
        <p className="onb-p">{ONB_TEXTS.rhythmP}</p>
        <div className="onb-times">
          {row('Wake up', 'wake')}
          {row('Breakfast', 'breakfast')}
          {row('Lunch', 'lunch')}
          {row('Dinner', 'dinner')}
          {row('Bedtime', 'bed')}
        </div>
      </>
    );
  }
  if (id === 'extra')
    return (
      <>
        <H>{ONB_TEXTS.extraH}</H>
        <p className="onb-p">{aiOn() ? ONB_TEXTS.extraAi : ONB_TEXTS.extraNoAi}</p>
        <textarea
          className="onb-ta"
          id="o-extra"
          maxLength={EXTRA_MAX}
          placeholder={ONB_TEXTS.extraPh}
          defaultValue={P.extra}
          onInput={(e) => {
            const v = (e.target as HTMLTextAreaElement).value.trim();
            upd((p) => ({ ...p, extra: v }));
          }}
        ></textarea>
      </>
    );
  // plan
  const v = planView(P, store.settings);
  const show = planShown(P, store.settings);
  const cats = planCats(
    categoryState(store.settings).categories,
    keepsCats(P, store.settings) ? { goals: P.goals } : P,
  );
  return (
    <>
      <H>{v.title}</H>
      <p className="onb-p">{ONB_TEXTS.planP}</p>
      <div className="onb-plan">
        <div className="onb-card">
          <h4>{head('DAILY WATER GOAL')}</h4>
          <div className="onb-row">
            <span>{v.waterNote}</span>
            <span className="stepper">
              <button
                type="button"
                id="p-wm"
                aria-label="Less"
                onClick={() => upd((p) => ({ ...p, water: planWater(planView(p, store.settings).water - 250) }))}
              >
                -
              </button>
              <output id="p-wv">{v.water}</output>
              <button
                type="button"
                id="p-wp"
                aria-label="More"
                onClick={() => upd((p) => ({ ...p, water: planWater(planView(p, store.settings).water + 250) }))}
              >
                +
              </button>
            </span>
          </div>
        </div>
        <div className="onb-card">
          <h4>{head(v.catsHead)}</h4>
          {cats.map((c) => (
            <div className="onb-row" key={c.id}>
              <span>{c.name}</span>
              {c.id === 'water' ? (
                <span className="cat-tag">always on</span>
              ) : (
                <label className="switch">
                  <input
                    type="checkbox"
                    data-c={c.id}
                    defaultChecked={P.show?.[c.id] ?? !!show[c.id]}
                    onChange={(e) => {
                      const on = e.target.checked;
                      upd((p) => ({ ...p, show: { ...(p.show || {}), [c.id]: on } }));
                    }}
                  />
                  <span></span>
                </label>
              )}
            </div>
          ))}
          {P.aiCats.length ? (
            <>
              <h4 style={{ marginTop: '10px' }}>{head('SUGGESTED FOR YOU')}</h4>
              {P.aiCats.map((c, i) => (
                <div className="onb-row" key={i + '|' + c.name}>
                  <span>{c.name}</span>
                  <label className="switch">
                    <input
                      type="checkbox"
                      data-ai={i}
                      defaultChecked={!c.off}
                      onChange={(e) => {
                        const off = !e.target.checked;
                        upd((p) => ({ ...p, aiCats: p.aiCats.map((x, j) => (j === i ? { ...x, off } : x)) }));
                      }}
                    />
                    <span></span>
                  </label>
                </div>
              ))}
            </>
          ) : null}
        </div>
        <div className="onb-card">
          <h4>{head('MEALS')}</h4>
          <div className="onb-row">
            <span>{'Breakfast ' + P.breakfast}</span>
            <span>{'Lunch ' + P.lunch}</span>
            <span>{'Dinner ' + P.dinner}</span>
          </div>
        </div>
      </div>
      <p className="onb-note">{ONB_TEXTS.planNote}</p>
    </>
  );
}

function Flow({ onClose }: { onClose: (status: 'done' | 'skipped', s?: Settings) => void }) {
  const [, setDraft, clearDraft] = useDraft(NAME);
  const [saved] = useState(savedRun);
  // live-ok: the answers being filled in
  const [P, setP] = useState<OnbAnswers>(() => ({ ...onbDefaults(store.settings), ...saved.P }));
  const [step, setStep] = useState(() => Math.max(0, Math.min(Number(saved.step) || 0, liveSteps(P.goals).length - 1)));
  const [start] = useState(() => ({ P, step }));
  useEffect(() => {
    if (P !== start.P || step !== start.step) setDraft(JSON.stringify({ P, step }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [P, step]);
  const [busy, setBusy] = useState(false);
  /** Every old `draw()` restarts the body animation and scrolls it to the top. */
  const [drawn, setDrawn] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  useLayoutEffect(() => {
    const b = bodyRef.current;
    if (!b) return;
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
    b.scrollTop = 0;
  }, [drawn]);

  const list = liveSteps(P.goals);
  const id = list[step];
  const btn = onbButtons(step, id);
  /** Counts step changes, so an AI answer that comes after Back or Skip is dropped. */
  const moves = useRef(0);
  const go = (n: number) => {
    moves.current++;
    setBusy(false);
    setStep(n);
    setDrawn((d) => d + 1);
  };
  const upd: Upd = (f) => setP(f);

  const next = async () => {
    if (id === 'plan') {
      clearDraft();
      onClose('done', finishOnboarding(store.settings, P, store.data, Math.random));
      return;
    }
    let cur = P;
    if (id === 'extra') {
      // old askAi
      cur = clearAiPlan(cur);
      if (aiOn()) {
        setBusy(true);
        const at = moves.current;
        const raw = await aiClient.generate(aiPlanRequest(cur), AI_PLAN_TIMEOUT_MS);
        if (!alive.current || moves.current !== at) return;
        cur = withAiPlan(cur, raw);
        // nothing new is suggested on a redo with the same answers, nor what they already have
        cur.aiCats = keepsCats(cur, store.settings) ? [] : newAiCats(cur.aiCats, store.settings);
      }
    }
    const r = onbNext(cur, step);
    setP(r.P);
    go(r.step);
  };

  return (
    <>
      <div className="onb-top" data-step={id}>
        <div className="onb-dots" id="onb-dots">
          {onbDots(list.length, step).map((c, i) => (
            <i key={i} className={c}></i>
          ))}
        </div>
        <span className="onb-count">
          Step {step + 1} of {list.length}
        </span>
        <button
          className="onb-link"
          id="onb-skipall"
          hidden={!btn.skipAll}
          onClick={() => {
            clearDraft();
            onClose('skipped');
          }}
        >
          Skip for now
        </button>
      </div>
      {inWorlds() && <WorldBand screen="welcome" title={<h1 className="onb-h">{stepTitle(id, P)}</h1>} />}
      <div className="onb-body" id="onb-body" ref={bodyRef}>
        {busy ? (
          <div className="onb-spin">{inWorlds() ? ONB_TEXTS.building.replace('…', '') : ONB_TEXTS.building}</div>
        ) : (
          <StepView key={id + ':' + drawn} id={id} P={P} upd={upd} />
        )}
      </div>
      <div className="onb-foot">
        <button className="onb-link" id="onb-back" hidden={!btn.back} onClick={() => go(onbBack(step))}>
          Back
        </button>
        <button className="onb-link" id="onb-skip" hidden={!btn.skip} onClick={() => go(onbSkip(P.goals, step))}>
          Skip
        </button>
        <button className="onb-primary" id="onb-next" disabled={busy} onClick={() => void next()}>
          {btn.next}
        </button>
      </div>
    </>
  );
}

let firstRunQueued = false;

/** The old first-run check (run once after sign-in): open for a brand new person, else mark 'existing'. */
export function firstRunCheck() {
  const r = firstRun(store.settings, store.data);
  if (r === 'skip') return;
  if (r === 'existing') {
    patchSettings({ onboarded: 'existing' });
    return;
  }
  ui.open(NAME, true);
}

/**
 * Runs `fn` once this phone has really taken the cloud's copy (KEYS.sync is written only after a successful first
 * sync). Signed in is not enough: on a slow network the app opens before the data has arrived.
 */
function afterFirstSync(fn: () => void) {
  if (lsGet(KEYS.sync)) return fn();
  const off = cloud.subscribe(() => {
    if (!lsGet(KEYS.sync)) return;
    off();
    setTimeout(fn);
  });
}

export function OnboardingLayer() {
  const { open } = useSheet(NAME);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);
  // first run: only for a brand new person with nothing logged, once signed in
  useEffect(() => {
    if (firstRunQueued) return;
    firstRunQueued = true;
    cloud.whenAuthed(() => afterFirstSync(firstRunCheck));
  }, []);
  /** Old `close(status)`: hide, save the status (and the answers on finish), redraw the app. */
  const close = (status: 'done' | 'skipped', s?: Settings) => {
    setSettings({ ...(s || store.settings), onboarded: status });
    ui.close(NAME);
    toast(status === 'done' ? ONB_TEXTS.ready : 'Set up later in Settings > My plan');
  };
  return (
    <div id="onb" className="onb" hidden={!open}>
      {/* mounted on open: a fresh questionnaire every time (old `open`: P = defaults(), step = 0) */}
      {open ? <Flow onClose={close} /> : null}
    </div>
  );
}
