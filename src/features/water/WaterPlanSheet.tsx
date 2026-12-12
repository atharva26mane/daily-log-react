// Water plan v1 sheet (#wp-modal): the plan view ("Water plan") and the setup view ("Your water plan"),
// with "Personalize with AI". Port of old index.html 9383-9620 (open, planHtml, setupHtml, aiHtml, askAi,
// saveSetup, logUrine, logWater, the click/change handlers).
import { Fragment, useEffect, useRef, useState } from 'react';
import { schedSoon } from '../../app/native';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { isNative } from '../../lib/native/platform';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { wpIsOn, zones } from '../../lib/waterPlan/v1/diary';
import {
  ACT_DURS,
  actDurLabel,
  addAct,
  AI_SCHEMA,
  AI_USE_TOAST,
  aiChangeRows,
  aiPrompt,
  alertsOk as alertsOkOf,
  applyAiChanges,
  diaryText,
  draft,
  draftGut,
  learnHints,
  parseAiPlan,
  previewEach,
  previewText,
  saveSetup,
  stepGoal,
  turnOff,
  urineEntry,
  type AiOut,
  type WpDraft,
} from '../../lib/waterPlan/v1/setup';
import { fmtMl, GAPS, hm, MEALS, TIME_RE } from '../../lib/waterPlan/v1/util';
import { earlierLabel, planSheet, PLAN_FINE_PRINT } from '../../lib/waterPlan/v1/views';
import { aiClient, aiOn } from '../ai/world';
import { addEntries, logWater, saveSettingsWith } from './actions';
import { IcAct, IcBusy, IcFork } from './icons';
import { v1TodayAny } from './model';
import { WC } from './palette.svg';
import { useTick } from './state';
import { Chip, Strip } from './WpViews';

type View = 'plan' | 'setup';

function alertsOk(): boolean {
  let granted = false;
  try {
    granted = 'Notification' in window && Notification.permission === 'granted';
  } catch {
    granted = false;
  }
  return alertsOkOf(lsGet(KEYS.push), isNative(), granted);
}

function scrollTop() {
  const sh = document.querySelector<HTMLElement>('#wp-modal .sheet');
  if (sh) sh.scrollTop = 0;
}

export function WaterPlanSheet() {
  const { arg } = useSheet<View | true>('water-plan');
  return (
    <Overlay name="water-plan" id="wp-modal" label="Water plan" sheetClass="settings-sheet">
      <PlanBody key={String(arg)} start={arg === 'setup' || arg === 'plan' ? arg : null} />
    </Overlay>
  );
}

function Seg<T extends string | number>({
  name,
  opts,
  cur,
  set,
}: {
  name: string;
  opts: readonly (readonly [T, string])[];
  cur: T;
  set: (v: T) => void;
}) {
  return (
    <div className={'seg wp-seg n' + opts.length} data-seg={name}>
      {opts.map((o) => (
        <button
          key={String(o[0])}
          type="button"
          data-v={o[0]}
          className={String(o[0]) === String(cur) ? 'on' : ''}
          onClick={() => set(o[0])}
        >
          {o[1]}
        </button>
      ))}
    </div>
  );
}

function PlanBody({ start }: { start: View | null }) {
  useStore();
  useTick(30000);
  const todayKey = getTodayKey();
  const [view, setView] = useState<View>(() => start || (wpIsOn(store.settings) ? 'plan' : 'setup'));
  const [D, setD] = useState<WpDraft>(() => draft(store.settings, todayKey));
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [showPast, setShowPast] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOut, setAiOut] = useState<AiOut | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    scrollTop();
  }, [view]);

  const close = () => ui.close('water-plan');
  const toSetup = () => {
    setD(draft(store.settings, getTodayKey()));
    setRaw({});
    setAiOut(null);
    setView('setup');
    scrollTop();
  };

  async function askAi(d: WpDraft) {
    if (aiBusy) return;
    setAiBusy(true);
    setAiOut(null);
    const k = getTodayKey();
    let r: string | null = null;
    try {
      r = await aiClient.generate(
        {
          contents: [{ parts: [{ text: aiPrompt(d, store.settings, diaryText(store.data, k)) }] }],
          generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: AI_SCHEMA },
        },
        30000,
      );
    } catch {
      r = null;
    }
    if (!alive.current) return;
    setAiBusy(false);
    setAiOut(parseAiPlan(r, !aiOn()));
  }

  function save(): boolean {
    const r = saveSetup(store.settings, D, getTodayKey(), alertsOk());
    if (!r.ok) {
      toast(r.toast);
      return false;
    }
    saveSettingsWith(r.settings);
    schedSoon();
    setView('plan');
    scrollTop();
    toast(r.toast);
    return true;
  }

  if (view === 'plan') {
    const T = v1TodayAny(new Date());
    if (!T) return <div id="wp-body"></div>;
    const Z = zones(store.data, store.settings, todayKey);
    const S = planSheet(T, Z);
    const n = S.next;
    let zoneHead = '';
    let zoneText = '';
    if (S.zone) {
      const i = S.zone.indexOf(': ');
      zoneHead = S.zone.slice(0, i);
      zoneText = S.zone.slice(i + 2);
    }
    return (
      <div id="wp-body">
        <div className="chat-head">
          <h2 className="sheet-title">Water plan</h2>
          <div className="chat-head-btns">
            <button type="button" data-wp="edit" onClick={toSetup}>
              Edit
            </button>
            <button type="button" data-wp="close" onClick={close}>
              Done
            </button>
          </div>
        </div>
        <div className="wp-sum">
          <div className="wp-sum-top">
            <div className="wp-sum-n">
              <b>{fmtMl(T.drunk)}</b> of {fmtMl(T.p.goal)} ml
            </div>
            <Chip L={T.L} />
          </div>
          <p className="wp-sum-p">{S.para}</p>
          <Strip T={T} big />
        </div>
        {n.kind === 'drink' ? (
          <div className={'wp-next' + (n.due ? ' due' : '')}>
            <div className="wp-next-l">
              <span className="wp-k">{n.k}</span>
              <b className="wp-big">{n.ml} ml</b>
              <span className="wp-sips">{n.sip}</span>
            </div>
            <button
              type="button"
              className="lb-btn wp-log"
              data-wp="log"
              data-ml={n.ml}
              onClick={(e) => logWater(n.ml, e.currentTarget)}
            >
              Drank it
            </button>
            {n.why ? <p className="wp-why">{n.why}</p> : null}
          </div>
        ) : (
          <div className="wp-next">
            <b className="wp-big">{n.big}</b>
            <p>{n.text}</p>
          </div>
        )}
        {S.warn ? <p className="wp-warn">{S.warn}</p> : null}
        <div className="wp-urine">
          <div className="wp-u-head">
            <b>Urine colour</b>
            <span>{S.urine.last}</span>
          </div>
          <div className="wp-u-chips">
            {(
              [
                ['clear', WC.uClear, 'Clear'],
                ['pale', WC.uPale, 'Pale yellow'],
                ['dark', WC.uDark, 'Dark yellow'],
              ] as const
            ).map((u) => (
              <button
                key={u[0]}
                type="button"
                data-u={u[0]}
                onClick={() => {
                  const r = urineEntry(u[0], new Date());
                  addEntries(getTodayKey(), [r.entry]);
                  toast(r.toast);
                  schedSoon();
                }}
              >
                <i style={{ background: u[1] }}></i>
                {u[2]}
              </button>
            ))}
          </div>
          <p className="set-note">{S.urine.note}</p>
        </div>
        {S.zone ? (
          <div className="wp-zone">
            <b>{zoneHead}</b>
            <p>{zoneText}</p>
          </div>
        ) : null}
        {S.tips.map((t, i) => (
          <p key={i} className="wp-tip">
            {t}
          </p>
        ))}
        <div className={'wp-list' + (showPast ? ' all' : '')}>
          {S.pastN ? (
            <button type="button" className="wp-earlier" data-wp="past" onClick={() => setShowPast(!showPast)}>
              {earlierLabel(S.pastN, showPast)}
            </button>
          ) : null}
          {S.rows.map((r, i) => {
            const head = r.head ? <div className={'wp-part' + (r.past ? ' past' : '')}>{r.head}</div> : null;
            const cls = r.past ? ' past' : '';
            const time = <span className="wp-time">{hm(r.at)}</span>;
            let row;
            if (r.type === 'meal')
              row = (
                <div className={'wp-r meal' + cls}>
                  {time}
                  <span className="wp-dot">
                    <IcFork />
                  </span>
                  <span className="wp-c">
                    <b>{r.name}</b>
                    <small>{r.sub}</small>
                  </span>
                </div>
              );
            else if (r.type === 'act')
              row = (
                <div className={'wp-r act' + cls}>
                  {time}
                  <span className="wp-dot">{r.busy ? <IcBusy /> : <IcAct />}</span>
                  <span className="wp-c">
                    <b>{r.name}</b>
                    <small>{r.sub}</small>
                  </span>
                </div>
              );
            else
              row = (
                <div className={'wp-r' + cls + (r.next ? ' nx' : '') + (r.done ? ' dn' : '') + (r.key ? ' key' : '')}>
                  {time}
                  <span className="wp-dot">
                    <i></i>
                  </span>
                  <span className="wp-c">
                    <b>{r.title}</b>
                    <small>{r.sub}</small>
                  </span>
                  {r.state === 'Done' ? (
                    <span className="wp-st ok">Done</span>
                  ) : r.state === 'Now' || r.state === 'Next' ? (
                    <span className="wp-st nx">{r.state}</span>
                  ) : r.state ? (
                    <span className="wp-st">{r.state}</span>
                  ) : null}
                </div>
              );
            return (
              <Fragment key={i}>
                {head}
                {row}
              </Fragment>
            );
          })}
        </div>
        <button type="button" className="lb-btn wp-sec" data-wp="edit" onClick={toSetup}>
          Change my timings
        </button>
        <button
          type="button"
          className="lb-btn wp-sec"
          data-wp="ai"
          onClick={() => {
            const d = draft(store.settings, getTodayKey());
            setD(d);
            setRaw({});
            setView('setup');
            void askAi(d);
          }}
        >
          Personalize with AI
        </button>
        <p className="set-note wp-fine">{PLAN_FINE_PRINT}</p>
      </div>
    );
  }

  // ---------- setup ----------
  const on = wpIsOn(store.settings);
  const pv = previewEach(D, draftGut(store.data, store.settings, todayKey));
  const hints = learnHints(store.data, store.settings, todayKey, D);
  const ok = alertsOk();
  const timeInput = (f: 'wake' | 'bed' | 'breakfast' | 'lunch' | 'dinner') => (
    <input
      className="set-input wp-time"
      type="time"
      data-f={f}
      value={raw[f] ?? D[f]}
      onChange={(e) => {
        const v = e.target.value;
        setRaw({ ...raw, [f]: v });
        if (TIME_RE.test(v)) setD({ ...D, [f]: v });
      }}
    />
  );
  const setField = (patch: Partial<WpDraft>) => setD({ ...D, ...patch });
  const ch = aiOut && 'ch' in aiOut ? aiChangeRows(D, aiOut.ch) : [];
  return (
    <div id="wp-body">
      <div className="chat-head">
        <h2 className="sheet-title">Your water plan</h2>
        <div className="chat-head-btns">
          <button type="button" data-wp={on ? 'back' : 'close'} onClick={() => (on ? setView('plan') : close())}>
            Cancel
          </button>
        </div>
      </div>
      <p className="wp-intro">
        Tell it your day once. It splits your goal into small drinks at the right times, moves around your meals, and
        keeps reminding you.
      </p>
      <div className="set-group">
        <div className="set-label">Your day</div>
        <label className="set-row">
          <span className="set-name">Wake up</span>
          {timeInput('wake')}
        </label>
        <label className="set-row">
          <span className="set-name">Go to sleep</span>
          {timeInput('bed')}
        </label>
        <p className="set-note">Drinks stop 1 hour before sleep, so you do not wake up at night.</p>
      </div>
      <div className="set-group">
        <div className="set-label">Meals</div>
        {MEALS.map((m) => {
          const h = hints[m[0]];
          return (
            <Fragment key={m[0]}>
              <label className="set-row">
                <span className="set-name">{m[1]}</span>
                {timeInput(m[0])}
              </label>
              {h ? (
                <div className="wp-learn">
                  {h.text}
                  <button
                    type="button"
                    data-use={m[0]}
                    data-t={h.use}
                    onClick={() => {
                      const r2 = { ...raw };
                      delete r2[m[0]];
                      setRaw(r2);
                      setField({ [m[0]]: h.use } as Partial<WpDraft>);
                    }}
                  >
                    Use {h.use}
                  </button>
                </div>
              ) : null}
            </Fragment>
          );
        })}
        <p className="set-note">
          If you forget to log a meal, the plan uses these times. When you log a meal, the plan moves to the real time.
        </p>
      </div>
      <div className="set-group">
        <div className="set-label">How often to drink</div>
        <Seg
          name="gap"
          opts={GAPS.map((g) => [g, g + ' min'] as const)}
          cur={D.gap}
          set={(v) => setField({ gap: +v })}
        />
        <p className="set-note" id="wp-each">
          {pv && pv.each ? previewText(pv.each) : ''}
        </p>
      </div>
      <div className="set-group">
        <div className="set-label">Reminders</div>
        <Seg
          name="remind"
          opts={
            [
              ['all', 'Every drink'],
              ['hourly', 'About hourly'],
              ['off', 'Off'],
            ] as const
          }
          cur={D.remind}
          set={(v) => setField({ remind: v })}
        />
        <label className="set-row">
          <span className="set-name">
            Learn when I forget<small className="wp-small">Firmer reminders in hours you usually miss</small>
          </span>
          <span className="switch">
            <input
              type="checkbox"
              data-chk="smart"
              checked={D.smart !== false}
              onChange={(e) => setField({ smart: e.target.checked })}
            />
            <span></span>
          </span>
        </label>
        {ok ? (
          <p className="set-note">Alerts are on for this phone.</p>
        ) : (
          <>
            <p className="set-note">Alerts are off on this phone, so reminders cannot reach you yet.</p>
            <button
              type="button"
              className="wp-btn wide"
              data-wp="alerts"
              onClick={() => {
                save();
                close();
                setTimeout(() => ui.open('reminders'), 150);
              }}
            >
              Turn on alerts
            </button>
          </>
        )}
      </div>
      <div className="set-group">
        <div className="set-label">Workouts and busy times</div>
        {D.acts.length ? (
          D.acts.map((a, i) => (
            <div key={String(a.id) + i} className="set-row wp-act">
              <span className="set-name">
                <b>{a.time}</b> {a.label}
                <small>
                  {a.dur} min, {a.type === 'busy' ? 'no drinks' : 'workout'},{' '}
                  {a.days === 'once' ? 'today only' : 'every day'}
                </small>
              </span>
              <button
                type="button"
                className="wp-x"
                data-del={a.id}
                aria-label={'Remove ' + a.label}
                onClick={() => setField({ acts: D.acts.filter((x) => String(x.id) !== String(a.id)) })}
              >
                ×
              </button>
            </div>
          ))
        ) : (
          <p className="set-note">
            Add a gym session, a walk, a long meeting or travel. The plan adds water around it.
          </p>
        )}
        <div className="wp-add">
          <input
            className="set-input"
            id="wp-a-name"
            type="text"
            maxLength={24}
            placeholder="Name, for example Gym or Meeting"
            autoComplete="off"
            value={D.aName || ''}
            onChange={(e) => setField({ aName: e.target.value })}
          />
          <div className="wp-add-row">
            <input
              className="set-input wp-time"
              id="wp-a-time"
              type="time"
              value={raw.aTime ?? (D.aTime || '18:00')}
              aria-label="Start time"
              onChange={(e) => {
                const v = e.target.value;
                setRaw({ ...raw, aTime: v });
                if (TIME_RE.test(v)) setField({ aTime: v });
              }}
            />
            <select
              className="set-input"
              id="wp-a-dur"
              aria-label="How long"
              value={D.aDur || 60}
              onChange={(e) => setField({ aDur: +e.target.value })}
            >
              {ACT_DURS.map((m) => (
                <option key={m} value={m}>
                  {actDurLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <Seg
            name="aType"
            opts={
              [
                ['work', 'Workout'],
                ['busy', 'Cannot drink'],
              ] as const
            }
            cur={D.aType}
            set={(v) => setField({ aType: v })}
          />
          <Seg
            name="aDays"
            opts={
              [
                ['all', 'Every day'],
                ['once', 'Today only'],
              ] as const
            }
            cur={D.aDays}
            set={(v) => setField({ aDays: v })}
          />
          <button
            type="button"
            className="wp-btn wide"
            data-wp="addact"
            onClick={() => {
              const tm = raw.aTime ?? (D.aTime || '18:00');
              const r = addAct(D, D.aName || '', tm, D.aDur || 60, Date.now(), getTodayKey());
              if ('toast' in r) {
                toast(r.toast);
                return;
              }
              setField({ acts: r.acts, aName: '' });
            }}
          >
            Add
          </button>
        </div>
      </div>
      <div className="set-group">
        <div className="set-label">Daily goal</div>
        <div className="set-row">
          <span className="set-name">Water a day</span>
          <span className="stepper">
            <button
              type="button"
              data-wp="gm"
              aria-label="Less water"
              onClick={() => setField({ goal: stepGoal(D.goal, '-') })}
            >
              -
            </button>
            <output>{fmtMl(D.goal)}</output>
            <button
              type="button"
              data-wp="gp"
              aria-label="More water"
              onClick={() => setField({ goal: stepGoal(D.goal, '+') })}
            >
              +
            </button>
          </span>
        </div>
      </div>
      <div className="set-group">
        <button type="button" className="lb-btn wp-sec" data-wp="ai" disabled={aiBusy} onClick={() => void askAi(D)}>
          {aiBusy ? 'Reading your last 7 days...' : 'Personalize with AI'}
        </button>
        {aiOut ? (
          'error' in aiOut ? (
            <p className="wp-warn">{aiOut.error}</p>
          ) : (
            <div className="wp-ai">
              {ch.length ? (
                <>
                  <div className="set-label">Suggested changes</div>
                  <ul className="wp-ai-ch">
                    {ch.map((r) => (
                      <li key={r[0]}>
                        <span>{r[0]}</span>
                        <b>{r[1]}</b>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="set-note">Your timings already fit your log.</p>
              )}
              {aiOut.tips.length ? (
                <ul className="wp-ai-tips">
                  {aiOut.tips.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              ) : null}
              {ch.length ? (
                <div className="wp-ai-btns">
                  <button
                    type="button"
                    className="wp-btn solid"
                    data-wp="aiuse"
                    onClick={() => {
                      setD(applyAiChanges(D, aiOut.ch));
                      setRaw({});
                      setAiOut({ ch: {}, tips: aiOut.tips });
                      toast(AI_USE_TOAST);
                    }}
                  >
                    Use these
                  </button>
                  <button
                    type="button"
                    className="wp-btn"
                    data-wp="aino"
                    onClick={() => setAiOut({ ch: {}, tips: aiOut.tips })}
                  >
                    Keep mine
                  </button>
                </div>
              ) : null}
            </div>
          )
        ) : null}
      </div>
      <button type="button" className="lb-btn" data-wp="save" onClick={() => save()}>
        {on ? 'Save plan' : 'Make my plan'}
      </button>
      {on ? (
        <button
          type="button"
          className="pl-link wp-off"
          data-wp="off"
          onClick={() => {
            const r = turnOff(store.settings);
            saveSettingsWith(r.settings);
            schedSoon();
            close();
            toast(r.toast);
          }}
        >
          Turn off water plan
        </button>
      ) : null}
    </div>
  );
}
