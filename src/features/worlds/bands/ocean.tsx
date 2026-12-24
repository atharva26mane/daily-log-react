// Ocean band: 'wide' = the boat on the waves, 'water' = the turtle over the reef, 'deep' = the whale over the sea floor.
import cloudC from '../../../assets/worlds/ocean/w1_cloud_c.webp';
import boat from '../../../assets/worlds/ocean/w4_boat.webp';
import coralA from '../../../assets/worlds/ocean/w4_coralA.webp';
import coralB from '../../../assets/worlds/ocean/w4_coralB.webp';
import floor from '../../../assets/worlds/ocean/w4_floor.webp';
import kelpA from '../../../assets/worlds/ocean/w4_kelpA.webp';
import kelpB from '../../../assets/worlds/ocean/w4_kelpB.webp';
import reef from '../../../assets/worlds/ocean/w4_reef.webp';
import top from '../../../assets/worlds/ocean/w4_top.webp';
import { B, Bird, Light, P, Stars, Weather, type BandArtProps } from './shared';
import './ocean.css';

const BUBBLES = [
  [40, 6, 6.2],
  [96, 9, 7.4],
  [176, 5, 5.1],
  [248, 8, 6.8],
  [312, 6, 4.6],
  [352, 7, 7.9],
] as const;
const FISH = [
  [0, 0],
  [30, 16],
  [36, -12],
  [66, 4],
  [98, -8],
] as const;

function Fish({ y, s, kind }: { y: number; s: number; kind: number }) {
  return (
    <B x={0} y={y} anim={`wb-swim ${s}s linear -${s * 0.55}s infinite`}>
      {FISH.map(([x, dy], i) => (
        <B
          key={i}
          x={x}
          y={dy}
          w={66}
          h={42}
          className={'wb-fish wb-fish-' + kind}
          style={{ animationDelay: `-${(i * 0.11).toFixed(2)}s` }}
        />
      ))}
    </B>
  );
}
function Bubbles() {
  return (
    <>
      {BUBBLES.map(([x, w, s]) => (
        <B
          key={x}
          x={x}
          y={176}
          w={w}
          h={w}
          className="wb-bubble"
          anim={`wb-bubble ${s}s ease-in -${s / 2}s infinite`}
        />
      ))}
    </>
  );
}
function Kelp({ src, x, h, s }: { src: string; x: number; h: number; s: number }) {
  return (
    <P
      src={src}
      x={x}
      y={204 - h}
      w={Math.round(h * 0.4)}
      h={h}
      t={x}
      a={7}
      anim={`wb-kelp ${s}s ease-in-out -${s / 3}s infinite`}
      style={{ transformOrigin: '50% 100%', objectFit: 'contain', objectPosition: '50% 100%' }}
    />
  );
}

export default function OceanBand({ part, weather, view }: BandArtProps) {
  const night = part === 'night';
  if (view === 'wide')
    return (
      <>
        <Stars show={night && !weather} />
        {!weather && <Light part={part} x={120} y={44} />}
        <P
          src={cloudC}
          x={0}
          y={-8}
          w={230}
          h={96}
          anim="wb-cloud 90s linear -34s infinite"
          style={{ opacity: night ? 0.2 : 0.6 }}
        />
        {!night && !weather && <Bird y={34} />}
        <B x={0} y={150} w={390} h={60} style={{ background: 'linear-gradient(180deg, #1f8fb8, #0c5b8c)' }} />
        <P src={top} x={0} y={92} w={390} h={75} />
        <B x={0} y={94} w={390} h={80} className="wband-tint" />
        <P
          src={boat}
          x={206}
          y={46}
          w={110}
          h={100}
          t={250}
          a={4}
          anim="wb-boat 5.400s ease-in-out infinite"
          style={{ transformOrigin: '50% 86%' }}
        />
        <B x={0} y={126} w={390} h={84} style={{ overflow: 'hidden' }}>
          <B x={0} y={0} w={1040} h={85} className="wb-edge" />
        </B>
        <B x={0} y={150} w={390} h={60} className="wb-under" />
        <Fish y={166} s={21} kind={3} />
        <B x={-10} y={126} w={410} h={90} className="wband-tint" />
        <Weather weather={weather} />
      </>
    );
  const deep = view === 'deep';
  return (
    <>
      <B x={-10} y={-200} w={410} h={420} className={deep ? 'wb-sea-deep' : 'wb-sea'} />
      <B x={-40} y={-60} w={470} h={240} className="wb-rays" />
      {deep ? (
        <>
          <P src={floor} x={0} y={112} w={390} h={340} />
          <B x={0} y={26} anim="wb-swim 46s linear -20s infinite">
            <B x={0} y={0} w={320} h={154} className="wb-whale" />
          </B>
          <Kelp src={kelpA} x={-8} h={150} s={7} />
          <Kelp src={kelpB} x={30} h={104} s={6} />
          <Kelp src={kelpB} x={330} h={138} s={7.6} />
          <Fish y={104} s={26} kind={1} />
        </>
      ) : (
        <>
          <P src={reef} x={0} y={78} w={390} h={310} />
          <P src={coralA} x={-14} y={106} w={104} h={96} style={{ objectFit: 'contain', objectPosition: '50% 100%' }} />
          <P src={coralB} x={304} y={112} w={98} h={90} style={{ objectFit: 'contain', objectPosition: '50% 100%' }} />
          <Fish y={92} s={21} kind={0} />
          <B x={0} y={64} anim="wb-swim 32s linear -15s infinite">
            <B x={0} y={0} w={150} h={115} className="wb-turtle" />
          </B>
        </>
      )}
      <Bubbles />
      <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
    </>
  );
}
