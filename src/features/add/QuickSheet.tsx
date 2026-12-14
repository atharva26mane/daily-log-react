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
import { Chip, Chips, Icon, ListRowCard, Tile, TileGrid, haptic } from '../../components/kit';
import { AiMark } from '../ai/assets.svg';
import { buzz } from '../ai/fx';
import { activeDay } from '../ai/world';
import type { EntryArg } from './EntrySheet';
import { TILES } from './tiles';
import { CafRow, FavRow } from '../track/QuickTrack';
import './add.css';
import { setData } from '../../app/actions';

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
  setData({ ...store.data, [key]: [...list, quickWaterEntry(ml, now)] });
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
    weight: ['weight'],
    meds: ['meds'],
    habits: ['habits'],
  };
  const g = go[a];
  if (g) after(() => ui.open(g[0], g[1] === undefined ? true : g[1]));
}

function QuickBody() {
  const s = useStore();
  const [text, setText] = useState('');
  const ref = useRef<HTMLSpanElement>(null);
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
      <span ref={ref} hidden></span>
      <section className="r2-ask" aria-label="Ask AI">
        <div className="r2-ask-top">
          <AiMark />
          <div>
            <h3 className="ds-h3">Ask AI</h3>
            <p className="ds-text-2">
              Say it the way you would to a friend. It logs, plans, adds to-dos and sets reminders.
            </p>
          </div>
        </div>
        <form
          className="ds-ai-bar"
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
            className="ds-icon-btn ds-ai-mic"
            aria-label="Speak"
            onClick={() => {
              haptic('tap');
              after(() => ui.open('ai', { mic: true }));
            }}
          >
            <Icon name="mic" />
          </button>
          <button
            type="submit"
            className="go ds-icon-btn ds-ai-send"
            aria-label="Send to AI"
            onClick={() => haptic('success')}
          >
            <Icon name="send" fill />
          </button>
        </form>
        <Chips scroll id="qa-sugg">
          {SUGG.map((t) => (
            <Chip variant="suggest" key={t} onClick={() => ask(t)}>
              {t}
            </Chip>
          ))}
        </Chips>
      </section>
      <ListRowCard
        id="qa-sig"
        className="r2-sig"
        icon="thermometer"
        color="var(--cat-body)"
        title="Track signal"
        sub="Urine, headache, tiredness, mood, cravings. Get tips right away."
        onClick={() => after(() => ui.open('signal'))}
      />
      <h4 className="r2-h">Quick</h4>
      <TileGrid>
        {TILES.map(([go, label, icon, c]) => (
          <Tile
            key={go}
            className="qa-t"
            data-qa={go}
            icon={icon}
            label={label}
            color={c}
            sub={go === 'water' ? <span id="qa-sub-water">{sip + ' ml'}</span> : undefined}
            onClick={() => act(go)}
          />
        ))}
      </TileGrid>
      <FavRow onDone={close} />
      <CafRow onDone={close} />
      <h4 className="r2-h">Log by category</h4>
      <Chips id="qa-cats">
        {cats.map((c) => (
          <Chip
            key={c.id}
            className="qa-cat"
            data-cat={c.id}
            dot={categoryColor(st, c.id)}
            onClick={() => after(() => openEntry({ pick: c.id }))}
          >
            {c.name}
          </Chip>
        ))}
      </Chips>
    </>
  );
}

export function QuickSheet() {
  return (
    <Overlay name="add" id="qa-modal" label="Quick add" sheetClass="qa-sheet r2-sheet">
      <QuickBody />
    </Overlay>
  );
}
