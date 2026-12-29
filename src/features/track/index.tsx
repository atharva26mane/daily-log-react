// Sheets for the new tracking features (ask E, Part B): Weight ('weight'), Medicines ('meds') and Habits
// ('habits'). Each opens by name with ui.open(name); an alert for a medicine dose opens 'meds' (go 'meds').
import { useRef, useState, type ReactNode } from 'react';
import { readLook } from '../../app/body';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { schedSoon } from '../../app/native';
import { Button, Chip, Chips, Icon, Tick, haptic, showToast } from '../../components/kit';
import { DoneHead, Field, Note } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { addEntry, makeEntry, newEntryId } from '../../lib/entries/entries';
import { DAY_BUTTONS, DN3 } from '../../lib/reminders/custom';
import { store } from '../../lib/storage/store';
import { getCurrentHHMM, getTodayKey } from '../../lib/time/day';
import {
  HABIT_ICONS,
  habitCheck,
  habitRemove,
  HABIT_MAX,
  habits,
  habitSave,
  habitStreak,
  habitsOn,
  habitToggle,
  type Habit,
} from '../../lib/track/habits';
import {
  cleanTime,
  doseText,
  isLow,
  MED_MAX_TIMES,
  MED_NOTE,
  medCheck,
  medRemove,
  medRetimeEntries,
  meds,
  medSave,
  type Med,
} from '../../lib/track/meds';
import { num, weightCheck, weightStats, weightText } from '../../lib/track/weight';
import { cafTime } from '../../lib/track/caffeine';
import { useDraft } from '../states/draft';
import { Frozen } from './HomeTrack';
import './track.css';
import '../../design/worlds/flows.css';
import './track.worlds.css';
import { setData, setDataAndSettings, setSettings } from '../../app/actions';

function saveSettings(next: typeof store.settings) {
  setSettings(next);
}

function DayPick({ picked, onChange, id }: { picked: number[]; onChange: (d: number[]) => void; id: string }) {
  return (
    <Chips id={id} className="r4-days">
      {DAY_BUTTONS.map(([d, l]) => {
        const on = picked.indexOf(d) >= 0;
        return (
          <Chip
            key={d}
            className={on ? 'on' : undefined}
            selected={on}
            aria-label={DN3[d]}
            onClick={() => onChange(on ? picked.filter((x) => x !== d) : picked.concat(d).sort())}
          >
            {l}
          </Chip>
        );
      })}
    </Chips>
  );
}

const inWorlds = () => readLook() === 'worlds';
/** Nothing in the list yet (new look: the world's own object stands over the line). */
function Empty({ children }: { children: string }) {
  if (!inWorlds()) return <p className="tk-note">{children}</p>;
  return (
    <div className="fl-empty">
      <p>{children}</p>
    </div>
  );
}

/** Point the box at the error line when the error is about it. */
const bad = (is: boolean, errId: string) => (is ? { 'aria-invalid': true, 'aria-describedby': errId } : {});

/** Delete a medicine or habit, with Undo putting it back in its place (a habit gets its ticks back too). */
function removeWithUndo(key: 'meds' | 'habits', id: string) {
  const before = store.settings;
  const list = (key === 'meds' ? meds(before) : habits(before)) as { id: string; name: string }[];
  const at = list.findIndex((x) => x.id === id);
  if (at < 0) return;
  const gone = list[at];
  const ticks = (before.habitLog || {}) as Record<string, string[]>;
  saveSettings(key === 'meds' ? medRemove(before, id) : habitRemove(before, id));
  showToast('Deleted ' + gone.name, {
    icon: 'trash',
    action: 'Undo',
    onAction: () => {
      const now = store.settings;
      const next = ((key === 'meds' ? meds(now) : habits(now)) as { id: string }[]).filter((x) => x.id !== id);
      next.splice(at, 0, gone);
      const out: typeof now = { ...now, [key]: next };
      if (key === 'habits') {
        const log = { ...((now.habitLog || {}) as Record<string, string[]>) };
        Object.keys(ticks).forEach((k) => {
          if (ticks[k].includes(id) && !(log[k] || []).includes(id)) log[k] = (log[k] || []).concat(id);
        });
        out.habitLog = log;
      }
      saveSettings(out);
      if (key === 'meds') schedSoon();
    },
  });
}

const daysText = (d: number[]) => (!d.length || d.length === 7 ? 'Every day' : d.map((x) => DN3[x]).join(', '));

// ---------- weight ----------

function WeightBody() {
  const s = useStore();
  const [kg, setKg, clearKg] = useDraft('track-weight-kg');
  const [waist, setWaist, clearWaist] = useDraft('track-weight-waist');
  const saved = useRef(''); // a second tap before the redraw must not log twice
  const [err, setErr] = useState('');
  const st = weightStats(s.data, new Date());
  const save = () => {
    const e = weightCheck(kg, waist);
    setErr(e);
    if (e) {
      haptic('warn');
      return;
    }
    if (saved.current === kg + '|' + waist) return;
    saved.current = kg + '|' + waist;
    const now = new Date();
    const w = waist.trim() ? num(waist) : null;
    setData(
      addEntry(
        store.data,
        getTodayKey(now),
        makeEntry(weightText(num(kg), w), 'weight', getCurrentHHMM(now), now.getTime()),
      ),
    );
    haptic('success');
    toast('Weight saved');
    clearKg();
    clearWaist();
  };
  return (
    <>
      <DoneHead title="Weight" doneId="tk-w-done" onDone={() => ui.close('weight')} />
      {(st.weekLine || st.monthLine) && (
        <div className="tk-stats" id="tk-w-stats">
          {st.weekLine && (
            <div className="tk-stat">
              <b>{Math.round(st.week * 10) / 10} kg</b>
              <small>Average this week</small>
            </div>
          )}
          {st.monthLine && (
            <div className="tk-stat">
              <b>{(st.month > 0 ? '+' : '') + Math.round(st.month * 10) / 10} kg</b>
              <small>{st.monthLine}</small>
            </div>
          )}
        </div>
      )}
      <div className="tk-form">
        <div className="tk-form-row">
          <Field
            label="Weight (kg)"
            id="tk-w-kg"
            inputMode="decimal"
            value={kg}
            placeholder="72.5"
            {...bad(!!err && !err.startsWith('Waist'), 'tk-w-err')}
            onChange={(e) => {
              saved.current = '';
              setErr('');
              setKg(e.target.value);
            }}
          />
          <Field
            label="Waist (cm, optional)"
            id="tk-w-waist"
            inputMode="decimal"
            value={waist}
            placeholder="82"
            {...bad(err.startsWith('Waist'), 'tk-w-err')}
            onChange={(e) => {
              saved.current = '';
              setErr('');
              setWaist(e.target.value);
            }}
          />
        </div>
        {err && (
          <p className="tk-err" id="tk-w-err" role="alert">
            {err}
          </p>
        )}
        <Button variant="primary" id="tk-w-save" onClick={save}>
          Save weight
        </Button>
      </div>
    </>
  );
}

// ---------- medicines ----------

interface MedForm {
  id: string;
  name: string;
  dose: string;
  times: string[];
  days: number[];
  stock: string;
  low: string;
  created?: string;
}
const emptyMed = (): MedForm => ({ id: '', name: '', dose: '', times: ['09:00'], days: [], stock: '', low: '' });
const medForm = (m: Med): MedForm => ({
  id: m.id,
  name: m.name,
  dose: m.dose || '',
  times: m.times.slice(),
  days: m.days.slice(),
  stock: m.stock == null ? '' : String(m.stock),
  low: m.low == null ? '' : String(m.low),
  created: m.created,
});

function MedEdit({ f, onDone }: { f: MedForm; onDone: () => void }) {
  const [name, setName, clearName] = useDraft('track-med-name');
  const [dose, setDose, clearDose] = useDraft('track-med-dose');
  const [v, setV] = useState(() => (f.id ? f : { ...f, name, dose }));
  const [err, setErr] = useState('');
  const done = useRef(false);
  const set = (p: Partial<MedForm>) => {
    setV({ ...v, ...p });
    setErr('');
    if (f.id) return;
    if (p.name !== undefined) setName(p.name);
    if (p.dose !== undefined) setDose(p.dose);
  };
  const dropDraft = () => {
    if (f.id) return;
    clearName();
    clearDose();
  };
  const save = () => {
    if (done.current) return;
    const e = medCheck(v);
    setErr(e);
    if (e) {
      haptic('warn');
      return;
    }
    const m: Med = {
      id: v.id || 'm' + newEntryId(),
      name: v.name.trim(),
      dose: v.dose.trim() || undefined,
      times: v.times.map(cleanTime).sort(),
      days: v.days,
      stock: v.stock.trim() ? +v.stock : null,
      low: v.low.trim() ? +v.low : null,
      on: true,
      created: v.id ? v.created : getTodayKey(),
    };
    done.current = true;
    const data = medRetimeEntries(store.settings, store.data, m);
    if (data === store.data) saveSettings(medSave(store.settings, m));
    else setDataAndSettings(data, medSave(store.settings, m));
    dropDraft();
    schedSoon();
    haptic('success');
    onDone();
  };
  return (
    <div className="tk-form" id="tk-m-form">
      <Field
        label="Name"
        id="tk-m-name"
        value={v.name}
        {...bad(/name/i.test(err), 'tk-m-err')}
        onChange={(e) => set({ name: e.target.value })}
      />
      <Field
        label="Dose (optional)"
        id="tk-m-dose"
        value={v.dose}
        placeholder="1 tablet"
        onChange={(e) => set({ dose: e.target.value })}
      />
      <div>
        <h3 className="r4-h3">Times</h3>
        <div className="tk-times">
          {v.times.map((t, i) => (
            <span key={i} className="tk-times">
              <input
                type="time"
                className="ds-input"
                aria-label={'Time ' + (i + 1)}
                {...bad(/one time|same time|times a day/.test(err), 'tk-m-err')}
                data-mt={i}
                value={t}
                onChange={(e) => set({ times: v.times.map((x, j) => (j === i ? e.target.value : x)) })}
              />
              {v.times.length > 1 && (
                <Button
                  variant="ghost"
                  aria-label={'Remove time ' + (i + 1)}
                  onClick={() => set({ times: v.times.filter((_, j) => j !== i) })}
                >
                  <Icon name="x" />
                </Button>
              )}
            </span>
          ))}
          {v.times.length < MED_MAX_TIMES && (
            <Button variant="ghost" id="tk-m-addtime" onClick={() => set({ times: v.times.concat('21:00') })}>
              Add time
            </Button>
          )}
        </div>
      </div>
      <div>
        <h3 className="r4-h3">Days</h3>
        <DayPick id="tk-m-days" picked={v.days} onChange={(d) => set({ days: d })} />
      </div>
      <div className="tk-form-row">
        <Field
          label="How many you have"
          id="tk-m-stock"
          inputMode="numeric"
          value={v.stock}
          placeholder="30"
          {...bad(/^Stock|how many/.test(err), 'tk-m-err')}
          onChange={(e) => set({ stock: e.target.value })}
        />
        <Field
          label="Running low at"
          id="tk-m-low"
          inputMode="numeric"
          value={v.low}
          placeholder="5"
          {...bad(err.startsWith('"Running'), 'tk-m-err')}
          onChange={(e) => set({ low: e.target.value })}
        />
      </div>
      {inWorlds() && (
        <p className="fl-why" id="tk-m-why">
          Each tick takes one away. Leave both empty if you do not want to count.
        </p>
      )}
      {err && (
        <p className="tk-err" id="tk-m-err" role="alert">
          {err}
        </p>
      )}
      <div className="tk-btns">
        <Button variant="primary" id="tk-m-save" onClick={save}>
          Save
        </Button>
        {v.id && (
          <Button
            variant="danger"
            id="tk-m-del"
            onClick={() => {
              if (done.current) return;
              done.current = true;
              removeWithUndo('meds', v.id);
              schedSoon();
              onDone();
            }}
          >
            Delete
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            dropDraft();
            onDone();
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

function MedsBody() {
  const s = useStore();
  const [edit, setEdit] = useState<MedForm | null>(null);
  const list = meds(s.settings);
  return (
    <>
      <DoneHead title="Medicines" doneId="tk-m-done" onDone={() => ui.close('meds')} />
      {edit ? (
        <MedEdit f={edit} onDone={() => setEdit(null)} />
      ) : (
        <>
          {list.length ? (
            <ul className="tk-list" id="tk-m-list">
              {list.map((m) => (
                <li key={m.id} className="tk-row">
                  <span className="tk-ic" aria-hidden="true">
                    <Icon name="pill" />
                  </span>
                  <span className="tk-main">
                    {m.name}
                    <small>
                      {inWorlds()
                        ? (m.dose ? m.dose + ', ' : '') + m.times.map(cafTime).join(' and ') + '. ' + daysText(m.days)
                        : doseText(m) +
                          ' at ' +
                          m.times.map(cafTime).join(', ') +
                          ', ' +
                          daysText(m.days).toLowerCase()}
                      {inWorlds() && m.stock === 0 ? (
                        <b className="tk-out">. None left, time to refill</b>
                      ) : (
                        <>
                          {m.stock != null ? '. ' + m.stock + ' left' : ''}
                          {isLow(m) ? ', running low' : ''}
                        </>
                      )}
                    </small>
                  </span>
                  <Button
                    variant="ghost"
                    data-med={m.id}
                    aria-label={'Edit ' + m.name}
                    onClick={() => setEdit(medForm(m))}
                  >
                    Edit
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Add a medicine or supplement to get a reminder at its times.</Empty>
          )}
          <div className="tk-form">
            <Button variant="primary" id="tk-m-add" onClick={() => setEdit(emptyMed())}>
              Add medicine
            </Button>
          </div>
        </>
      )}
      <Note id="tk-m-note">{MED_NOTE}</Note>
    </>
  );
}

// ---------- habits ----------

interface HabitForm {
  id: string;
  name: string;
  icon: Habit['icon'];
  days: number[];
  created: string;
}

function HabitEdit({ f, onDone }: { f: HabitForm; onDone: () => void }) {
  const [name, setName, clearName] = useDraft('track-habit-name');
  const [v, setV] = useState(() => (f.id ? f : { ...f, name }));
  const [err, setErr] = useState('');
  const done = useRef(false);
  const set = (p: Partial<HabitForm>) => {
    setV({ ...v, ...p });
    setErr('');
    if (!f.id && p.name !== undefined) setName(p.name);
  };
  const dropDraft = () => {
    if (!f.id) clearName();
  };
  const save = () => {
    if (done.current) return;
    const e = habitCheck(v.name, habits(store.settings), v.id || undefined);
    setErr(e);
    if (e) {
      haptic('warn');
      return;
    }
    done.current = true;
    dropDraft();
    saveSettings(
      habitSave(store.settings, {
        id: v.id || 'h' + newEntryId(),
        name: v.name.trim(),
        icon: v.icon,
        days: v.days,
        created: v.created || getTodayKey(),
      }),
    );
    haptic('success');
    onDone();
  };
  return (
    <div className="tk-form" id="tk-h-form">
      <Field
        label="Name"
        id="tk-h-name"
        value={v.name}
        placeholder="Read 10 pages"
        {...bad(!!err, 'tk-h-err')}
        onChange={(e) => set({ name: e.target.value })}
      />
      <div>
        <h3 className="r4-h3">Icon</h3>
        <div className="tk-icons" role="group" aria-label="Icon">
          {HABIT_ICONS.map((ic) => (
            <button
              key={ic}
              type="button"
              className="tk-icon-pick"
              aria-label={ic}
              aria-pressed={v.icon === ic}
              data-icon={ic}
              onClick={() => set({ icon: ic })}
            >
              <Icon name={ic} />
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="r4-h3">Days</h3>
        <DayPick id="tk-h-days" picked={v.days} onChange={(d) => set({ days: d })} />
      </div>
      {err && (
        <p className="tk-err" id="tk-h-err" role="alert">
          {err}
        </p>
      )}
      <div className="tk-btns">
        <Button variant="primary" id="tk-h-save" onClick={save}>
          Save
        </Button>
        {v.id && (
          <Button
            variant="danger"
            id="tk-h-del"
            onClick={() => {
              if (done.current) return;
              done.current = true;
              removeWithUndo('habits', v.id);
              onDone();
            }}
          >
            Delete
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            dropDraft();
            onDone();
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

function HabitsBody() {
  const s = useStore();
  const [edit, setEdit] = useState<HabitForm | null>(null);
  const today = getTodayKey();
  const list = habits(s.settings);
  const dueToday = new Set(habitsOn(s.settings, today).map((x) => x.h.id));
  return (
    <>
      <DoneHead title="Habits" doneId="tk-h-done" onDone={() => ui.close('habits')} />
      {edit ? (
        <HabitEdit f={edit} onDone={() => setEdit(null)} />
      ) : (
        <>
          {list.length ? (
            <ul className="tk-list" id="tk-h-list">
              {list.map((h) => {
                const st = habitStreak(s.settings, h, today);
                const due = dueToday.has(h.id);
                const done = due && habitsOn(s.settings, today).some((x) => x.h.id === h.id && x.done);
                return (
                  <li key={h.id} className={'tk-row' + (done ? ' is-done' : '')}>
                    {due ? (
                      <Tick
                        checked={done}
                        label={(done ? 'Undo ' : 'Done: ') + h.name}
                        onChange={() => saveSettings(habitToggle(store.settings, h.id, today))}
                      />
                    ) : (
                      <span className="tk-ic" aria-hidden="true">
                        <Icon name={h.icon} />
                      </span>
                    )}
                    <span className="tk-main">
                      {h.name}
                      <small>{due ? daysText(h.days) : 'Not today. ' + daysText(h.days)}</small>
                    </span>
                    {st.n > 0 && (
                      <span className="tk-streak">
                        {st.n} {st.n === 1 ? 'day' : 'days'}
                        <Frozen n={st.frozen.length} />
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      data-habit={h.id}
                      aria-label={'Edit ' + h.name}
                      onClick={() =>
                        setEdit({ id: h.id, name: h.name, icon: h.icon, days: h.days.slice(), created: h.created })
                      }
                    >
                      Edit
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>Add something you want to do most days, like a walk or reading.</Empty>
          )}
          <p className="tk-note">A missed day is covered once a week, so one slip keeps your streak.</p>
          <div className="tk-form">
            <Button
              variant="primary"
              id="tk-h-add"
              disabled={list.length >= HABIT_MAX}
              aria-describedby={list.length >= HABIT_MAX ? 'tk-h-full' : undefined}
              onClick={() => setEdit({ id: '', name: '', icon: HABIT_ICONS[0], days: [], created: '' })}
            >
              Add habit
            </Button>
            {list.length >= HABIT_MAX && (
              <p className="tk-note" id="tk-h-full">
                Up to {HABIT_MAX} habits. Delete one to add more.
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}

function Sheet({ name, id, label, children }: { name: string; id: string; label: string; children: () => ReactNode }) {
  const { open } = useSheet(name);
  return (
    <Overlay name={name} id={id} label={label} sheetClass="r4-sheet tk-sheet">
      {open && children()}
    </Overlay>
  );
}

/** Always mounted: the Weight, Medicines and Habits sheets. */
export function TrackLayer() {
  return (
    <>
      <Sheet name="weight" id="tk-weight" label="Weight">
        {() => <WeightBody />}
      </Sheet>
      <Sheet name="meds" id="tk-meds-sheet" label="Medicines">
        {() => <MedsBody />}
      </Sheet>
      <Sheet name="habits" id="tk-habits-sheet" label="Habits">
        {() => <HabitsBody />}
      </Sheet>
    </>
  );
}
