// Forest to Shore: pines behind a beach. The tide climbs the sand with today's water.
import cloudA from '../../../../assets/worlds/forest/w1_cloud_a.webp';
import cloudC from '../../../../assets/worlds/forest/w1_cloud_c.webp';
import far from '../../../../assets/worlds/forest/w1_far.webp';
import floor from '../../../../assets/worlds/forest/w1_floor.webp';
import foamA from '../../../../assets/worlds/forest/w1_foamA.webp';
import foamB from '../../../../assets/worlds/forest/w1_foamB.webp';
import foamC from '../../../../assets/worlds/forest/w1_foamC.webp';
import hills from '../../../../assets/worlds/forest/w1_hills.webp';
import midA from '../../../../assets/worlds/forest/w1_midA.webp';
import midC from '../../../../assets/worlds/forest/w1_midC.webp';
import mistA from '../../../../assets/worlds/forest/w1_mistA.webp';
import nearA from '../../../../assets/worlds/forest/w1_nearA.webp';
import nearB from '../../../../assets/worlds/forest/w1_nearB.webp';
import nearC from '../../../../assets/worlds/forest/w1_nearC.webp';
import sea from '../../../../assets/worlds/forest/w1_sea.webp';
import shellA from '../../../../assets/worlds/forest/w1_shellA.webp';
import shellB from '../../../../assets/worlds/forest/w1_shellB.webp';
import star from '../../../../assets/worlds/forest/w1_star.webp';
import turret from '../../../../assets/worlds/forest/w1_turret.webp';
import wet from '../../../../assets/worlds/forest/w1_wet.webp';
import { Pic } from '../../stage';
import type { SceneProps } from '../types';
import { Weather } from '../Weather';

export default function Forest({ m }: SceneProps) {
  return (
    <div className="ww-scene" aria-hidden="true">
      <div className="ww-sky" />
      <span className="ww-sun" />
      <span className="ww-stars" />
      <div className="ww-tint-sky">
        <Pic
          className="ww-cloud"
          src={cloudA}
          x={0}
          y={60}
          w={220}
          h={117}
          style={{ animationDuration: '120s', animationDelay: '-70s' }}
        />
        <Pic
          className="ww-cloud"
          src={cloudC}
          x={0}
          y={20}
          w={250}
          h={104}
          style={{ animationDuration: '160s', animationDelay: '-30s' }}
        />
      </div>
      <div className="ww-tint">
        <Pic src={hills} x={-20} y={186} w={430} h={190} style={{ transform: 'scaleX(-1)' }} />
        <Pic src={far} x={-15} y={248} w={420} h={133} />
      </div>
      <Pic className="ww-mist" src={mistA} x={-60} y={272} w={600} h={120} />
      <div className="ww-tint">
        <Pic className="ww-sway" src={midA} x={222} y={196} w={92} h={198} t={268} a={3} />
        <Pic className="ww-sway slow" src={midC} x={100} y={262} w={68} h={132} t={134} a={3} />
        <Pic className="ww-sway" src={nearB} x={-46} y={246} w={62} h={156} t={0} a={4} />
        <Pic className="ww-sway slow" src={nearC} x={8} y={284} w={62} h={116} t={40} a={4} />
        <Pic className="ww-sway" src={nearA} x={284} y={92} w={150} h={314} t={360} a={4} />
      </div>
      <div className="fo-sand" />
      <div className="ww-tint">
        <Pic src={floor} x={-10} y={352} w={410} h={118} />
        <Pic src={star} x={36} y={474} w={46} h={42} style={{ rotate: '18deg' }} />
        <Pic src={shellA} x={136} y={468} w={40} h={40} style={{ rotate: '-20deg' }} />
        <Pic src={shellB} x={98} y={520} w={34} h={34} style={{ rotate: '14deg' }} />
        <Pic src={turret} x={196} y={516} w={48} h={36} style={{ rotate: '-18deg' }} />
      </div>
      <div className="fo-tide ww-rise">
        <Pic className="fo-wet" src={wet} x={-50} y={-74} w={500} h={150} />
        <div className="ww-tint">
          <Pic src={sea} x={-5} y={6} w={400} h={620} />
          <Pic className="fo-foam c" src={foamC} x={-70} y={54} w={520} h={150} />
          <Pic className="fo-foam b" src={foamB} x={-90} y={-34} w={520} h={156} />
          <Pic className="fo-foam" src={foamA} x={-50} y={-36} w={500} h={150} />
        </div>
      </div>
      <Weather kind={m.weather} h={470} />
      <div className="ww-sink" />
    </div>
  );
}

export function Drift({ n }: { n: 1 | 2 }) {
  return n === 1 ? (
    <>
      <Pic className="fo-foam c" src={foamC} x={-70} y={-10} w={560} h={150} />
      <Pic className="ww-hov" src={shellA} x={52} y={44} w={56} h={56} style={{ rotate: '-14deg' }} />
      <Pic className="ww-hov slow" src={star} x={188} y={30} w={74} h={68} style={{ rotate: '20deg' }} />
      <Pic className="ww-hov" src={turret} x={300} y={52} w={66} h={49} style={{ rotate: '-24deg' }} />
    </>
  ) : (
    <>
      <Pic className="fo-foam c" src={foamB} x={-70} y={10} w={560} h={170} />
      <Pic className="ww-hov slow" src={shellB} x={70} y={64} w={60} h={60} style={{ rotate: '10deg' }} />
      <Pic className="ww-hov" src={shellA} x={268} y={52} w={64} h={64} style={{ rotate: '16deg' }} />
    </>
  );
}
