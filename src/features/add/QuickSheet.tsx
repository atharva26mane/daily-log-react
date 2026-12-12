// The + sheet (sheet 'add', old #qa-modal): Ask AI box with suggestions, the Track signal card, Quick tiles and
// Log by category. Old quick-sheet script ~2540-2630, Track signal card ~13110-13112.
import { useEffect, useRef, useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { canEdit, VIEW_ONLY_MSG } from '../../lib/entries/entries';
import { categoryColor, categoryState, visibleCategories } from '../../lib/categories/categories';
import { store } from '../../lib/storage/store';
import { quickWaterEntry, quickWaterToast } from '../../lib/water/quick';
import { nextList } from '../../lib/waterPlan/v1/today';
import { AiMark } from '../ai/assets.svg';
import { buzz } from '../ai/fx';
import { activeDay } from '../ai/world';
import { Ic, TILES } from './icons.svg';
import type { EntryArg } from './EntrySheet';

export const SUGG = [
  'Drank 500 ml water',
  'Add to-do: call home at 7 pm',
  'Every day: vitamins at 9 am',
  'Remind me to sleep at 11',
  'How is my day going?',
];

/** Next sip of the water plan, or 250 ml (old nextSip). */
export function nextSip(now: Date = new Date()): number {
  try {
    const n = nextList({ data: store.data, settings: store.settings, now }, 1);
    if (n && n[0] && n[0][1] > 0) return Math.round(n[0][1]);
  } catch {
    /* ignore */
  }
  return 250;
}

/** Old addQuickWater(ml): "water N ml" now, on the day shown. */
function addQuickWater(ml: number) {
  const now = new Date();
  const key = activeDay(now);
  const list = Array.isArray(store.data[key]) ? store.data[key] : [];
  store.data = { ...store.data, [key]: [...list, quickWaterEntry(ml, now)] };
  store.saveData();
  toast(quickWaterToast(ml));
}

const close = () => ui.close('add');
/** Close, then do the next thing 140 ms later (old after()). */
function after(fn: () => void) {
  close();
  setTimeout(fn, 140);
}
/** Old openAddModal: refuses on view-only days. */
function openEntry(arg: EntryArg) {
  const day = activeDay();
  if (!canEdit(day)) {
    toast(VIEW_ONLY_MSG);
    return;
  }
  ui.open('entry', { day, ...arg });
}
function act(a: string) {
  if (a === 'water') {
    const ml = nextSip();
    close();
    addQuickWater(ml);
    return;
  }
  if (a === 'entry') return after(() => openEntry({}));
  const go: Record<string, [string, unknown?]> = {
    todo: ['todos'],
    reminder: ['reminders'],
    checkin: ['checkin', true],
    plans: ['plans'],
    snippets: ['snippets'],
    forest: ['forest'],
  };
  const g = go[a];
  if (g) after(() => ui.open(g[0], g[1] === undefined ? true : g[1]));
}

function QuickBody() {
  const s = useStore();
  const [text, setText] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sh = ref.current && (ref.current.closest('.sheet') as HTMLElement | null);
    if (sh) sh.scrollTop = 0;
    buzz(8);
  }, []);
  const ask = (t: string) => {
    after(() => ui.open('ai', { send: t }));
  };
  const chat = () => after(() => ui.open('ai'));
  const st = categoryState(s.settings);
  const cats = visibleCategories(st);
  const sip = nextSip();
  return (
    <>
      <div className="qa-grab" aria-hidden="true" ref={ref}></div>
      <section className="qa-ai" aria-label="Ask AI">
        <div className="qa-ai-top">
          <AiMark />
          <div>
            <h3>Ask AI</h3>
            <p>Say it the way you would to a friend. It logs, plans, adds to-dos and sets reminders.</p>
          </div>
        </div>
        <form
          className="qa-ask"
          id="qa-ask"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const v = text.trim();
            if (v) ask(v);
            else chat();
          }}
        >
          <input
            id="qa-input"
            type="text"
            enterKeyHint="send"
            placeholder="Tell me anything"
            aria-label="Message for the AI"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="button"
            id="qa-mic"
            aria-label="Speak"
            onClick={() => after(() => ui.open('ai', { mic: true }))}
          >
            <Ic n="mic" />
          </button>
          <button type="submit" className="go" aria-label="Send to AI">
            <Ic n="send" />
          </button>
        </form>
        <div className="qa-sugg" id="qa-sugg">
          {SUGG.map((t) => (
            <button type="button" key={t} onClick={() => ask(t)}>
              {t}
            </button>
          ))}
        </div>
      </section>
      <button type="button" className="qa-sig" id="qa-sig" onClick={() => after(() => ui.open('signal'))}>
        <i>
          <Ic n="pulse" />
        </i>
        <span>
          <b>Track signal</b>
          <small>Urine, headache, tiredness, mood, cravings. Get tips right away.</small>
        </span>
        <em aria-hidden="true">›</em>
      </button>
      <div className="qa-h">Quick</div>
      <div className="qa-grid">
        {TILES.map(([go, label, icon, c, i]) => (
          <button
            type="button"
            key={go}
            className="qa-t"
            data-qa={go}
            style={{ ['--qa-c' as string]: c, ['--qa-i' as string]: i }}
            onClick={() => act(go)}
          >
            <i>
              <Ic n={icon} />
            </i>
            {label}
            {go === 'water' ? <small id="qa-sub-water">{sip + ' ml'}</small> : null}
          </button>
        ))}
      </div>
      <div className="qa-h">Log by category</div>
      <div className="qa-cats" id="qa-cats">
        {cats.map((c) => (
          <button
            type="button"
            key={c.id}
            className="qa-cat"
            data-cat={c.id}
            onClick={() => after(() => openEntry({ pick: c.id }))}
          >
            <b style={{ ['--dot' as string]: categoryColor(st, c.id) }}></b>
            {c.name}
          </button>
        ))}
      </div>
    </>
  );
}

export function QuickSheet() {
  return (
    <Overlay name="add" id="qa-modal" label="Quick add" sheetClass="qa-sheet">
      <QuickBody />
    </Overlay>
  );
}
