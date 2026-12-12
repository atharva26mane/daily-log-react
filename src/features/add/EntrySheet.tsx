// Add / Edit entry (sheet 'entry', old #entry-modal ~1998-2023). Opening, saving and deleting: old ~5366-5470 and
// the listeners ~5602-5644. Category chips and "Again" chips: old ~7087-7160.
// Argument: { day?: day key (default: the day shown), id?: entry to edit, cat?: forced category (a card's + button),
// pick?: category picked first, not forced (+ sheet "Log by category") }.
import { useEffect, useRef, useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { sortOnSave } from '../../lib/ai/classify';
import {
  categoryState,
  detectCategory,
  findCategory,
  localCat,
  visibleCategories,
} from '../../lib/categories/categories';
import {
  addEntry,
  againList,
  canEdit,
  defaultEntryTime,
  getDayEntries,
  makeEntry,
  updateEntry,
  VIEW_ONLY_MSG,
} from '../../lib/entries/entries';
import { store } from '../../lib/storage/store';
import { buzz } from '../ai/fx';
import { activeDay, aiClient, aiOn } from '../ai/world';
import { deleteById } from '../today/actions';

export interface EntryArg {
  day?: string;
  id?: string;
  cat?: string;
  pick?: string;
}

const DEFAULT_PH = 'e.g. water 200 or idli 3 sambar';

interface Init {
  ok: boolean;
  day: string;
  editId: string | null;
  text: string;
  cat: string;
  time: string;
  locked: boolean;
  tag: string;
  placeholder: string;
}

function init(a: EntryArg): Init {
  const day = a.day || activeDay();
  const st = categoryState(store.settings);
  const base = { ok: true, day, editId: null, text: '', time: defaultEntryTime(), placeholder: DEFAULT_PH };
  if (!canEdit(day)) return { ...base, ok: false, cat: 'food', locked: false, tag: '' };
  if (a.id) {
    const item = getDayEntries(store.data, day).find((e) => e.id === a.id);
    if (!item) return { ...base, ok: false, cat: 'food', locked: false, tag: '' };
    return {
      ...base,
      editId: a.id,
      text: item.text,
      cat: item.cat,
      time: item.time || defaultEntryTime(),
      locked: true,
      tag: '',
    };
  }
  if (a.cat) {
    const fc = findCategory(st, a.cat);
    return {
      ...base,
      cat: a.cat,
      locked: true,
      tag: '',
      placeholder: fc && fc.hint ? fc.name + ': ' + fc.hint : 'Type a line',
    };
  }
  if (a.pick) return { ...base, cat: a.pick, locked: true, tag: '' };
  return { ...base, cat: 'food', locked: false, tag: aiOn() ? '(AI will pick)' : '(auto)' };
}

function EntryBody({ a }: { a: EntryArg }) {
  const s = useStore();
  const [first] = useState(() => init(a));
  const [text, setText] = useState(first.text);
  const [cat, setCat] = useState(first.cat);
  const [time, setTime] = useState(first.time);
  const [locked, setLocked] = useState(first.locked);
  const [tag, setTag] = useState(first.tag);
  const [sorting, setSorting] = useState(false);
  const busy = useRef(false);
  const inp = useRef<HTMLInputElement>(null);
  const st = categoryState(s.settings);
  const cats = visibleCategories(st);
  const adding = !first.editId;
  // "Again": your most used lines (only the forced category when a card's + opened it)
  const [again] = useState(() => (adding ? againList(store.data, /:/.test(first.placeholder) ? first.cat : null) : []));

  useEffect(() => {
    if (!first.ok) {
      if (!canEdit(first.day)) toast(VIEW_ONLY_MSG);
      ui.close('entry');
      return;
    }
    const t = setTimeout(() => inp.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [first]);

  const pickCat = (v: string) => {
    setCat(v);
    setLocked(true);
    setTag('');
  };

  const save = async () => {
    if (busy.current) return;
    const t = text.trim();
    if (!t) {
      inp.current?.focus();
      return;
    }
    const day = first.day;
    const editId = first.editId;
    const tm = (time || defaultEntryTime()) as string;
    // "Sorting…" only while the AI is asked (old: not for lines sorted here)
    const asks = !editId && !locked && aiOn() && !localCat(t, st);
    if (asks) {
      busy.current = true;
      setSorting(true);
    }
    let r: Awaited<ReturnType<typeof sortOnSave>>;
    try {
      r = await sortOnSave({
        text: t,
        editing: !!editId,
        manualLocked: locked,
        selectedCat: cat,
        st,
        client: aiClient,
      });
    } finally {
      busy.current = false;
      if (asks) setSorting(false);
    }
    if (!r.save) {
      setLocked(true);
      setTag('');
      toast(r.toast);
      return;
    }
    if (r.toastBefore) toast(r.toastBefore);
    setCat(r.cat);
    store.data = editId
      ? updateEntry(store.data, day, editId, { text: t, cat: r.cat, time: tm })
      : addEntry(store.data, day, makeEntry(t, r.cat, tm));
    store.saveData();
    buzz(10);
    ui.close('entry');
    if (r.toastAfter) toast(r.toastAfter);
  };

  return (
    <>
      <h2 className="sheet-title" id="modal-title">
        {adding ? 'Add entry' : 'Edit entry'}
      </h2>

      <label className="field-label" htmlFor="entry-text-input">
        What happened?
      </label>
      <input
        id="entry-text-input"
        className="text-input"
        type="text"
        autoComplete="off"
        placeholder={first.placeholder}
        ref={inp}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          if (!locked) {
            setCat(detectCategory(v, st));
            setTag('(auto)');
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          }
        }}
      />
      <div className="field-label again-label" hidden={!again.length}>
        Again
      </div>
      <div className="again-chips" hidden={!again.length}>
        {again.map((it, i) => (
          <button
            type="button"
            key={i}
            className="achip"
            data-cat={it.cat}
            onClick={() => {
              setText(it.text);
              pickCat(it.cat);
              buzz(8);
              inp.current?.focus();
            }}
          >
            {it.text}
          </button>
        ))}
      </div>

      <div className="row-2">
        <div>
          <label className="field-label" htmlFor="entry-cat-select">
            Category{' '}
            <span id="auto-tag" className="auto-tag">
              {tag}
            </span>
          </label>
          <select id="entry-cat-select" className="select-input" value={cat} onChange={(e) => pickCat(e.target.value)}>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="cat-chips" role="radiogroup">
            {cats.map((c) => {
              const on = locked && c.id === cat;
              return (
                <button
                  type="button"
                  key={c.id}
                  className={'cchip' + (on ? ' on' : '')}
                  role="radio"
                  aria-checked={on}
                  data-v={c.id}
                  onClick={() => {
                    pickCat(c.id);
                    buzz(8);
                  }}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="entry-time-input">
            Time
          </label>
          <input
            id="entry-time-input"
            className="time-input"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
      </div>

      <div className="sheet-actions">
        <button
          className="btn-delete"
          id="delete-entry-btn"
          style={{ display: adding ? 'none' : 'block' }}
          onClick={() => {
            const id = first.editId;
            if (!id) return;
            ui.close('entry');
            deleteById(id, first.day);
          }}
        >
          Delete
        </button>
        <button className="btn-cancel" id="cancel-entry-btn" onClick={() => ui.close('entry')}>
          Cancel
        </button>
        <button className="btn-save" id="save-entry-btn" disabled={sorting} onClick={() => void save()}>
          {sorting ? 'Sorting…' : 'Save'}
        </button>
      </div>
    </>
  );
}

export function EntrySheet() {
  const { arg } = useSheet<EntryArg | true>('entry');
  const a: EntryArg = arg && arg !== true ? arg : {};
  return (
    <Overlay name="entry" id="entry-modal" labelledBy="modal-title">
      <EntryBody key={[a.day, a.id, a.cat, a.pick].join('|')} a={a} />
    </Overlay>
  );
}
