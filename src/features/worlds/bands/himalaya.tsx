// Himalaya band: 'wide' = the peaks with prayer flags, 'water' = the village terraces, 'deep' = the town with kites.
import cloudA from '../../../assets/worlds/himalaya/w1_cloud_a.webp';
import cloudB from '../../../assets/worlds/himalaya/w1_cloud_b.webp';
import cloudC from '../../../assets/worlds/himalaya/w1_cloud_c.webp';
import firki0 from '../../../assets/worlds/himalaya/w3_kite.webp';
import plane from '../../../assets/worlds/himalaya/w3_plane.webp';
import sky from '../../../assets/worlds/himalaya/w3_sky.webp';
import town from '../../../assets/worlds/himalaya/w3_town.webp';
import vill from '../../../assets/worlds/himalaya/w3_vill.webp';
import { B, Bird, Light, P, Stars, Weather, type BandArtProps } from './shared';
import './himalaya.css';

const ropeY = (x: number, y: number) => y + (72 * (x + 5) * (395 - x)) / 160000;
function Flags({ y }: { y: number }) {
  const d = Array.from({ length: 30 }, (_, i) => -6 + i * 14)
    .map((x, i) => (i ? 'L' : 'M') + x + ' ' + ropeY(x, y).toFixed(1))
    .join('');
  return (
    <>
      <svg
        viewBox="0 0 390 200"
        width="390"
        height="200"
        style={{ left: 0, top: 0 }}
        fill="none"
        stroke="#4a3a2a"
        strokeWidth="1.600"
      >
        <path d={d} />
      </svg>
      {['blue', 'white', 'red', 'green', 'blue', 'white', 'red', 'green'].map((c, i) => (
        <B
          key={i}
          x={6 + i * 48}
          y={ropeY(26 + i * 48, y) - 1}
          w={51}
          h={60}
          className={'wb-flag wb-flag-' + c}
          style={{ animationDelay: `-${(i * 0.17).toFixed(2)}s` }}
        />
      ))}
    </>
  );
}
/** Lit windows at night: x, y pairs on the houses of each picture. */
const VILLAGE = [196, 152, 214, 163, 238, 146, 251, 158, 281, 150, 296, 141, 312, 148, 336, 156, 228, 170];
const TOWN = [
  252, 150, 268, 158, 281, 146, 297, 154, 306, 166, 322, 148, 335, 160, 351, 152, 366, 165, 378, 147, 214, 162, 232,
  168, 62, 166, 24, 160,
];
function Lamps({ at }: { at: number[] }) {
  return (
    <svg viewBox="0 0 390 200" width="390" height="200" style={{ left: 0, top: 0 }} fill="#ffd98a">
      {at.map((x, i) => i % 2 === 0 && <circle key={i} cx={x} cy={at[i + 1]} r={i % 4 ? 1.1 : 1.5} />)}
    </svg>
  );
}
function Kite({ x, y, w, s }: { x: number; y: number; w: number; s: number }) {
  return (
    <P
      src={firki0}
      x={x}
      y={y}
      w={w}
      h={w}
      t={x}
      a={6}
      anim={`wb-kite ${s}s ease-in-out -${s / 3}s infinite`}
      style={{ objectFit: 'contain' }}
    />
  );
}

export default function HimalayaBand({ part, weather, view }: BandArtProps) {
  const night = part === 'night';
  const clouds = (
    <>
      <P
        src={cloudA}
        x={0}
        y={118}
        w={250}
        h={120}
        anim="wb-cloud 120s linear -44s infinite"
        style={{ opacity: 0.9 }}
      />
      <P src={cloudB} x={0} y={136} w={230} h={100} anim="wb-cloud 95s linear -76s infinite" style={{ opacity: 0.9 }} />
    </>
  );
  return (
    <>
      {view === 'wide' && (
        <>
          <P src={sky} x={0} y={-372} w={390} h={645} />
          <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
          <Stars show={night && !weather} />
          {!weather && !night && (
            <B x={0} y={62} className="wb-plane" anim="wb-plane 34s linear -9s infinite">
              <i />
              <P src={plane} x={0} y={0} w={50} h={24} />
            </B>
          )}
          {clouds}
          <Flags y={112} />
        </>
      )}
      {view === 'water' && (
        <>
          <Stars show={night && !weather} />
          {!weather && <Light part={part} />}
          <P
            src={cloudC}
            x={0}
            y={10}
            w={230}
            h={96}
            anim="wb-cloud 90s linear -30s infinite"
            style={{ opacity: night ? 0.2 : 0.6 }}
          />
          {!night && !weather && <Bird y={62} />}
          <P src={vill} x={0} y={14} w={390} h={278} />
          <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
          {night && <Lamps at={VILLAGE} />}
        </>
      )}
      {view === 'deep' && (
        <>
          <Stars show={night && !weather} />
          {!weather && <Light part={part} x={170} y={52} />}
          <P
            src={cloudC}
            x={0}
            y={-4}
            w={230}
            h={96}
            anim="wb-cloud 90s linear -52s infinite"
            style={{ opacity: night ? 0.2 : 0.6 }}
          />
          <P src={town} x={0} y={46} w={390} h={475} />
          <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
          {night && <Lamps at={TOWN} />}
          <Kite x={214} y={62} w={34} s={6.5} />
          <Kite x={120} y={78} w={22} s={5.2} />
        </>
      )}
      <Weather weather={weather} />
    </>
  );
}
