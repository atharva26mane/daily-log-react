// The quick actions as things of the chosen world: a pebble or an oyster for water, a shell or a chest for an entry...
// The picture is the button; a small medal with the usual icon says what it does.
import type { CSSProperties } from 'react';
import { cx, haptic, Icon, type IconName } from '../../../components/kit';
import type { PlusTileId } from '../../../lib/plus/tiles';
import type { WorldId } from '../../../lib/settings/look';
import fPeb0 from '../../../assets/worlds/forest/w1_peb0.webp';
import fPeb1 from '../../../assets/worlds/forest/w1_peb1.webp';
import fPeb2 from '../../../assets/worlds/forest/w1_peb2.webp';
import fPeb3 from '../../../assets/worlds/forest/w1_peb3.webp';
import fFern from '../../../assets/worlds/forest/w1_fernB.webp';
import fShellA from '../../../assets/worlds/forest/w1_shellA.webp';
import fShellB from '../../../assets/worlds/forest/w1_shellB.webp';
import fStar from '../../../assets/worlds/forest/w1_star.webp';
import fTurret from '../../../assets/worlds/forest/w1_turret.webp';
import vCold from '../../../assets/worlds/volcano/w2_ingCold.webp';
import vHot from '../../../assets/worlds/volcano/w2_ingHot.webp';
import vWarm from '../../../assets/worlds/volcano/w2_ingWarm.webp';
import vGear from '../../../assets/worlds/volcano/w2_gear.webp';
import vPine from '../../../assets/worlds/volcano/w2_pineC.webp';
import vPlate from '../../../assets/worlds/volcano/w2_plate.webp';
import vTag from '../../../assets/worlds/volcano/w2_tag.webp';
import vTank from '../../../assets/worlds/volcano/w2_tank.webp';
import vValve from '../../../assets/worlds/volcano/w2_valve.webp';
import hBoard from '../../../assets/worlds/himalaya/w3_board.webp';
import hCloth from '../../../assets/worlds/himalaya/w3_clothA.webp';
import hFirki0 from '../../../assets/worlds/himalaya/w3_firki0.webp';
import hFirki2 from '../../../assets/worlds/himalaya/w3_firki2.webp';
import hFirki3 from '../../../assets/worlds/himalaya/w3_firki3.webp';
import hKite from '../../../assets/worlds/himalaya/w3_kite.webp';
import hMile from '../../../assets/worlds/himalaya/w3_mile.webp';
import hPlane from '../../../assets/worlds/himalaya/w3_plane.webp';
import hSat from '../../../assets/worlds/himalaya/w3_sat.webp';
import oBoat from '../../../assets/worlds/ocean/w4_boat.webp';
import oBrain from '../../../assets/worlds/ocean/w4_brain.webp';
import oChest from '../../../assets/worlds/ocean/w4_chestShut.webp';
import oChestOpen from '../../../assets/worlds/ocean/w4_chestOpen.webp';
import oCoral from '../../../assets/worlds/ocean/w4_coralB.webp';
import oFan from '../../../assets/worlds/ocean/w4_fan.webp';
import oOyster from '../../../assets/worlds/ocean/w4_oyOpen.webp';
import oOyShut from '../../../assets/worlds/ocean/w4_oyShut.webp';
import oTube from '../../../assets/worlds/ocean/w4_tube.webp';
import mBoat from '../../../assets/worlds/monsoon/w5_boat.webp';
import mCloud from '../../../assets/worlds/monsoon/w5_st1.webp';
import mCloudB from '../../../assets/worlds/monsoon/w5_cb1.webp';
import mDam from '../../../assets/worlds/monsoon/w5_dam.webp';
import mGate from '../../../assets/worlds/monsoon/w5_gate.webp';
import mGlass from '../../../assets/worlds/monsoon/w5_glass.webp';
import mPalm from '../../../assets/worlds/monsoon/w5_palmB.webp';
import mSog from '../../../assets/worlds/monsoon/w5_sog.webp';
import mUmb from '../../../assets/worlds/monsoon/w5_umb.webp';

export const OBJECTS: Record<WorldId, Record<PlusTileId, string>> = {
  forest: {
    water: fPeb2,
    entry: fShellA,
    todo: fFern,
    reminder: fTurret,
    checkin: fStar,
    caffeine: fPeb1,
    meds: fPeb3,
    habits: fShellB,
    weight: fPeb0,
  },
  volcano: {
    water: vCold,
    entry: vPlate,
    todo: vTag,
    reminder: vValve,
    checkin: vGear,
    caffeine: vHot,
    meds: vWarm,
    habits: vPine,
    weight: vTank,
  },
  himalaya: {
    water: hFirki3,
    entry: hBoard,
    todo: hCloth,
    reminder: hMile,
    checkin: hKite,
    caffeine: hFirki0,
    meds: hFirki2,
    habits: hPlane,
    weight: hSat,
  },
  ocean: {
    water: oOyster,
    entry: oChest,
    todo: oBoat,
    reminder: oTube,
    checkin: oBrain,
    caffeine: oCoral,
    meds: oOyShut,
    habits: oFan,
    weight: oChestOpen,
  },
  monsoon: {
    water: mBoat,
    entry: mGlass,
    todo: mSog,
    reminder: mUmb,
    checkin: mCloudB,
    caffeine: mGate,
    meds: mCloud,
    habits: mPalm,
    weight: mDam,
  },
};

/** One thing of the world with its icon medal (decoration only: the button around it has the words). */
export function WorldObject({
  world,
  id,
  icon,
  color,
}: {
  world: WorldId;
  id: PlusTileId;
  icon: IconName;
  color?: string;
}) {
  return (
    <span className="wa-obj" aria-hidden="true" style={color ? ({ '--tile-c': color } as CSSProperties) : undefined}>
      <img src={OBJECTS[world][id]} alt="" draggable={false} decoding="async" />
      <i>
        <Icon name={icon} />
      </i>
    </span>
  );
}

/** A quick tile of the + sheet: same id, class and data-qa as the previous design's tile. */
export function ObjectTile({
  world,
  id,
  icon,
  color,
  label,
  sub,
  expanded,
  onClick,
}: {
  world: WorldId;
  id: PlusTileId;
  icon: IconName;
  color: string;
  label: string;
  sub?: React.ReactNode;
  expanded?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cx('qa-t', 'wa-tile')}
      data-qa={id}
      aria-expanded={expanded}
      onClick={() => {
        haptic('tap');
        onClick();
      }}
    >
      <WorldObject world={world} id={id} icon={icon} color={color} />
      <span className="wa-tile-l">{label}</span>
      {sub !== undefined && <small>{sub}</small>}
    </button>
  );
}
