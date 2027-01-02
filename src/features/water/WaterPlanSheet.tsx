// Water plan v1 sheet (#wp-modal): the plan view ("Water plan") and the setup view ("Your water plan"),
// with "Personalize with AI". Port of old index.html 9383-9620 (open, planHtml, setupHtml, aiHtml, askAi,
// saveSetup, logUrine, logWater, the click/change handlers).
import { Fragment, useEffect, useRef, useState } from 'react';
import { schedSoon } from '../../app/native';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  AttrSeg,
  Button,
  Chip as KitChip,
  Chips,
  Field,
  FormRow,
  haptic,
  Icon,
  IconButton,
  Note,
  SettingsGroup,
  SheetHead,
  Switch,
} from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { useDraft } from '../states/draft';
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
import { useOnce } from './once';
import { v1TodayAny } from './model';
import { WC } from './palette.svg';
import { useTick } from './state';
import { Chip, Strip } from './WpViews';
import './sheets.css';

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
    <Overlay name="water-plan" id="wp-modal" label="Water plan" sheetClass="r5-sheet">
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
  const by = new Map(opts.map((o) => [String(o[0]), o[0]]));
  return (
    <AttrSeg
      attrs={{ 'data-seg': name }}
      options={opts.map((o) => ({ value: String(o[0]), label: o[1], attrs: { 'data-v': String(o[0]) } }))}
      value={String(cur)}
      onChange={(v) => set(by.get(v) as T)}
    />
  );
}

function PlanBody({ start }: { start: View | null }) {
  useStore();
  useTick(30000);
  const todayKey = getTodayKey();
  // live-ok: which step of this sheet is showing
  const [view, setView] = useState<View>(() => start || (wpIsOn(store.settings) ? 'plan' : 'setup'));
  // live-ok: the plan being edited in this sheet
  const [D, setD] = useState<WpDraft>(() => draft(store.settings, todayKey));
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [showPast, setShowPast] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiOut, setAiOut] = useState<AiOut | null>(null);
  const alive = useRef(true);
  const once = useOnce();
  const [aName, setAName, clearAName] = useDraft('water-act-name');
  const [saveErr, setSaveErr] = useState('');
  const [actErr, setActErr] = useState('');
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
      setSaveErr(r.toast);
      toast(r.toast);
      return false;
    }
    setSaveErr('');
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
      <div id="wp-body" className="r5-stack">
        <SheetHead
          title="Water plan"
          closeLabel="Done"
          closeAttrs={{ 'data-wp': 'close' }}
          onClose={close}
          extra={
            <Button variant="ghost" data-wp="edit" onClick={toSetup}>
              Edit
            </Button>
          }
        />
        <section className="ds-card wq-sum">
          <div className="wq-sum-top">
            <div className="wq-sum-n">
              <b>{fmtMl(T.drunk)}</b> of {fmtMl(T.p.goal)} ml
            </div>
            <Chip L={T.L} />
          </div>
          <p className="wq-sum-p">{S.para}</p>
          <Strip T={T} big />
        </section>
        {n.kind === 'drink' ? (
          <section className={'wq-next' + (n.due ? ' due' : '')}>
            <div className="wq-next-l">
              <span className="wq-k">{n.k}</span>
              <b className="wq-big">{n.ml} ml</b>
              <span className="wq-sips">{n.sip}</span>
            </div>
            <Button
              variant="primary"
              data-wp="log"
              data-ml={n.ml}
              onClick={(e) => {
                if (once()) logWater(n.ml, e.currentTarget);
              }}
            >
              Drank it
            </Button>
            {n.why ? <p className="wq-why">{n.why}</p> : null}
          </section>
        ) : (
          <section className="wq-next">
            <b className="wq-big">{n.big}</b>
            <p className="wq-why">{n.text}</p>
          </section>
        )}
        {S.warn ? (
          <p className="wq-warn" role="status">
            {S.warn}
          </p>
        ) : null}
        <section className="wq-urine">
          <div className="wq-u-head">
            <h3 className="ds-group-title">Urine colour</h3>
            <span>{S.urine.last}</span>
          </div>
          <Chips className="wq-u-chips">
            {(
              [
                ['clear', WC.uClear, 'Clear'],
                ['pale', WC.uPale, 'Pale yellow'],
                ['dark', WC.uDark, 'Dark yellow'],
              ] as const
            ).map((u) => (
              <KitChip
                key={u[0]}
                data-u={u[0]}
                dot={u[1]}
                onClick={() => {
                  if (!once()) return;
                  const r = urineEntry(u[0], new Date());
                  addEntries(getTodayKey(), [r.entry]);
                  toast(r.toast);
                  schedSoon();
                }}
              >
                {u[2]}
              </KitChip>
            ))}
          </Chips>
          <p className="r5-note">{S.urine.note}</p>
        </section>
        {S.zone ? (
          <div className="wq-zone">
            <b>{zoneHead}</b>
            <p>{zoneText}</p>
          </div>
        ) : null}
        {S.tips.map((t, i) => (
          <p key={i} className="r5-note">
            {t}
          </p>
        ))}
        <div className={'wq-list' + (showPast ? ' all' : '')}>
          {S.pastN ? (
            <Button variant="outline" block data-wp="past" onClick={() => setShowPast(!showPast)}>
              {earlierLabel(S.pastN, showPast)}
            </Button>
          ) : null}
          {S.rows.map((r, i) => {
            const head = r.head ? <div className={'wq-part' + (r.past ? ' past' : '')}>{r.head}</div> : null;
            const cls = r.past ? ' past' : '';
            const time = <span className="wq-time">{hm(r.at)}</span>;
            let row;
            if (r.type === 'meal')
              row = (
                <div className={'wq-r meal' + cls}>
                  {time}
                  <span className="wq-dot">
                    <IcFork />
                  </span>
                  <span className="wq-c">
                    <b>{r.name}</b>
                    <small>{r.sub}</small>
                  </span>
                </div>
              );
            else if (r.type === 'act')
              row = (
                <div className={'wq-r act' + cls}>
                  {time}
                  <span className="wq-dot">{r.busy ? <IcBusy /> : <IcAct />}</span>
                  <span className="wq-c">
                    <b>{r.name}</b>
                    <small>{r.sub}</small>
                  </span>
                </div>
              );
            else
              row = (
                <div className={'wq-r' + cls + (r.next ? ' nx' : '') + (r.done ? ' dn' : '') + (r.key ? ' key' : '')}>
                  {time}
                  <span className="wq-dot">
                    <i></i>
                  </span>
                  <span className="wq-c">
                    <b>{r.title}</b>
                    <small>{r.sub}</small>
                  </span>
                  {r.state === 'Done' ? (
                    <span className="wq-st ok">Done</span>
                  ) : r.state === 'Now' || r.state === 'Next' ? (
                    <span className="wq-st nx">{r.state}</span>
                  ) : r.state ? (
                    <span className="wq-st">{r.state}</span>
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
        <Button variant="outline" block data-wp="edit" onClick={toSetup}>
          Change my timings
        </Button>
        <Button
          variant="outline"
          block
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
        </Button>
        <p className="r5-note">{PLAN_FINE_PRINT}</p>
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
      className="ds-input r4-time wq-tin"
      type="time"
      data-f={f}
      value={raw[f] ?? D[f]}
      onChange={(e) => {
        const v = e.target.value;
        setRaw({ ...raw, [f]: v });
        setSaveErr('');
        if (TIME_RE.test(v)) setD({ ...D, [f]: v });
      }}
    />
  );
  const setField = (patch: Partial<WpDraft>) => setD({ ...D, ...patch });
  const ch = aiOut && 'ch' in aiOut ? aiChangeRows(D, aiOut.ch) : [];
  return (
    <div id="wp-body" className="r5-stack">
      <SheetHead
        title="Your water plan"
        closeLabel="Cancel"
        closeAttrs={{ 'data-wp': on ? 'back' : 'close' }}
        onClose={() => (on ? setView('plan') : close())}
      />
      <p className="r5-note">
        Tell it your day once. It splits your goal into small drinks at the right times, moves around your meals, and
        keeps reminding you.
      </p>
      <SettingsGroup title="Your day">
        <FormRow icon="sun" color="var(--cat-food)" label="Wake up" tap>
          {timeInput('wake')}
        </FormRow>
        <FormRow icon="moon" color="var(--cat-sleep)" label="Go to sleep" tap>
          {timeInput('bed')}
        </FormRow>
        <Note>Drinks stop 1 hour before sleep, so you do not wake up at night.</Note>
        {saveErr.startsWith('Wake') ? (
          <p className="wa-err" role="alert">
            {saveErr}
          </p>
        ) : null}
      </SettingsGroup>
      <SettingsGroup title="Meals">
        {MEALS.map((m) => {
          const h = hints[m[0]];
          return (
            <Fragment key={m[0]}>
              <FormRow icon="food" color="var(--cat-food)" label={m[1]} tap>
                {timeInput(m[0])}
              </FormRow>
              {h ? (
                <div className="wq-learn">
                  <span>{h.text}</span>
                  <Button
                    variant="ghost"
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
                  </Button>
                </div>
              ) : null}
            </Fragment>
          );
        })}
        {saveErr.startsWith('Meals') ? (
          <p className="wa-err" role="alert">
            {saveErr}
          </p>
        ) : null}
        <Note>
          If you forget to log a meal, the plan uses these times. When you log a meal, the plan moves to the real time.
        </Note>
      </SettingsGroup>
      <SettingsGroup title="How often to drink">
        <div className="wq-pad">
          <Seg
            name="gap"
            opts={GAPS.map((g) => [g, g + ' min'] as const)}
            cur={D.gap}
            set={(v) => setField({ gap: +v })}
          />
        </div>
        <Note id="wp-each">{pv && pv.each ? previewText(pv.each) : ''}</Note>
      </SettingsGroup>
      <SettingsGroup title="Reminders">
        <div className="wq-pad">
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
        </div>
        <FormRow
          icon="bell"
          color="var(--cat-meds)"
          label="Learn when I forget"
          sub="Firmer reminders in hours you usually miss"
          tap
        >
          <Switch
            as="span"
            label="Learn when I forget"
            checked={D.smart !== false}
            onChange={(on2) => setField({ smart: on2 })}
          />
        </FormRow>
        {ok ? (
          <Note>Alerts are on for this phone.</Note>
        ) : (
          <>
            <Note>Alerts are off on this phone, so reminders cannot reach you yet.</Note>
            <div className="wq-pad">
              <Button
                variant="outline"
                block
                data-wp="alerts"
                onClick={() => {
                  save();
                  close();
                  setTimeout(() => ui.open('reminders'), 150);
                }}
              >
                Turn on alerts
              </Button>
            </div>
          </>
        )}
      </SettingsGroup>
      <SettingsGroup title="Workouts and busy times">
        {D.acts.length ? (
          D.acts.map((a, i) => (
            <div key={String(a.id) + i} className="ds-set-row wq-act">
              <span className="ds-set-label">
                <b>{a.time}</b> {a.label}
                <small>
                  {a.dur} min, {a.type === 'busy' ? 'no drinks' : 'workout'},{' '}
                  {a.days === 'once' ? 'today only' : 'every day'}
                </small>
              </span>
              <IconButton
                icon="close-circle"
                variant="plain"
                data-del={a.id}
                label={'Remove ' + a.label}
                onClick={() => setField({ acts: D.acts.filter((x) => String(x.id) !== String(a.id)) })}
              />
            </div>
          ))
        ) : (
          <Note>Add a gym session, a walk, a long meeting or travel. The plan adds water around it.</Note>
        )}
        <div className="wq-add">
          <Field
            label="Name"
            id="wp-a-name"
            type="text"
            maxLength={24}
            placeholder="For example Gym or Meeting"
            autoComplete="off"
            value={aName}
            onChange={(e) => setAName(e.target.value)}
          />
          <div className="ws-two">
            <Field
              label="Start time"
              id="wp-a-time"
              type="time"
              value={raw.aTime ?? (D.aTime || '18:00')}
              onChange={(e) => {
                const v = e.target.value;
                setRaw({ ...raw, aTime: v });
                setActErr('');
                if (TIME_RE.test(v)) setField({ aTime: v });
              }}
            />
            <label className="ds-field">
              <span className="ds-label">How long</span>
              <select
                className="ds-input"
                id="wp-a-dur"
                value={D.aDur || 60}
                onChange={(e) => setField({ aDur: +e.target.value })}
              >
                {ACT_DURS.map((m) => (
                  <option key={m} value={m}>
                    {actDurLabel(m)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {actErr ? (
            <p className="wa-err" role="alert">
              {actErr}
            </p>
          ) : null}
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
          <Button
            variant="outline"
            block
            data-wp="addact"
            onClick={() => {
              const tm = raw.aTime ?? (D.aTime || '18:00');
              const r = addAct(D, aName, tm, D.aDur || 60, Date.now(), getTodayKey());
              if ('toast' in r) {
                setActErr(r.toast);
                toast(r.toast);
                return;
              }
              setActErr('');
              setField({ acts: r.acts });
              clearAName();
              toast('Added. Save the plan to keep it.');
            }}
          >
            Add
          </Button>
        </div>
      </SettingsGroup>
      <SettingsGroup title="Daily goal">
        <FormRow icon="target" color="var(--water)" label="Water a day">
          <div className="ds-stepper">
            <button
              type="button"
              data-wp="gm"
              aria-label="Less water"
              onClick={() => {
                haptic('tick');
                setField({ goal: stepGoal(D.goal, '-') });
              }}
            >
              <Icon name="minus" />
            </button>
            <output>{fmtMl(D.goal)}</output>
            <button
              type="button"
              data-wp="gp"
              aria-label="More water"
              onClick={() => {
                haptic('tick');
                setField({ goal: stepGoal(D.goal, '+') });
              }}
            >
              <Icon name="plus" />
            </button>
          </div>
        </FormRow>
      </SettingsGroup>
      <Button variant="outline" block data-wp="ai" disabled={aiBusy} onClick={() => void askAi(D)}>
        {aiBusy ? 'Reading your last 7 days...' : 'Personalize with AI'}
      </Button>
      {aiOut ? (
        'error' in aiOut ? (
          <p className="wq-warn" role="alert">
            {aiOut.error}
          </p>
        ) : (
          <div className="wq-ai">
            {ch.length ? (
              <>
                <h3 className="ds-group-title">Suggested changes</h3>
                <ul className="wq-ai-ch">
                  {ch.map((r) => (
                    <li key={r[0]}>
                      <span>{r[0]}</span>
                      <b>{r[1]}</b>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="r5-note">Your timings already fit your log.</p>
            )}
            {aiOut.tips.length ? (
              <ul className="wq-ai-tips">
                {aiOut.tips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            ) : null}
            {ch.length ? (
              <div className="r5-row">
                <Button
                  variant="secondary"
                  data-wp="aiuse"
                  onClick={() => {
                    setD(applyAiChanges(D, aiOut.ch));
                    setRaw({});
                    setAiOut({ ch: {}, tips: aiOut.tips });
                    toast(AI_USE_TOAST);
                  }}
                >
                  Use these
                </Button>
                <Button variant="ghost" data-wp="aino" onClick={() => setAiOut({ ch: {}, tips: aiOut.tips })}>
                  Keep mine
                </Button>
              </div>
            ) : null}
          </div>
        )
      ) : null}
      <Button variant="primary" block data-wp="save" onClick={() => save()}>
        {on ? 'Save plan' : 'Make my plan'}
      </Button>
      {on ? (
        <Button
          variant="ghost"
          block
          className="wq-off"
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
        </Button>
      ) : null}
    </div>
  );
}
