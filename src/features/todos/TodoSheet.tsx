// The to-do sheet (#todo-modal): add form with When + alert time, groups Overdue / Today / Tomorrow / This week /
// Later, open a row to move or delete it, Show done. Ports the static markup (index.html ~2137-2152) and
// `row(t, today, false)`, `renderSheet`, `openSheet`, the click handler, the time input and the form submit (~7622-7716).
import { useRef, useState, type FormEvent } from 'react';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { getTodayKey } from '../../lib/time/day';
import { WHEN, rowTags, timeChipLabel, todoSheet, type TodoItem } from '../../lib/todos';
import { IcCheck, IcClock } from './icons';
import { Button, Icon, haptic } from '../../components/kit';
import { SheetHead } from '../../components/kit';
import { useWorldLook } from '../add/world/look';
import { WorldScene } from '../add/world/Scene';
import { useSwipe } from './TodoCard';
import { useDraft } from '../states/draft';
import './todos.css';
import './worlds.css';
import {
  addFromSheet,
  deleteFromSheet,
  doubleTap,
  drawnDone,
  getShowDone,
  moveFromSheet,
  setShowDone,
  shownTodos,
  swipeDelete,
  tickTodo,
  useTodoView,
  vibrate,
} from './model';

export interface TodosArg {
  /** open this row (Home swipe right) */
  edit?: string;
}

function SheetRow({
  t,
  today,
  open,
  pop,
  world,
  onText,
  onMove,
  onDel,
}: {
  t: TodoItem;
  today: string;
  open: boolean;
  pop: boolean;
  /** the living worlds: a real checkbox for screen readers */
  world: boolean;
  onText: () => void;
  onMove: (to: string) => void;
  onDel: () => void;
}) {
  const tags = rowTags(t, today);
  return (
    <li className={'td-row' + (pop ? ' pop' : '') + (open ? ' open' : '')} data-id={t.id}>
      <div className={'td-item' + (drawnDone(t) ? ' is-done' : '')}>
        <button
          className="td-check"
          type="button"
          aria-label={world ? t.text : t.done ? 'Mark not done' : 'Mark done'}
          role={world ? 'checkbox' : undefined}
          aria-checked={world ? drawnDone(t) : undefined}
          aria-describedby={world ? undefined : 'td-sheet-text-' + t.id}
          onClick={() => {
            if (doubleTap('tick:' + t.id)) return;
            haptic(t.done ? 'tap' : 'success');
            tickTodo(t.id);
          }}
        >
          <IcCheck />
        </button>
        <span
          className="td-text"
          id={'td-sheet-text-' + t.id}
          data-open="1"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={onText}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            onText();
          }}
        >
          {t.text}
        </span>
        {tags.overdue && <span className="td-tag late">Overdue</span>}
        {tags.daily && <span className="td-tag daily">Daily</span>}
        {tags.time && <span className="td-tag">{tags.time}</span>}
      </div>
      <div className="td-edit">
        <div className="td-mv">
          {WHEN.map((w) => (
            <button
              key={w[0]}
              type="button"
              data-move={w[0]}
              className={'ds-chip' + (tags.activeWhen === w[0] ? ' on' : '')}
              aria-pressed={tags.activeWhen === w[0]}
              onClick={() => {
                haptic('tap');
                onMove(w[0]);
              }}
            >
              {w[1]}
            </button>
          ))}
        </div>
        <Button variant="danger" icon="trash" className="td-del" data-del="1" haptic="warn" onClick={onDel}>
          Delete
        </Button>
      </div>
    </li>
  );
}

function SheetBody() {
  useStore();
  useTodoView();
  const world = useWorldLook();
  const list = useRef<HTMLDivElement>(null);
  const arg = ui.arg<TodosArg>('todos');
  const [seen, setSeen] = useState(arg);
  const [whenSel, setWhen] = useState('today');
  const [timeSel, setTime] = useState('');
  const [openId, setOpenId] = useState<string | null>(arg && typeof arg === 'object' ? arg.edit || null : null);
  const [popId, setPop] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft, clearDraft] = useDraft('todo-new');
  const [error, setError] = useState('');
  const addedAt = useRef(0);
  // Opened again (old openSheet): reset the form and the open row.
  if (arg !== seen) {
    setSeen(arg);
    setWhen('today');
    setTime('');
    setError('');
    setOpenId(arg && typeof arg === 'object' ? arg.edit || null : null);
  }

  useSwipe(list, world ? '.td-row[data-id]' : '.wa-none', (id) => {
    setPop(null);
    setOpenId(id);
  });

  const now = new Date();
  const today = getTodayKey(now);
  const showDone = getShowDone();
  const v = todoSheet(shownTodos(), now, showDone);
  const close = () => ui.close('todos');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const inp = input.current as HTMLInputElement;
    const val = inp.value.trim();
    if (!val) {
      // the second tap of a double tap on + finds the box already empty: no error for that
      if (Date.now() - addedAt.current > 600) setError('Write a to-do first.');
      inp.focus();
      return;
    }
    const t = addFromSheet(val, whenSel, timeSel);
    setPop(t ? t.id : null);
    inp.value = '';
    clearDraft();
    addedAt.current = Date.now();
    setError('');
    setTime('');
    inp.focus();
    vibrate(10);
  };
  const row = (x: TodoItem) => (
    <SheetRow
      key={x.id}
      t={x}
      today={today}
      open={openId === x.id}
      pop={popId === x.id}
      world={!!world}
      onText={() => {
        setPop(null);
        setOpenId(openId === x.id ? null : x.id);
      }}
      onMove={(to) => {
        setPop(null);
        setOpenId(null);
        moveFromSheet(x.id, to);
      }}
      onDel={() => {
        setPop(null);
        setOpenId(null);
        // the living worlds: the same Undo bar as a swipe (an every-day one must also stop repeating)
        if (world && !x.daily) swipeDelete(x.id);
        else deleteFromSheet(x.id);
      }}
    />
  );

  return (
    <>
      {world && <WorldScene world={world} kind="strip" />}
      <SheetHead title="To-do" closeId="td-close" closeLabel="Done" onClose={close} />
      <form id="td-form" className="td-form" autoComplete="off" onSubmit={submit}>
        <div className="td-inputrow">
          <input
            ref={input}
            id="td-input"
            className="td-field"
            type="text"
            maxLength={140}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError('');
            }}
            aria-label="New to-do"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'td-input-error' : undefined}
            enterKeyHint="done"
            placeholder="What do you want to get done?"
          />
          <button
            className="td-addbtn ds-icon-btn ds-icon-btn--accent"
            type="submit"
            aria-label="Add to-do"
            onClick={() => haptic('tap')}
          >
            <Icon name="plus" />
          </button>
        </div>
        {error && (
          <div className="td-error" id="td-input-error" role="alert">
            {error}
          </div>
        )}
        <div className="td-when" id="td-when" role="radiogroup" aria-label="When">
          {WHEN.map((w) => (
            <button
              key={w[0]}
              type="button"
              role="radio"
              className="ds-chip"
              data-when={w[0]}
              aria-checked={whenSel === w[0]}
              onClick={() => {
                haptic('tick');
                setPop(null);
                setWhen(w[0]);
              }}
            >
              {w[1]}
            </button>
          ))}
        </div>
        <div className="td-timerow">
          <label className={'td-timechip' + (timeSel ? ' set' : '')} id="td-timechip">
            <IcClock />
            <span id="td-time-label">{timeChipLabel(timeSel)}</span>
            <input
              id="td-time"
              type="time"
              aria-label="Alert time"
              value={timeSel}
              onChange={(e) => setTime(e.target.value || '')}
            />
          </label>
          <button
            className="td-timeclear ds-icon-btn"
            id="td-time-clear"
            type="button"
            aria-label="Remove time"
            hidden={!timeSel}
            onClick={() => {
              haptic('tap');
              setTime('');
            }}
          >
            <Icon name="x" />
          </button>
        </div>
      </form>
      <div id="td-list" className="td-sections" ref={list}>
        {v.emptyText ? (
          <div className="td-empty">{v.emptyText}</div>
        ) : (
          v.groups.map((g) => (
            <div className="td-sec" key={g.title}>
              <h3 className={g.late ? 'late' : ''}>
                {g.title} <span>{g.items.length}</span>
              </h3>
              <ul>{g.items.map(row)}</ul>
            </div>
          ))
        )}
        {v.doneToggle && (
          <Button
            variant="ghost"
            block
            className="td-doneToggle"
            id="td-done-toggle"
            onClick={() => {
              setPop(null);
              setShowDone(!showDone);
            }}
          >
            {v.doneToggle}
          </Button>
        )}
        {v.doneToggle && showDone && (
          <div className="td-sec">
            <ul>{v.done.map(row)}</ul>
          </div>
        )}
      </div>
    </>
  );
}

/** The sheet itself; mounted by TodosLayer. Open it with ui.open('todos'). */
export function TodoSheet() {
  const { open } = useSheet('todos');
  return (
    <Overlay name="todos" id="todo-modal" sheetClass="todo-sheet r5-sheet" label="To-do list">
      {open && <SheetBody />}
    </Overlay>
  );
}
