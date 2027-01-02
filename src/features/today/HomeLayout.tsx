// Home, part 3 of "Simpler screens and More tab": the Today strip under the scene card, and Customise Home
// (show, hide and reorder the cards; saved in the synced settings). Rules: src/design/RULES.md.
import { useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { patchSettings } from '../../app/actions';
import { readLook } from '../../app/body';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { BottomSheet, Button, haptic, Icon, IconButton, pop, Switch } from '../../components/kit';
import { todayWater } from '../../lib/home/inputs';
import {
  HOME_CARD_NAMES,
  HOME_CARD_SUBS,
  HOME_CARDS,
  homeLayout,
  isDefaultLayout,
  moveCard,
  showCard,
  type HomeCardId,
  type HomeLayout,
} from '../../lib/home/layout';
import { todayStrip } from '../../lib/home/todayStrip';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { openTodos } from '../todos/model';

function tap(e: { currentTarget: HTMLElement }) {
  pop(e.currentTarget);
  haptic('tap');
}

/** Today strip (#hx-today): water % of goal, to-dos done/total, last night's sleep. Each one opens its place. */
export function TodayStrip() {
  useStore();
  const now = new Date();
  const t = todayStrip({
    key: getTodayKey(now),
    now,
    data: store.data,
    settings: store.settings,
    waterMl: todayWater(store.data, now),
    goalMl: store.waterTarget,
  });
  return (
    <section className="ds-card hx-today" id="hx-today" aria-label="Today at a glance">
      <button
        type="button"
        className="hx-ts"
        id="hx-ts-water"
        aria-label={'Water: ' + t.water + ' ' + t.waterSub}
        style={{ '--ts-c': 'var(--cat-water)', '--ts-p': String(t.waterPct) } as CSSProperties}
        onClick={(e) => {
          tap(e);
          ui.setTab('water');
        }}
      >
        <span className="hx-ts-ic" aria-hidden="true">
          <Icon name="drop" />
        </span>
        <b className="hx-ts-v">{t.water}</b>
        <span className="hx-ts-l">{t.waterSub}</span>
        <span className="hx-ts-bar" aria-hidden="true">
          <i></i>
        </span>
      </button>
      <button
        type="button"
        className="hx-ts"
        id="hx-ts-todos"
        aria-label={'To-dos: ' + t.todos + ' ' + t.todosSub}
        style={{ '--ts-c': 'var(--accent)' } as CSSProperties}
        onClick={(e) => {
          tap(e);
          openTodos();
        }}
      >
        <span className="hx-ts-ic" aria-hidden="true">
          <Icon name="check-circle" />
        </span>
        <b className="hx-ts-v">{t.todos}</b>
        <span className="hx-ts-l">{t.todosSub}</span>
      </button>
      <button
        type="button"
        className="hx-ts"
        id="hx-ts-sleep"
        aria-label={'Sleep: ' + t.sleep + ' ' + t.sleepSub}
        data-logged={t.sleepLogged ? '1' : ''}
        style={{ '--ts-c': 'var(--cat-sleep)' } as CSSProperties}
        onClick={(e) => {
          tap(e);
          ui.open('welcome', 2);
        }}
      >
        <span className="hx-ts-ic" aria-hidden="true">
          <Icon name="moon" />
        </span>
        <b className="hx-ts-v">{t.sleep}</b>
        <span className="hx-ts-l">{t.sleepSub}</span>
      </button>
    </section>
  );
}

function save(l: HomeLayout) {
  patchSettings({ homeLayout: { order: l.order.slice(), hidden: l.hidden.slice() } });
}

/** One row of the Customise Home sheet: name, show switch, move up / down. */
function CardRow({ id, l, i }: { id: HomeCardId; l: HomeLayout; i: number }) {
  const on = !l.hidden.includes(id);
  return (
    <li className="hc-row" data-card={id}>
      <span className="hc-main">
        <span className="hc-name">{HOME_CARD_NAMES[id]}</span>
        <span className="hc-sub">{HOME_CARD_SUBS[id]}</span>
      </span>
      <IconButton
        icon="arrow-up"
        variant="plain"
        label={'Move ' + HOME_CARD_NAMES[id] + ' up'}
        className="hc-up"
        disabled={i === 0}
        onClick={() => save(moveCard(l, id, -1))}
      />
      <IconButton
        icon="arrow-down"
        variant="plain"
        label={'Move ' + HOME_CARD_NAMES[id] + ' down'}
        className="hc-down"
        disabled={i === HOME_CARDS.length - 1}
        onClick={() => save(moveCard(l, id, 1))}
      />
      <Switch
        label={'Show ' + HOME_CARD_NAMES[id]}
        className="hc-sw"
        checked={on}
        onChange={(v) => save(showCard(l, id, v))}
      />
    </li>
  );
}

/** "Customise Home" at the bottom of Home, and its sheet. */
export function CustomiseHome() {
  const { settings } = useStore();
  const [open, setOpen] = useState(false);
  const l = homeLayout(settings);
  // the living worlds zoom their whole page: the sheet goes outside it, so it has its real size and lies over the tabs
  const place = (sheet: ReactElement) => (readLook() === 'worlds' ? createPortal(sheet, document.body) : sheet);
  return (
    <>
      <div className="hx-custom">
        <Button variant="ghost" icon="edit" id="hx-customise" onClick={() => setOpen(true)}>
          Customise Home
        </Button>
      </div>
      {place(
        <BottomSheet open={open} onClose={() => setOpen(false)} title="Customise Home" id="hx-custom-sheet">
          <p className="hc-hint">Show or hide each card and move it up or down. The scene card stays on top.</p>
          <ul className="hc-list" id="hc-list">
            {l.order.map((id, i) => (
              <CardRow key={id} id={id} l={l} i={i} />
            ))}
          </ul>
          <div className="hc-foot">
            {isDefaultLayout(l) && (
              <p className="hc-hint" id="hc-why">
                Reset is greyed out because this is already the default.
              </p>
            )}
            <Button
              variant="ghost"
              icon="undo"
              id="hc-reset"
              disabled={isDefaultLayout(l)}
              aria-describedby={isDefaultLayout(l) ? 'hc-why' : undefined}
              onClick={() => save({ order: [...HOME_CARDS], hidden: [] })}
            >
              Reset to default
            </Button>
          </div>
        </BottomSheet>,
      )}
    </>
  );
}
