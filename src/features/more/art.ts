// The thing of each world that stands for each place behind More: the same thing waits on the page and on top of the
// sheet it opens. A row of moving pictures (a sprite) gives its number of pictures.
import type { WorldId } from '../../lib/settings/look';
import fCrab from '../../assets/worlds/forest/w1_crab.webp';
import fFern from '../../assets/worlds/forest/w1_fernA.webp';
import fLeaf from '../../assets/worlds/forest/w1_leafA.webp';
import fPine from '../../assets/worlds/forest/w1_nearC.webp';
import fPebA from '../../assets/worlds/forest/w1_peb1.webp';
import fPebB from '../../assets/worlds/forest/w1_peb2.webp';
import fShellB from '../../assets/worlds/forest/w1_shellB.webp';
import fShell from '../../assets/worlds/forest/w1_shellA.webp';
import fStar from '../../assets/worlds/forest/w1_star.webp';
import fTurret from '../../assets/worlds/forest/w1_turret.webp';
import fGround from '../../assets/worlds/forest/w1_clear.webp';
import vGear from '../../assets/worlds/volcano/w2_gear.webp';
import vCold from '../../assets/worlds/volcano/w2_ingCold.webp';
import vHot from '../../assets/worlds/volcano/w2_ingHot.webp';
import vWarm from '../../assets/worlds/volcano/w2_ingWarm.webp';
import vPine from '../../assets/worlds/volcano/w2_pineA.webp';
import vPuff from '../../assets/worlds/volcano/w2_puff1.webp';
import vPuff2 from '../../assets/worlds/volcano/w2_puff2.webp';
import vTop from '../../assets/worlds/volcano/w2_top.webp';
import vTag from '../../assets/worlds/volcano/w2_tag.webp';
import vValve from '../../assets/worlds/volcano/w2_valve.webp';
import hBoard from '../../assets/worlds/himalaya/w3_bus.webp';
import hSign from '../../assets/worlds/himalaya/w3_board.webp';
import hFirki from '../../assets/worlds/himalaya/w3_firki0.webp';
import hFlag from '../../assets/worlds/himalaya/w3_flag_red.webp';
import hKite from '../../assets/worlds/himalaya/w3_kite.webp';
import hMile from '../../assets/worlds/himalaya/w3_mile.webp';
import hPine from '../../assets/worlds/himalaya/w1_nearA.webp';
import hPlane from '../../assets/worlds/himalaya/w3_plane.webp';
import hSat from '../../assets/worlds/himalaya/w3_sat.webp';
import hVill from '../../assets/worlds/himalaya/w3_vill.webp';
import oBoat from '../../assets/worlds/ocean/w4_boat.webp';
import oBrain from '../../assets/worlds/ocean/w4_brain.webp';
import oChest from '../../assets/worlds/ocean/w4_chestShut.webp';
import oCoral from '../../assets/worlds/ocean/w4_coralA.webp';
import oFish from '../../assets/worlds/ocean/w4_fish1.webp';
import oFish2 from '../../assets/worlds/ocean/w4_fish2.webp';
import oKelp from '../../assets/worlds/ocean/w4_kelpA.webp';
import oOyster from '../../assets/worlds/ocean/w4_oyOpen.webp';
import oReef from '../../assets/worlds/ocean/w4_reef.webp';
import oSub from '../../assets/worlds/ocean/w4_sub.webp';
import oTube from '../../assets/worlds/ocean/w4_tube.webp';
import mBoat from '../../assets/worlds/monsoon/w5_boat.webp';
import mCloud from '../../assets/worlds/monsoon/w5_cb1.webp';
import mDam from '../../assets/worlds/monsoon/w5_dam.webp';
import mGlass from '../../assets/worlds/monsoon/w5_glass.webp';
import mGate from '../../assets/worlds/monsoon/w5_gate.webp';
import mHills from '../../assets/worlds/monsoon/w5_hills.webp';
import mPalm from '../../assets/worlds/monsoon/w5_palmA.webp';
import mTrain from '../../assets/worlds/monsoon/w5_train.webp';
import mUmb from '../../assets/worlds/monsoon/w5_umb.webp';
import mVia from '../../assets/worlds/monsoon/w5_via.webp';

export type PlaceId =
  | 'insights'
  | 'plans'
  | 'snippets'
  | 'forest'
  | 'friends'
  | 'reminders'
  | 'meds'
  | 'habits'
  | 'weight'
  | 'counts';

/** [picture, width, height at 390 px, pictures in the sprite, how it moves] */
export type Thing = readonly [string, number, number, number?, ('sway' | 'bob' | 'turn')?];

export const THINGS: Record<WorldId, Record<Exclude<PlaceId, 'snippets'>, Thing>> = {
  forest: {
    insights: [fTurret, 100, 74],
    plans: [fFern, 104, 84, 1, 'sway'],
    forest: [fPine, 52, 98, 1, 'sway'],
    friends: [fCrab, 118, 90, 12],
    reminders: [fShell, 86, 86],
    meds: [fPebA, 92, 77],
    habits: [fStar, 92, 84],
    weight: [fPebB, 98, 82],
    counts: [fShellB, 92, 92],
  },
  volcano: {
    insights: [vGear, 88, 88, 1, 'turn'],
    plans: [vHot, 46, 92, 1, 'sway'],
    forest: [vPine, 46, 98, 1, 'sway'],
    friends: [vTop, 118, 86],
    reminders: [vPuff, 108, 88, 1, 'bob'],
    meds: [vWarm, 46, 92, 1, 'sway'],
    habits: [vValve, 86, 86, 1, 'turn'],
    weight: [vCold, 46, 92, 1, 'sway'],
    counts: [vTag, 112, 35],
  },
  himalaya: {
    insights: [hSat, 124, 77, 1, 'bob'],
    plans: [hMile, 78, 89],
    forest: [hPine, 47, 98, 1, 'sway'],
    friends: [hBoard, 112, 75],
    reminders: [hPlane, 128, 60, 1, 'bob'],
    meds: [hFirki, 118, 64],
    habits: [hKite, 76, 91, 1, 'sway'],
    weight: [hFlag, 76, 90, 12],
    counts: [hSign, 112, 44],
  },
  ocean: {
    insights: [oSub, 118, 93, 4, 'bob'],
    plans: [oChest, 100, 87],
    forest: [oKelp, 30, 104, 1, 'sway'],
    friends: [oFish, 104, 66, 8, 'bob'],
    reminders: [oOyster, 96, 85],
    meds: [oTube, 78, 91],
    habits: [oBrain, 104, 80],
    weight: [oBoat, 96, 87, 1, 'sway'],
    counts: [oCoral, 124, 84, 1, 'sway'],
  },
  monsoon: {
    insights: [mDam, 88, 92],
    plans: [mBoat, 104, 86, 1, 'bob'],
    forest: [mPalm, 68, 99, 1, 'sway'],
    friends: [mTrain, 132, 62],
    reminders: [mUmb, 88, 88, 1, 'turn'],
    meds: [mGate, 72, 86],
    habits: [mCloud, 118, 77, 1, 'bob'],
    weight: [mVia, 132, 56],
    counts: [mGlass, 108, 59],
  },
};

/** The wide view at the foot of the page, on the sheets, in the polaroids and on the shared picture. */
export const VIEW: Record<WorldId, string> = {
  forest: fGround,
  volcano: vTop,
  himalaya: hVill,
  ocean: oReef,
  monsoon: mHills,
};
/** What crosses the page by itself: [picture, width, height, pictures, falls instead of crossing]. */
export const DRIFT: Record<WorldId, readonly [string, number, number, number, boolean?]> = {
  forest: [fLeaf, 22, 22, 1, true],
  volcano: [vPuff2, 54, 54, 1],
  himalaya: [hKite, 34, 41, 1],
  ocean: [oFish2, 50, 32, 8],
  monsoon: [mBoat, 44, 36, 1],
};
