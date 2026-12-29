// Search all entries: text, category, dates (History's search sheet). Same behaviour as before (150 ms wait while typing, runs at once on
// Enter or when the field loses focus, a category that no longer exists falls back to "All categories").
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useStore } from '../../app/useStore';
import { Button, SearchField } from '../../components/kit';
import { categoryColor, categoryName, categoryState } from '../../lib/categories/categories';
import {
  MAXRES,
  SEARCH_HINT,
  hitWhen,
  search,
  searchActive,
  searchCategories,
  searchCountText,
} from '../../lib/history';
import { StateView } from '../states/StateView';
import { keep } from './keep';
import { openDay } from './openDay';

const cVar = (c: string) => ({ '--c': c }) as CSSProperties;

export function SearchPanel() {
  const s = useStore();
  const cats = categoryState(s.settings);
  const choice = searchCategories(cats.categories, s.data);
  const [q, setQ] = useState(keep.q);
  const [qRun, setQRun] = useState(keep.q);
  const [cat0, setCat] = useState(keep.cat);
  const [from, setFrom] = useState(keep.from);
  const [to, setTo] = useState(keep.to);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const cat = cat0 && choice.some((c) => c.id === cat0) ? cat0 : '';
  keep.q = q;
  keep.cat = cat;
  keep.from = from;
  keep.to = to;
  const runNow = (v: string) => {
    clearTimeout(timer.current);
    setQRun(v);
  };
  const on = searchActive(qRun, cat, from, to);
  const r = on ? search(s.data, qRun, cat, from, to) : [];
  const none = on && !r.length;
  const clear = () => {
    setQ('');
    runNow('');
    setCat('');
    setFrom('');
    setTo('');
  };
  return (
    <div id="p5-search" className="hist-sheet-body" role="search" aria-label="Search entries">
      <div className="hist-fields">
        <SearchField
          id="p5-q"
          label="Search all entries"
          placeholder="Search all entries"
          enterKeyHint="search"
          autoComplete="off"
          value={q}
          onChange={(v) => {
            setQ(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setQRun(v), v ? 150 : 0);
          }}
          onBlur={(e) => runNow(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') runNow((e.target as HTMLInputElement).value);
          }}
        />
        <select
          id="p5-cat"
          className="ds-input"
          aria-label="Category"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
        >
          <option value="">All categories</option>
          {choice.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name + (c.hidden ? ' (hidden)' : '')}
            </option>
          ))}
        </select>
        <div className="hist-two">
          <div className="ds-field">
            <label className="ds-label" htmlFor="p5-from">
              From
            </label>
            <input
              id="p5-from"
              className="ds-input"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="p5-to">
              To
            </label>
            <input id="p5-to" className="ds-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </div>
      <p className="hist-note" id="p5-count" aria-live="polite" style={{ marginTop: 0 }}>
        {on ? searchCountText(r.length) : SEARCH_HINT}
      </p>
      <div id="p5-results" className="hist-results">
        {r.slice(0, MAXRES).map((x) => (
          <button
            type="button"
            className="hist-row"
            data-open={x.k}
            data-id={x.e.id}
            key={x.k + '/' + x.e.id}
            onClick={() => openDay(x.k, x.e.id)}
          >
            <span className="hist-meta">
              <span>{hitWhen(x.k)}</span>
              {x.e.time ? <span>{x.e.time}</span> : null}
              <span className="hist-cat" style={cVar(categoryColor(cats, x.e.cat))}>
                <i />
                {categoryName(cats, x.e.cat)}
              </span>
            </span>
            <span className="hist-tx">{x.e.text}</span>
          </button>
        ))}
      </div>
      {none && <StateView kind="noResults" action={{ label: 'Clear search', onClick: clear }} />}
      {on && !none && (
        <Button variant="ghost" id="p5-clear" className="hist-card-act" onClick={clear}>
          Clear search
        </Button>
      )}
    </div>
  );
}
