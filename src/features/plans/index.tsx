// Plans sheet ('plans', old #plan-modal). Markup: old index.html ~2077-2083 (static) and `card` / `draw`
// (~8344-8375); clicks and the add-step form: the plans document handlers (~8384-8421); "Plan with AI" /
// "Adjust with AI" = `inChat` (~8383). Logic: src/lib/plans. Argument: true (list) or a plan id (detail),
// like the old `window.__planOpen(id)`.
import { useEffect, useRef, useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  activePlans,
  addStep,
  adjustPrompt,
  createPlan,
  deletePlan,
  deleteStep,
  DELETE_ARM_MS,
  planCardLine,
  planNice,
  progress,
  stepDone,
  stepToTodo,
  todoOf,
  toggleStep,
  type PlanItem,
  type PlanTodo,
} from '../../lib/plans/plans';
import { vibrateIf } from '../../lib/settings/settings';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Plan } from '../../lib/storage/types';
import { todoAdd } from '../todos';

const NAME = 'plans';

function buzz(p: number | number[]) {
  try {
    const vib = typeof navigator !== 'undefined' && navigator.vibrate ? navigator.vibrate.bind(navigator) : null;
    vibrateIf(lsGet(KEYS.haptics), vib, p);
  } catch {
    /* ignore */
  }
}

const Tick = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const Plus = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h14M12 5v14" />
  </svg>
);
const EmptyIcon = () => (
  <svg
    viewBox="0 0 24 24"
    width="28"
    height="28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="6" cy="18" r="2.5" />
    <circle cx="18" cy="6" r="2.5" />
    <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
  </svg>
);

const plansOf = (): PlanItem[] => (Array.isArray(store.settings.plans) ? (store.settings.plans as PlanItem[]) : []);
const todosOf = (): PlanTodo[] | undefined => store.settings.todos as PlanTodo[] | undefined;
/** A copy to change (the old code changed SETTINGS.plans in place, then saveSettings). */
const copyPlans = (): PlanItem[] => plansOf().map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s })) }));
function savePlans(plans: PlanItem[]) {
  store.settings.plans = plans as Plan[];
  store.saveSettings();
}

/** Old `inChat(text)`: close Plans, open the AI page in plan mode, with the text in the box. */
function inChat(text: string) {
  ui.close(NAME);
  ui.open('ai', text ? { plan: true, text } : { plan: true });
}

function Card({ p, onOpen }: { p: PlanItem; onOpen: () => void }) {
  const g = progress(p, todosOf());
  return (
    <button type="button" className="pl-card" data-plan={p.id} onClick={onOpen}>
      <b>{p.title}</b>
      {p.why ? <span>{p.why}</span> : null}
      <div className="pl-bar">
        <i style={{ width: g.pct + '%' }}></i>
      </div>
      <small>{planCardLine(p, todosOf())}</small>
    </button>
  );
}

function PlansBody({ startId }: { startId: string }) {
  useStore();
  const [view, setView] = useState<'list' | 'detail'>(startId ? 'detail' : 'list');
  const [id, setId] = useState(startId);
  const [form, setForm] = useState(false);
  const [sure, setSure] = useState('');
  const sureT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const stepRef = useRef<HTMLInputElement>(null);
  const focusTitle = useRef(false);

  useEffect(
    () => () => {
      if (sureT.current) clearTimeout(sureT.current);
    },
    [],
  );
  useEffect(() => {
    if (focusTitle.current && titleRef.current) titleRef.current.focus();
    focusTitle.current = false;
  });

  const all = plansOf();
  const todos = todosOf();
  const p = view === 'detail' ? all.filter((x) => x.id === id)[0] : undefined;

  const openPlan = (pid: string) => {
    setView(pid ? 'detail' : 'list');
    setId(pid);
    setForm(false);
    setSure('');
  };

  /** Run a change on a copy of the open plan and save. */
  const change = (fn: (plan: PlanItem) => void) => {
    const plans = copyPlans();
    const plan = plans.filter((x) => x.id === id)[0];
    if (!plan) return;
    fn(plan);
    savePlans(plans);
  };

  const head = (
    <div className="chat-head">
      <h2 className="sheet-title" id="pl-title">
        {p ? 'Plan' : 'Plans'}
      </h2>
      <div className="chat-head-btns">
        <button
          id="pl-back"
          type="button"
          hidden={!p}
          onClick={() => {
            setView('list');
            setSure('');
          }}
        >
          Back
        </button>
        <button id="pl-close" type="button" onClick={() => ui.close(NAME)}>
          Done
        </button>
      </div>
    </div>
  );

  if (p) {
    const g = progress(p, todos);
    return (
      <>
        {head}
        <div id="pl-body" className="lb-body">
          <div className="lb-card">
            <h3 style={{ margin: '0 0 4px' }}>{p.title}</h3>
            {p.why ? <p className="pl-why">{p.why}</p> : null}
            <div className="pl-bar">
              <i style={{ width: g.pct + '%' }}></i>
            </div>
            <p className="pl-why" style={{ marginTop: '8px' }}>
              {g.d + ' of ' + g.n + ' steps done' + (p.due ? ' · goal ' + planNice(p.due) : '')}
            </p>
          </div>
          {p.how ? (
            <div className="pl-how">
              <b>How to achieve it</b>
              {p.how}
            </div>
          ) : null}
          <ul className="pl-steps">
            {p.steps.map((st) => {
              const done = stepDone(st, todos);
              const t = todoOf(st, todos);
              return (
                <li className={'pl-step' + (done ? ' done' : '')} data-sid={st.id} key={st.id}>
                  <button
                    type="button"
                    className="pl-chk"
                    data-act="tog"
                    aria-label={done ? 'Mark not done' : 'Mark done'}
                    onClick={() =>
                      change((plan) => {
                        const r = toggleStep(plan, st.id, todosOf(), new Date());
                        if (r.toast) {
                          toast(r.toast);
                          buzz([20, 40, 20]);
                        }
                      })
                    }
                  >
                    <i>
                      <Tick />
                    </i>
                  </button>
                  <span className="pl-tx">
                    {st.text}
                    {st.due ? <small>{planNice(st.due)}</small> : null}
                  </span>
                  {done ? null : st.todoId && t ? (
                    <span className="pl-in">In to-dos</span>
                  ) : (
                    <button
                      type="button"
                      className="pl-mini"
                      data-act="todo"
                      onClick={() => {
                        const plans = copyPlans();
                        const plan = plans.filter((x) => x.id === id)[0];
                        const s2 = plan && plan.steps.filter((x) => x.id === st.id)[0];
                        if (!s2) return;
                        const r = stepToTodo(s2, new Date(), (a, b, c, d) => todoAdd(a, b, c, d));
                        if (!r) return;
                        savePlans(plans);
                        toast(r.toast);
                      }}
                    >
                      To-do
                    </button>
                  )}
                  <button
                    type="button"
                    className="pl-mini"
                    data-act="del"
                    aria-label="Remove step"
                    style={{ width: '40px', padding: 0 }}
                    onClick={() => change((plan) => deleteStep(plan, st.id))}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="pl-addrow"
            id="pl-addstep"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const v = stepRef.current ? stepRef.current.value : '';
              if (!v.trim()) return;
              change((plan) => {
                addStep(plan, v);
              });
              if (stepRef.current) {
                stepRef.current.value = '';
                stepRef.current.focus();
              }
            }}
          >
            <input
              id="pl-newstep"
              ref={stepRef}
              className="lb-field"
              maxLength={100}
              placeholder="Add a step"
              enterKeyHint="done"
            />
            <button type="submit" aria-label="Add step">
              <Plus />
            </button>
          </form>
          <div className="lb-pair">
            <button
              className="lb-btn ghost row"
              data-act="adjust"
              type="button"
              onClick={() => inChat(adjustPrompt(p))}
            >
              Adjust with AI
            </button>
            <button
              className="lb-btn danger row"
              data-act="delplan"
              type="button"
              onClick={() => {
                if (sure !== 'plan') {
                  setSure('plan');
                  if (sureT.current) clearTimeout(sureT.current);
                  sureT.current = setTimeout(() => setSure((s) => (s === 'plan' ? '' : s)), DELETE_ARM_MS);
                  return;
                }
                const r = deletePlan(plansOf(), p.id);
                savePlans(r.plans);
                setView('list');
                setSure('');
                toast(r.toast);
              }}
            >
              {sure === 'plan' ? 'Tap again' : 'Delete plan'}
            </button>
          </div>
        </div>
      </>
    );
  }

  const act = activePlans(all);
  const done = all.filter((x) => x.doneAt);
  const toggleForm = () => {
    focusTitle.current = !form;
    setForm(!form);
  };
  return (
    <>
      {head}
      <div id="pl-body" className="lb-body">
        {!act.length && !done.length && !form ? (
          <div className="pl-empty">
            <div className="pl-empty-ic" aria-hidden="true">
              <EmptyIcon />
            </div>
            <h3>No plans yet</h3>
            <p>Pick one big goal, like gaining weight or finishing a course. The AI breaks it into small steps.</p>
            <button className="lb-btn" data-act="ai" type="button" onClick={() => inChat('')}>
              Start with AI
            </button>
            <button className="pl-link" data-act="mine" type="button" onClick={toggleForm}>
              or write it myself
            </button>
          </div>
        ) : (
          <>
            <div className="lb-pair" style={{ margin: '0 0 12px' }}>
              <button className="lb-btn row" data-act="ai" type="button" onClick={() => inChat('')}>
                Plan with AI
              </button>
              <button className="lb-btn ghost row" data-act="mine" type="button" onClick={toggleForm}>
                Write my own
              </button>
            </div>
            {form ? (
              <div className="lb-card">
                <label className="field-label" htmlFor="pl-t">
                  Goal
                </label>
                <input
                  id="pl-t"
                  ref={titleRef}
                  className="lb-field"
                  maxLength={60}
                  placeholder="For example: Gain 3 kg"
                />
                <label className="field-label" htmlFor="pl-d">
                  Goal date (optional)
                </label>
                <input id="pl-d" ref={dateRef} className="lb-field" type="date" />
                <button
                  className="lb-btn"
                  data-act="create"
                  type="button"
                  onClick={() => {
                    const r = createPlan(
                      plansOf(),
                      titleRef.current ? titleRef.current.value : '',
                      dateRef.current ? dateRef.current.value : '',
                      new Date(),
                    );
                    if (!r.ok) {
                      toast(r.toast);
                      return;
                    }
                    savePlans(r.plans);
                    openPlan(r.plan.id);
                  }}
                >
                  Create plan
                </button>
              </div>
            ) : null}
            {act.map((x) => (
              <Card key={x.id} p={x} onOpen={() => openPlan(x.id)} />
            ))}
            {done.length ? (
              <>
                <h4 style={{ margin: '14px 2px 8px', fontSize: '13px', color: 'var(--moss)' }}>Done</h4>
                {done.map((x) => (
                  <Card key={x.id} p={x} onOpen={() => openPlan(x.id)} />
                ))}
              </>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}

export function PlansLayer() {
  const { arg } = useSheet<unknown>(NAME);
  const startId = typeof arg === 'string' ? arg : '';
  return (
    <Overlay name={NAME} id="plan-modal" label="Plans" sheetClass="lb-sheet">
      <PlansBody key={startId} startId={startId} />
    </Overlay>
  );
}
