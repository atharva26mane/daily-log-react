// One day as the chosen world's own small object: shells (Forest), ingots (Volcano), prayer flags (Himalaya), oysters
// (Ocean), paper boats (Monsoon). Used by the calendar, All days, Best and worst day and Insights. Only in the living
// worlds; the previous design keeps its dots. Styles: src/design/worlds/history.css.
import { readLook } from '../../app/body';
import { useStore } from '../../app/useStore';
import type { DayState } from '../../lib/history';
import { worldOf, type WorldId } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import shellA from '../../assets/worlds/forest/w1_shellA.webp';
import shellB from '../../assets/worlds/forest/w1_shellB.webp';
import ingCold from '../../assets/worlds/volcano/w2_ingCold.webp';
import ingWarm from '../../assets/worlds/volcano/w2_ingWarm.webp';
import chain from '../../assets/worlds/volcano/w2_chain.webp';
import flagBlue from '../../assets/worlds/himalaya/w3_flag_blue.webp';
import flagWhite from '../../assets/worlds/himalaya/w3_flag_white.webp';
import flagRed from '../../assets/worlds/himalaya/w3_flag_red.webp';
import flagGreen from '../../assets/worlds/himalaya/w3_flag_green.webp';
import limpWhite from '../../assets/worlds/himalaya/w3_limp_white.webp';
import limpYellow from '../../assets/worlds/himalaya/w3_limp_yellow.webp';
import pin from '../../assets/worlds/himalaya/w3_pin.webp';
import oyOpen from '../../assets/worlds/ocean/w4_oyOpen.webp';
import oyHalf from '../../assets/worlds/ocean/w4_oyHalf.webp';
import oyShut from '../../assets/worlds/ocean/w4_oyShut.webp';
import boat from '../../assets/worlds/monsoon/w5_boat.webp';
import sog from '../../assets/worlds/monsoon/w5_sog.webp';
import '../../design/worlds/history.css';
import './worlds.css';

/** The world on show, null in the previous design. Follows the store, so a new world or look shows at once. */
export function useHistoryWorld(): WorldId | null {
  useStore();
  return readLook() === 'worlds' ? worldOf(lsGet(KEYS.theme)) : null;
}

const FLAGS = [flagBlue, flagWhite, flagRed, flagGreen, flagBlue, flagRed, flagGreen];

function picture(world: WorldId, state: DayState, n: number): string | null {
  if (state === 'future' || state === 'before') return null;
  const at = state === 'reached' ? 0 : state === 'partly' ? 1 : 2;
  switch (world) {
    case 'forest':
      return [shellA, shellB, null][at];
    case 'volcano':
      return [ingCold, ingWarm, chain][at];
    case 'himalaya':
      return [FLAGS[n % 7], n % 2 ? limpYellow : limpWhite, pin][at];
    case 'ocean':
      return [oyOpen, oyHalf, oyShut][at];
    case 'monsoon':
      return [boat, sog, null][at];
  }
}

/** `n`: 0 (Monday) to 6, for the flag colour. `live`: it moves a little. */
export function DayObject({
  world,
  state,
  n = 0,
  live,
}: {
  world: WorldId;
  state: DayState;
  n?: number;
  live?: boolean;
}) {
  const src = picture(world, state, n);
  return (
    <span className="dayobj" data-w={world} data-s={state} data-live={live ? '1' : undefined} aria-hidden="true">
      {src && <img src={src} alt="" draggable={false} decoding="async" />}
    </span>
  );
}

const LEGEND: readonly [DayState, string][] = [
  ['reached', 'Water goal reached'],
  ['partly', 'Something logged'],
  ['nothing', 'Nothing'],
];
export function DayLegend({ world }: { world: WorldId }) {
  return (
    <div className="dayobj-legend">
      {LEGEND.map(([s, text]) => (
        <span key={s}>
          <DayObject world={world} state={s} />
          {text}
        </span>
      ))}
    </div>
  );
}
