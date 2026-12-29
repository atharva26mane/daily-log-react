// The + sheet's Quick tiles (ask "Simpler screens and More tab", part 5): logging only. The tiles the user picked,
// in their order; the rest under a "More" row. Edit picks the tiles and their order (saved in the synced settings).
// Caffeine opens its four drinks right under the tiles. Rules: src/design/RULES.md.
import { useState } from 'react';
import { patchSettings } from '../../app/actions';
import { useStore } from '../../app/useStore';
import { Button, haptic, Icon, IconButton, Switch, Tile, TileGrid } from '../../components/kit';
import {
  isDefaultPlus,
  movePlusTile,
  PLUS_TILE_LOOK,
  PLUS_TILES,
  plusLayout,
  plusSplit,
  showPlusTile,
  type PlusLayout,
  type PlusTileId,
} from '../../lib/plus/tiles';
import { CafRow } from '../track/QuickTrack';
import { useWorldLook } from './world/look';
import { ObjectTile } from './world/objects';

function save(l: PlusLayout) {
  patchSettings({ plusTiles: { order: l.order.slice(), shown: l.shown.slice() } });
}

function EditRow({ id, l, i }: { id: PlusTileId; l: PlusLayout; i: number }) {
  const [label, icon, color] = PLUS_TILE_LOOK[id];
  return (
    <li className="qa-ed-row" data-qa-ed={id}>
      <span className="qa-ed-ic" style={{ color }} aria-hidden="true">
        <Icon name={icon} />
      </span>
      <span className="qa-ed-name">{label}</span>
      <IconButton
        icon="arrow-up"
        variant="plain"
        label={'Move ' + label + ' up'}
        className="qa-ed-up"
        disabled={i === 0}
        title={i === 0 ? 'Already first' : undefined}
        onClick={() => save(movePlusTile(l, id, -1))}
      />
      <IconButton
        icon="arrow-down"
        variant="plain"
        label={'Move ' + label + ' down'}
        className="qa-ed-down"
        disabled={i === PLUS_TILES.length - 1}
        title={i === PLUS_TILES.length - 1 ? 'Already last' : undefined}
        onClick={() => save(movePlusTile(l, id, 1))}
      />
      <Switch
        label={'Show ' + label + ' in the tiles'}
        className="qa-ed-sw"
        checked={l.shown.includes(id)}
        onChange={(on) => save(showPlusTile(l, id, on))}
      />
    </li>
  );
}

export function QuickTiles({ sip, onAct, onClose }: { sip: number; onAct: (a: string) => void; onClose: () => void }) {
  const { settings } = useStore();
  const world = useWorldLook();
  const [editing, setEditing] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [cafOpen, setCafOpen] = useState(false);
  const l = plusLayout(settings);
  const { grid, more } = plusSplit(l);

  const tap = (id: PlusTileId) => {
    if (id === 'caffeine') {
      haptic('tap');
      setCafOpen(!cafOpen);
      return;
    }
    onAct(id);
  };
  const tile = (id: PlusTileId) => {
    const [label, icon, color] = PLUS_TILE_LOOK[id];
    if (world)
      return (
        <ObjectTile
          key={id}
          world={world}
          id={id}
          icon={icon}
          color={color}
          label={label}
          expanded={id === 'caffeine' ? cafOpen : undefined}
          sub={id === 'water' ? <span id="qa-sub-water">{sip + ' ml'}</span> : undefined}
          onClick={() => tap(id)}
        />
      );
    return (
      <Tile
        key={id}
        className="qa-t"
        data-qa={id}
        icon={icon}
        label={label}
        color={color}
        aria-expanded={id === 'caffeine' ? cafOpen : undefined}
        sub={id === 'water' ? <span id="qa-sub-water">{sip + ' ml'}</span> : undefined}
        onClick={() => tap(id)}
      />
    );
  };

  return (
    <>
      <div className="qa-head">
        <h4 className="r2-h">Quick</h4>
        <Button variant="ghost" id="qa-edit" icon={editing ? 'check' : 'edit'} onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit'}
        </Button>
      </div>
      {editing ? (
        <>
          <p className="qa-ed-hint">
            Turn on the tiles you want and move them into your order. The rest go under More.
          </p>
          <ul className="qa-ed-list" id="qa-edit-list">
            {l.order.map((id, i) => (
              <EditRow key={id} id={id} l={l} i={i} />
            ))}
          </ul>
          <div className="qa-ed-foot">
            <Button
              variant="ghost"
              icon="undo"
              id="qa-edit-reset"
              disabled={isDefaultPlus(l)}
              onClick={() => save(plusLayout({}))}
            >
              Reset to default
            </Button>
            {isDefaultPlus(l) && <span className="ds-help">These are the default tiles.</span>}
          </div>
        </>
      ) : (
        <>
          {grid.length > 0 && (
            <div id="qa-tiles">
              <TileGrid cols={world ? 3 : 4}>{grid.map(tile)}</TileGrid>
            </div>
          )}
          {more.length > 0 && (
            <button
              type="button"
              id="qa-more-row"
              className={'qa-more-row' + (moreOpen ? ' is-open' : '')}
              aria-expanded={moreOpen}
              onClick={() => {
                haptic('tap');
                setMoreOpen(!moreOpen);
              }}
            >
              <span className="qa-more-l">More</span>
              <span className="qa-more-v">{more.map((t) => PLUS_TILE_LOOK[t][0]).join(', ')}</span>
              <Icon name="caret-down" />
            </button>
          )}
          {moreOpen && more.length > 0 && (
            <div id="qa-more">
              <TileGrid cols={world ? 3 : 4}>{more.map(tile)}</TileGrid>
            </div>
          )}
          {cafOpen && <CafRow onDone={onClose} />}
        </>
      )}
    </>
  );
}
