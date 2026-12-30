// Counters sheets: the list ('counts'), one counter's board ('counter', arg = id), make or edit by hand
// ('counter-edit', arg = id or true for a new one) and "Ask AI" ('counter-maker', arg = id or true).
// Separate names, so Back closes one step at a time. Order below = what lies on top.
import { useState } from 'react';
import { setSettings } from '../../app/actions';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, Chip, Chips, haptic, Icon, SegmentedControl, TextField } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import {
  counterCheck,
  counters,
  counterSave,
  LABEL_MAX,
  MARK_MAX,
  markCounts,
  NAME_MAX,
  tapsOn,
  type CountLook,
  type Counter,
  type CounterDraft,
} from '../../lib/track/counters';
import { store } from '../../lib/storage/store';
import { getTodayKey, keyToDate, DAYS, shiftDateKey } from '../../lib/time/day';
import { useWorldId } from '../more/look';
import { SheetScene } from '../more/SheetScene';
import { useNow } from '../today/homeBus';
import { deleteCounter, setLook, tapMark, undoLast } from './actions';
import { CounterMaker } from './maker';
import { SlateBoard } from './slate';
import { TuneBoard } from './tune';
import './home.css';
import './counts.css';

const LOOKS: { value: CountLook; label: string }[] = [
  { value: 'slate', label: 'Slate' },
  { value: 'tune', label: 'Tune' },
];

export const STARTERS: readonly CounterDraft[] = [
  { name: 'Bad words', look: 'slate', marks: ['Stopped myself', 'It came out'] },
  { name: 'Phone pick-ups', look: 'tune', marks: ['Needed it', 'Just habit'] },
  { name: 'Cravings', look: 'slate', marks: ['Passed', 'Gave in'] },
];

function Head({ title, name }: { title: string; name: string }) {
  return (
    <div className="r5-head">
      <h2 className="sheet-title">{title}</h2>
      <Button variant="ghost" onClick={() => ui.close(name)}>
        Done
      </Button>
    </div>
  );
}

const askAi = (arg: string | true) => ui.open('counter-maker', arg);

function List() {
  const { settings } = useStore();
  const k = getTodayKey(useNow(30000));
  const list = counters(settings);
  return (
    <>
      <Head title="Counters" name="counts" />
      <p className="cn-note">
        {list.length ? 'Today, from 4 AM.' : 'For things you mark many times a day. Not a to-do list.'}
      </p>
      <ul className="cn-list">
        {list.map((c) => {
          const n = markCounts(settings, c, k);
          return (
            <li key={c.id}>
              <button type="button" className="cn-row" data-counter={c.id} onClick={() => ui.open('counter', c.id)}>
                <b>{c.name}</b>
                <span className="cn-key">
                  {c.marks.map((m, i) => (
                    <span key={m.id}>
                      <i data-tone={m.tone} aria-hidden="true" />
                      {m.label} {n[i]}
                    </span>
                  ))}
                </span>
                <Icon name="caret-right" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="cn-actions">
        <Button variant="primary" block icon="plus" id="cn-new" onClick={() => ui.open('counter-edit', true)}>
          New counter
        </Button>
        <Button variant="secondary" block icon="ai" id="cn-ai" onClick={() => askAi(true)}>
          Make with AI
        </Button>
      </div>
    </>
  );
}

function History({ c }: { c: Counter }) {
  const s = useStore().settings;
  const today = getTodayKey(useNow(30000));
  const days = Array.from({ length: 7 }, (_, i) => shiftDateKey(today, -i));
  return (
    <table className="cn-hist">
      <caption>Last 7 days</caption>
      <thead>
        <tr>
          <th scope="col">Day</th>
          {c.marks.map((m) => (
            <th scope="col" key={m.id}>
              {m.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {days.map((k, i) => (
          <tr key={k} data-day={k}>
            <th scope="row">{i === 0 ? 'Today' : DAYS[keyToDate(k).getDay()] + ' ' + keyToDate(k).getDate()}</th>
            {markCounts(s, c, k).map((n, j) => (
              <td key={c.marks[j].id}>{n}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Board({ id }: { id: string }) {
  const { settings } = useStore();
  const world = useWorldId();
  const k = getTodayKey(useNow(30000));
  const c = counters(settings).find((x) => x.id === id);
  if (!c) return <Head title="Counter not found" name="counter" />;
  const View = c.look === 'tune' ? TuneBoard : SlateBoard;
  const taps = tapsOn(settings, c.id, k)
    .map((t) => ({ id: t.i, mark: c.marks.findIndex((m) => m.id === t.m), time: t.t }))
    .filter((t) => t.mark >= 0);
  return (
    <>
      <Head title={c.name} name="counter" />
      <SegmentedControl<CountLook>
        label="Look"
        id="cn-look"
        options={LOOKS}
        value={c.look}
        onChange={(v) => setLook(c.id, v)}
      />
      <div className="cn-board">
        <View
          key={c.id}
          counter={c}
          world={world}
          taps={taps}
          counts={markCounts(settings, c, k)}
          onTap={(i) => void tapMark(c.id, i)}
          onUndo={() => undoLast(c.id)}
        />
      </div>
      <History c={c} />
      <div className="cn-actions">
        <Button variant="secondary" block icon="ai" id="cn-change-ai" onClick={() => askAi(c.id)}>
          Let AI change it
        </Button>
        <Button variant="outline" block icon="edit" id="cn-edit" onClick={() => ui.open('counter-edit', c.id)}>
          Edit
        </Button>
        <Button
          variant="ghost"
          block
          icon="trash"
          id="cn-delete"
          onClick={() => {
            ui.close('counter');
            deleteCounter(c.id);
          }}
        >
          Delete counter
        </Button>
      </div>
    </>
  );
}

function Editor({ id }: { id?: string }) {
  // live-ok: an edit draft
  const [old] = useState(() => counters(store.settings).find((c) => c.id === id));
  const [d, setD] = useState<CounterDraft>(() =>
    old
      ? { name: old.name, look: old.look, marks: old.marks.map((m) => m.label) }
      : { name: '', look: 'slate', marks: ['', ''] },
  );
  const [err, setErr] = useState('');
  const edit = (next: Partial<CounterDraft>) => {
    setErr('');
    setD((x) => ({ ...x, ...next }));
  };
  const save = (draft: CounterDraft) => {
    const s = store.settings;
    const bad = counterCheck(draft, counters(s), old?.id);
    if (bad) {
      haptic('warn');
      return setErr(bad);
    }
    const next = counterSave(s, draft, getTodayKey(), old?.id);
    setSettings(next);
    haptic('success');
    ui.close('counter-edit');
    if (!old) ui.open('counter', counters(next).at(-1)!.id);
  };
  const marks = d.marks.length ? d.marks : [''];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(d);
      }}
    >
      <Head title={old ? 'Edit counter' : 'New counter'} name="counter-edit" />
      {!old && (
        <>
          <p className="cn-note">Start with one of these:</p>
          <Chips className="cn-starters">
            {STARTERS.map((x) => (
              <Chip key={x.name} onClick={() => edit({ name: x.name, look: x.look, marks: x.marks.slice() })}>
                {x.name}
              </Chip>
            ))}
          </Chips>
        </>
      )}
      <TextField
        label="Name"
        id="cn-name"
        value={d.name}
        maxLength={NAME_MAX}
        autoComplete="off"
        onChange={(e) => edit({ name: e.target.value })}
      />
      {marks.map((m, i) => (
        <TextField
          key={i}
          label={'Mark ' + (i + 1)}
          id={'cn-mark-' + i}
          value={m}
          maxLength={LABEL_MAX}
          autoComplete="off"
          onChange={(e) => edit({ marks: marks.map((x, j) => (j === i ? e.target.value : x)) })}
        />
      ))}
      {marks.length < MARK_MAX && (
        <Button variant="ghost" icon="plus" id="cn-add-mark" onClick={() => edit({ marks: marks.concat('') })}>
          Add a mark
        </Button>
      )}
      <p className="cn-note" id="cn-look-label">
        Look
      </p>
      <SegmentedControl<CountLook>
        labelledBy="cn-look-label"
        options={LOOKS}
        value={d.look}
        onChange={(look) => edit({ look })}
      />
      <p className="cn-err" role="alert">
        {err}
      </p>
      <Button type="submit" variant="primary" block id="cn-save">
        Save
      </Button>
    </form>
  );
}

function Sheet({ name, id, label, children }: { name: string; id: string; label: string; children: React.ReactNode }) {
  return (
    <Overlay name={name} id={id} label={label} sheetClass="r5-sheet cn-sheet">
      {children}
    </Overlay>
  );
}

export function CountsLayer() {
  const board = useSheet<string>('counter');
  const edit = useSheet<string | true>('counter-edit');
  const maker = useSheet<string | true | { say: string }>('counter-maker');
  const str = (a: unknown) => (typeof a === 'string' ? a : undefined);
  const start = typeof maker.arg === 'object' && maker.arg ? maker.arg.say : undefined;
  return (
    <>
      <Sheet name="counts" id="counts-modal" label="Counters">
        <SheetScene place="counts" />
        <List />
      </Sheet>
      <Sheet name="counter" id="counter-modal" label="Counter">
        <Board id={str(board.arg) || ''} />
      </Sheet>
      <Sheet name="counter-edit" id="counter-edit-modal" label="Make or edit a counter">
        <Editor key={str(edit.arg) || 'new'} id={str(edit.arg)} />
      </Sheet>
      <Sheet name="counter-maker" id="counter-maker-modal" label="Ask AI for a counter">
        <CounterMaker
          key={start || 'maker'}
          counterId={str(maker.arg)}
          start={start}
          onDone={(saved) => {
            ui.close('counter-maker');
            if (saved) ui.open('counter', saved);
          }}
        />
      </Sheet>
    </>
  );
}
