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
import { todoAdd } from '../todos/model';
import { Button, Card, EmptyState, Icon, haptic, showToast } from '../../components/kit';
import { StateView } from '../states/StateView';
import { useDraft } from '../states/draft';
import { getTodayKey } from '../../lib/time/day';
import './plans.css';
import { useWorldId } from '../more/look';
import { PlaceNote, SheetScene } from '../more/SheetScene';
import './plans.worlds.css';
import { patchSettings } from '../../app/actions';

const NAME = 'plans';

function buzz(p: number | number[]) {
  try {
    const vib = typeof navigator !== 'undefined' && navigator.vibrate ? navigator.vibrate.bind(navigator) : null;
    vibrateIf(lsGet(KEYS.haptics), vib, p);
  } catch {
    /* ignore */
  }
}

const plansOf = (): PlanItem[] => (Array.isArray(store.settings.plans) ? (store.settings.plans as PlanItem[]) : []);
const todosOf = (): PlanTodo[] | undefined => store.settings.todos as PlanTodo[] | undefined;
/** A copy to change (the old code changed SETTINGS.plans in place, then saveSettings). */
const copyPlans = (): PlanItem[] => plansOf().map((p) => ({ ...p, steps: p.steps.map((s) => ({ ...s })) }));
function savePlans(plans: PlanItem[]) {
  patchSettings({ plans: plans as Plan[] });
}

/** Put a deleted plan back where it was. */
function restorePlan(plan: PlanItem, at: number) {
  const plans = copyPlans();
  if (plans.some((x) => x.id === plan.id)) return;
  plans.splice(at, 0, plan);
  savePlans(plans);
}

/** Delete one step, with Undo. A second tap finds nothing and does nothing. */
function removeStep(planId: string, stepId: string) {
  const plans = copyPlans();
  const plan = plans.find((x) => x.id === planId);
  const at = plan ? plan.steps.findIndex((x) => x.id === stepId) : -1;
  if (!plan || at < 0) return;
  const step = plan.steps[at];
  deleteStep(plan, stepId);
  savePlans(plans);
  showToast('Step removed', {
    action: 'Undo',
    onAction: () => {
      const now = copyPlans();
      const back = now.find((x) => x.id === planId);
      if (!back || back.steps.some((x) => x.id === stepId)) return;
      back.steps.splice(at, 0, step);
      // doneAt is not put back: ticks made since the delete stay as they are
      savePlans(now);
    },
  });
}

/** Old `inChat(text)`: close Plans, open the AI page in plan mode, with the text in the box. */
function inChat(text: string) {
  ui.close(NAME);
  ui.open('ai', text ? { plan: true, text } : { plan: true });
}

function PlanCard({ p, onOpen }: { p: PlanItem; onOpen: () => void }) {
  const g = progress(p, todosOf());
  return (
    <button
      type="button"
      className="pl-card"
      data-plan={p.id}
      onClick={() => {
        haptic('tap');
        onOpen();
      }}
    >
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
  const world = useWorldId();
  const [view, setView] = useState<'list' | 'detail'>(startId ? 'detail' : 'list');
  const [id, setId] = useState(startId);
  const [form, setForm] = useState(false);
  const [sure, setSure] = useState('');
  const sureT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const stepRef = useRef<HTMLInputElement>(null);
  const [draftTitle, setDraftTitle, clearTitle] = useDraft('plan-title');
  const [draftDate, setDraftDate, clearDate] = useDraft('plan-date');
  const [titleErr, setTitleErr] = useState('');
  const [dateErr, setDateErr] = useState('');
  const [stepErr, setStepErr] = useState('');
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
    setStepErr('');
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
    <div className="r5-head">
      <h2 className="ds-h2 sheet-title" id="pl-title">
        {p ? 'Plan' : 'Plans'}
      </h2>
      <div className="r5-head-btns">
        <Button
          variant="ghost"
          id="pl-back"
          hidden={!p}
          onClick={() => {
            setView('list');
            setSure('');
            setStepErr('');
          }}
        >
          Back
        </Button>
        <Button variant="ghost" id="pl-close" onClick={() => ui.close(NAME)}>
          Done
        </Button>
      </div>
    </div>
  );

  if (p) {
    const g = progress(p, todos);
    return (
      <>
        {head}
        <div id="pl-body" className="lb-body">
          <Card className="r5-card">
            <h3 className="ds-h3">{p.title}</h3>
            {p.why ? <p className="pl-why">{p.why}</p> : null}
            <div className="pl-bar" aria-hidden="true">
              <i style={{ width: g.pct + '%' }}></i>
            </div>
            <p className="pl-why">{g.d + ' of ' + g.n + ' steps done' + (p.due ? ' · goal ' + planNice(p.due) : '')}</p>
            {g.n && g.d === g.n ? (
              <p className="pl-why pl-complete" role="status">
                All steps done. Well done!
              </p>
            ) : null}
          </Card>
          {p.how ? (
            <div className="pl-how">
              <b className="ds-h3">How to achieve it</b>
              {p.how}
            </div>
          ) : null}
          {!p.steps.length ? <StateView kind="empty" title="No steps yet" text="Add your first step below." /> : null}
          <Card className="pl-steps-card" hidden={!p.steps.length}>
            <ul className="pl-steps">
              {p.steps.map((st) => {
                const done = stepDone(st, todos);
                const t = todoOf(st, todos);
                return (
                  <li className={'pl-step' + (done ? ' done' : '')} data-sid={st.id} key={st.id}>
                    <button
                      type="button"
                      className={'ds-tick pl-chk' + (done ? ' is-on' : '')}
                      role="checkbox"
                      aria-checked={done}
                      data-act="tog"
                      aria-label={done ? 'Mark not done' : 'Mark done'}
                      aria-describedby={'pl-st-' + st.id}
                      onClick={() => {
                        haptic(done ? 'tap' : 'success');
                        change((plan) => {
                          const r = toggleStep(plan, st.id, todosOf(), new Date());
                          if (r.toast) {
                            toast(r.toast);
                            buzz([20, 40, 20]);
                          }
                        });
                      }}
                    >
                      <Icon name="check" />
                    </button>
                    <span className="pl-tx" id={'pl-st-' + st.id}>
                      {st.text}
                      {st.due ? <small>{planNice(st.due)}</small> : null}
                    </span>
                    {done ? null : st.todoId && t ? (
                      <span className="pl-in">In to-dos</span>
                    ) : (
                      <Button
                        variant="ghost"
                        className="pl-mini"
                        data-act="todo"
                        aria-describedby={'pl-st-' + st.id}
                        onClick={() => {
                          const plans = copyPlans();
                          const plan = plans.filter((x) => x.id === id)[0];
                          const s2 = plan && plan.steps.filter((x) => x.id === st.id)[0];
                          if (!s2 || todoOf(s2, todosOf())) return;
                          const r = stepToTodo(s2, new Date(), (a, b, c, d) => todoAdd(a, b, c, d));
                          if (!r) return;
                          savePlans(plans);
                          toast(r.toast);
                        }}
                      >
                        To-do
                      </Button>
                    )}
                    <button
                      type="button"
                      className="ds-icon-btn pl-mini"
                      data-act="del"
                      aria-label="Remove step"
                      aria-describedby={'pl-st-' + st.id}
                      onClick={() => {
                        haptic('tap');
                        removeStep(p.id, st.id);
                      }}
                    >
                      <Icon name="x" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
          <form
            className="pl-addrow"
            id="pl-addstep"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const v = stepRef.current ? stepRef.current.value : '';
              if (!v.trim()) {
                setStepErr('Type a step first');
                stepRef.current?.focus();
                return;
              }
              setStepErr('');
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
              className="ds-input"
              maxLength={100}
              placeholder="Add a step"
              aria-label="Add a step"
              aria-invalid={!!stepErr}
              aria-describedby={stepErr ? 'pl-step-err' : undefined}
              enterKeyHint="done"
              onChange={() => setStepErr('')}
            />
            <button
              type="submit"
              className="ds-icon-btn ds-icon-btn--accent"
              aria-label="Add step"
              onClick={() => haptic('tap')}
            >
              <Icon name="plus" />
            </button>
          </form>
          {stepErr ? (
            <p className="pl-err" id="pl-step-err" role="alert">
              {stepErr}
            </p>
          ) : null}
          <div className="lb-pair">
            <Button variant="secondary" block data-act="adjust" onClick={() => inChat(adjustPrompt(p))}>
              Adjust with AI
            </Button>
            <Button
              variant="danger"
              block
              haptic={sure === 'plan' ? 'warn' : 'tap'}
              data-act="delplan"
              onClick={() => {
                if (sure !== 'plan') {
                  setSure('plan');
                  if (sureT.current) clearTimeout(sureT.current);
                  sureT.current = setTimeout(() => setSure((s) => (s === 'plan' ? '' : s)), DELETE_ARM_MS);
                  return;
                }
                const at = plansOf().findIndex((x) => x.id === p.id);
                if (at < 0) return;
                const gone = copyPlans()[at];
                const r = deletePlan(plansOf(), p.id);
                savePlans(r.plans);
                setView('list');
                setSure('');
                showToast(r.toast, { action: 'Undo', onAction: () => restorePlan(gone, at) });
              }}
            >
              {sure === 'plan' ? 'Tap again' : 'Delete plan'}
            </Button>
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
            {world ? (
              <PlaceNote
                place="plans"
                title="No plans yet"
                text="Pick one big goal, like gaining weight or finishing a course. The AI breaks it into small steps."
              >
                <Button variant="primary" block data-act="ai" onClick={() => inChat('')}>
                  Start with AI
                </Button>
              </PlaceNote>
            ) : (
              <EmptyState
                art={<Icon name="target" size="lg" />}
                title="No plans yet"
                text="Pick one big goal, like gaining weight or finishing a course. The AI breaks it into small steps."
                action={
                  <Button variant="primary" block data-act="ai" onClick={() => inChat('')}>
                    Start with AI
                  </Button>
                }
              />
            )}
            <Button variant="ghost" block data-act="mine" onClick={toggleForm}>
              or write it myself
            </Button>
          </div>
        ) : (
          <>
            <div className="lb-pair">
              <Button variant={form ? 'secondary' : 'primary'} block data-act="ai" onClick={() => inChat('')}>
                Plan with AI
              </Button>
              <Button variant="outline" block data-act="mine" onClick={toggleForm}>
                Write my own
              </Button>
            </div>
            {form ? (
              <Card className="r5-card pl-form">
                <label className="ds-field" htmlFor="pl-t">
                  <span className="ds-label">Goal</span>
                  <input
                    id="pl-t"
                    ref={titleRef}
                    className="ds-input"
                    maxLength={60}
                    placeholder="For example: Gain 3 kg"
                    defaultValue={draftTitle}
                    aria-label="Goal"
                    aria-invalid={!!titleErr}
                    aria-describedby={titleErr ? 'pl-t-err' : undefined}
                    onChange={(e) => {
                      setTitleErr('');
                      setDraftTitle(e.target.value);
                    }}
                  />
                  {titleErr ? (
                    <span className="pl-err" id="pl-t-err" role="alert">
                      {titleErr}
                    </span>
                  ) : null}
                </label>
                <label className="ds-field" htmlFor="pl-d">
                  <span className="ds-label">Goal date (optional)</span>
                  <input
                    id="pl-d"
                    ref={dateRef}
                    className="ds-input"
                    type="date"
                    min={getTodayKey(new Date())}
                    defaultValue={draftDate}
                    aria-label="Goal date (optional)"
                    aria-invalid={!!dateErr}
                    aria-describedby={dateErr ? 'pl-d-err' : undefined}
                    onChange={(e) => {
                      setDateErr('');
                      setDraftDate(e.target.value);
                    }}
                  />
                  {dateErr ? (
                    <span className="pl-err" id="pl-d-err" role="alert">
                      {dateErr}
                    </span>
                  ) : null}
                </label>
                <Button
                  variant="primary"
                  block
                  haptic="success"
                  data-act="create"
                  onClick={() => {
                    const due = dateRef.current ? dateRef.current.value : '';
                    const r = createPlan(plansOf(), titleRef.current ? titleRef.current.value : '', due, new Date());
                    if (!r.ok) {
                      setTitleErr('Use at least 2 letters');
                      titleRef.current?.focus();
                      toast(r.toast);
                      return;
                    }
                    if (due && due < getTodayKey(new Date())) {
                      setDateErr('Pick today or later');
                      return;
                    }
                    savePlans(r.plans);
                    clearTitle();
                    clearDate();
                    openPlan(r.plan.id);
                  }}
                >
                  Create plan
                </Button>
              </Card>
            ) : null}
            {act.map((x) => (
              <PlanCard key={x.id} p={x} onOpen={() => openPlan(x.id)} />
            ))}
            {done.length ? (
              <>
                <h4 className="pl-done-h">Done</h4>
                {done.map((x) => (
                  <PlanCard key={x.id} p={x} onOpen={() => openPlan(x.id)} />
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
    <Overlay name={NAME} id="plan-modal" label="Plans" sheetClass="lb-sheet r5-sheet">
      <SheetScene place="plans" />
      <PlansBody key={startId} startId={startId} />
    </Overlay>
  );
}
