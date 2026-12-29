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
import { getTodayKey, shortDate, weekdayLong } from '../../lib/time/day';
import { Button, Chip, Chips, Icon } from '../../components/kit';
import { favAdd, favMeals, favRemove, favSorted, favUsed, isFav } from '../../lib/track/favs';
import { buzz } from '../ai/fx';
import { activeDay, aiClient, aiOn } from '../ai/world';
import { deleteById } from '../today/actions';
import { useDraft } from '../states/draft';
import { useWorldLook } from './world/look';
import { WorldScene } from './world/Scene';
import './add.css';
import './worlds.css';
import { setData, setSettings } from '../../app/actions';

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
  /** The sheet was opened for the current day (so it follows the day change at 4 AM). */
  onToday: boolean;
}

function init(a: EntryArg): Init {
  const day = a.day || activeDay();
  const st = categoryState(store.settings);
  const base = {
    ok: true,
    day,
    editId: null,
    text: '',
    time: defaultEntryTime(),
    placeholder: DEFAULT_PH,
    onToday: day === getTodayKey(),
  };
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
  const world = useWorldLook();
  const [first] = useState(() => init(a));
  // a new line is kept as a draft until it is saved; an entry being edited keeps its own text
  const [draft, setDraft, clearDraft] = useDraft('add-entry' + (a.cat ? '-' + a.cat : '') + '-' + first.day);
  const [edited, setEdited] = useState(first.text);
  const text = first.editId ? edited : draft;
  const [error, setError] = useState('');
  const setText = (v: string) => {
    if (busy.current) return; // the line being sorted does not change
    setError('');
    (first.editId ? setEdited : setDraft)(v);
  };
  const [cat, setCat] = useState(() =>
    !first.locked && text ? detectCategory(text, categoryState(store.settings)) : first.cat,
  );
  const [time, setTime] = useState(first.time);
  const timeTouched = useRef(false);
  const [locked, setLocked] = useState(first.locked);
  const [tag, setTag] = useState(first.tag);
  const [sorting, setSorting] = useState(false);
  const busy = useRef(false);
  const inp = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const dayName = first.day === getTodayKey() ? '' : weekdayLong(first.day) + ' ' + shortDate(first.day);
  const st = categoryState(s.settings);
  const cats = visibleCategories(st);
  const adding = !first.editId;
  // "Again": your most used lines (only the forced category when a card's + opened it)
  // live-ok: suggestions picked once when the sheet opens
  const [again] = useState(() => (adding ? againList(store.data, a.cat || null) : []));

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
      setError('Type what happened first.');
      inp.current?.focus();
      return;
    }
    const editId = first.editId;
    // "Sorting…" only while the AI is asked (old: not for lines sorted here)
    const asks = !editId && !locked && aiOn() && !localCat(t, st);
    busy.current = true; // rapid taps make one entry
    if (asks) setSorting(true);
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
    } catch (e) {
      busy.current = false;
      throw e;
    } finally {
      if (asks) setSorting(false);
    }
    // closed while sorting (Cancel, back, drag): nothing is saved and the draft stays
    if (!alive.current || !ui.isOpen('entry')) return;
    if (!r.save) {
      busy.current = false;
      setLocked(true);
      setTag('');
      toast(r.toast);
      return;
    }
    // a sheet left open overnight: an untouched day and time mean now
    const fresh = !editId && !timeTouched.current;
    const day = fresh && first.onToday ? getTodayKey() : first.day;
    const tm = ((fresh ? '' : time) || defaultEntryTime()) as string;
    if (editId && !getDayEntries(store.data, day).some((e) => e.id === editId)) {
      ui.close('entry');
      toast('That entry is no longer there');
      return;
    }
    setCat(r.cat);
    setData(
      editId
        ? updateEntry(store.data, day, editId, { text: t, cat: r.cat, time: tm })
        : addEntry(store.data, day, makeEntry(t, r.cat, tm)),
    );
    const fav = !editId && favMeals(store.settings).find((f) => f.text.trim().toLowerCase() === t.toLowerCase());
    if (fav) {
      setSettings(favUsed(store.settings, fav.id, Date.now()));
    }
    buzz(10);
    if (!editId) clearDraft();
    ui.close('entry');
    const to = day === getTodayKey() ? '' : ' to ' + weekdayLong(day) + ' ' + shortDate(day);
    const done = r.toastAfter || (editId ? 'Saved' : 'Added') + to;
    // one toast shows at a time, so the AI note goes in the same one
    toast(r.toastBefore ? done + '. ' + r.toastBefore : done);
  };

  return (
    <>
      {world && <WorldScene world={world} kind="strip" />}
      <h2 className="ds-h2 r2-title" id="modal-title">
        {adding ? 'Add entry' : 'Edit entry'}
      </h2>
      {dayName ? (
        <p className="ds-help" id="entry-day">
          For {dayName}
        </p>
      ) : null}

      <div className={'ds-field' + (error ? ' is-error' : '')}>
        <label className="ds-label" htmlFor="entry-text-input">
          What happened?
        </label>
        <input
          id="entry-text-input"
          className="ds-input"
          type="text"
          autoComplete="off"
          placeholder={first.placeholder}
          ref={inp}
          value={text}
          readOnly={sorting}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'entry-text-error' : undefined}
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
        {error ? (
          <span className="ds-help" id="entry-text-error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
      {cat === 'food' && text.trim() ? (
        <Button
          variant="ghost"
          id="entry-fav"
          aria-pressed={isFav(s.settings, text)}
          onClick={() => {
            const t = text.trim();
            const f = favMeals(store.settings).find((x) => x.text.trim().toLowerCase() === t.toLowerCase());
            setSettings(f ? favRemove(store.settings, f.id) : favAdd(store.settings, t, Date.now()));
            buzz(8);
          }}
        >
          <Icon name="star" fill={isFav(s.settings, text)} />
          {isFav(s.settings, text) ? 'In favourite meals' : 'Add to favourite meals'}
        </Button>
      ) : null}
      {adding && cat === 'food' && favMeals(s.settings).length ? (
        <div className="ds-field" id="entry-favs">
          <span className="ds-label">Favourite meals</span>
          <Chips>
            {favSorted(s.settings).map((f) => (
              <Chip
                key={f.id}
                data-fav={f.id}
                onClick={() => {
                  setText(f.text);
                  pickCat('food');
                  buzz(8);
                  inp.current?.focus();
                }}
              >
                {f.text}
              </Chip>
            ))}
          </Chips>
        </div>
      ) : null}
      {again.length ? (
        <div className="ds-field" id="entry-again">
          <span className="ds-label">Again</span>
          <Chips>
            {again.map((it, i) => (
              <Chip
                key={i}
                data-again=""
                data-cat={it.cat}
                onClick={() => {
                  setText(it.text);
                  pickCat(it.cat);
                  buzz(8);
                  inp.current?.focus();
                }}
              >
                {it.text}
              </Chip>
            ))}
          </Chips>
        </div>
      ) : null}

      <div className="ds-field">
        <label className="ds-label" htmlFor="entry-cat-select">
          Category{' '}
          <span id="auto-tag" className="r2-auto">
            {tag}
          </span>
        </label>
        <select id="entry-cat-select" hidden value={cat} onChange={(e) => pickCat(e.target.value)}>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="ds-chips" role="radiogroup" aria-label="Category">
          {cats.map((c) => {
            const on = locked && c.id === cat;
            return (
              <Chip
                key={c.id}
                role="radio"
                aria-checked={on}
                data-v={c.id}
                onClick={() => {
                  pickCat(c.id);
                  buzz(8);
                }}
              >
                {c.name}
              </Chip>
            );
          })}
        </div>
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="entry-time-input">
          Time
        </label>
        <input
          id="entry-time-input"
          className="ds-input"
          type="time"
          value={time}
          onChange={(e) => {
            timeTouched.current = true;
            setTime(e.target.value);
          }}
        />
      </div>

      <div className="r2-actions">
        {adding ? null : (
          <Button
            id="delete-entry-btn"
            variant="danger"
            haptic="warn"
            onClick={() => {
              const id = first.editId;
              if (!id) return;
              ui.close('entry');
              deleteById(id, first.day);
            }}
          >
            Delete
          </Button>
        )}
        <Button id="cancel-entry-btn" variant="outline" onClick={() => ui.close('entry')}>
          Cancel
        </Button>
        <Button id="save-entry-btn" variant="primary" haptic="success" disabled={sorting} onClick={() => void save()}>
          {sorting ? 'Sorting' : 'Save'}
        </Button>
      </div>
    </>
  );
}

export function EntrySheet() {
  const { arg } = useSheet<EntryArg | true>('entry');
  const a: EntryArg = arg && arg !== true ? arg : {};
  return (
    <Overlay name="entry" id="entry-modal" labelledBy="modal-title" sheetClass="r2-sheet r2-entry">
      <EntryBody key={[a.day, a.id, a.cat, a.pick].join('|')} a={a} />
    </Overlay>
  );
}
