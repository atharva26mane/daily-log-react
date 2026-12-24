// Forest band: 'wide' = pines on the hill, 'water' = the shore, 'deep' = in between the big trees.
import cloudA from '../../../assets/worlds/forest/w1_cloud_a.webp';
import cloudC from '../../../assets/worlds/forest/w1_cloud_c.webp';
import far from '../../../assets/worlds/forest/w1_far.webp';
import fernA from '../../../assets/worlds/forest/w1_fernA.webp';
import fernB from '../../../assets/worlds/forest/w1_fernB.webp';
import floor from '../../../assets/worlds/forest/w1_floor.webp';
import foam from '../../../assets/worlds/forest/w1_foamB.webp';
import hills from '../../../assets/worlds/forest/w1_hills.webp';
import leafA from '../../../assets/worlds/forest/w1_leafA.webp';
import leafB from '../../../assets/worlds/forest/w1_leafB.webp';
import midA from '../../../assets/worlds/forest/w1_midA.webp';
import midB from '../../../assets/worlds/forest/w1_midB.webp';
import midC from '../../../assets/worlds/forest/w1_midC.webp';
import mist from '../../../assets/worlds/forest/w1_mistA.webp';
import nearA from '../../../assets/worlds/forest/w1_nearA.webp';
import nearB from '../../../assets/worlds/forest/w1_nearB.webp';
import sea from '../../../assets/worlds/forest/w1_sea.webp';
import { B, Bird, Light, P, Stars, Tree, Weather, type BandArtProps } from './shared';

const NA = 430 / 900;
const NB = 360 / 900;
const FIREFLIES = [
  [70, 128, 5.2],
  [128, 146, 6.4],
  [204, 120, 7.1],
  [262, 150, 5.8],
  [318, 132, 6.7],
] as const;

export default function ForestBand({ part, weather, view }: BandArtProps) {
  const night = part === 'night';
  return (
    <>
      <Stars show={night && !weather} />
      {!weather && <Light part={part} />}
      <P
        src={cloudC}
        x={0}
        y={14}
        w={230}
        h={96}
        anim="wb-cloud 90s linear -44s infinite"
        style={{ opacity: night ? 0.2 : 0.6 }}
      />
      {!!weather && <P src={cloudA} x={0} y={-24} w={300} h={160} anim="wb-cloud 120s linear -70s infinite" />}
      <P src={hills} x={-65} y={6} w={520} h={170} />
      {!night && !weather && <Bird />}
      {view === 'wide' && (
        <>
          <Tree src={midB} x={60} y={178} h={112} ratio={230 / 540} s={6.5} a={3} />
          <Tree src={midA} x={124} y={178} h={88} ratio={250 / 540} s={8} a={3} />
          <Tree src={midC} x={180} y={176} h={78} ratio={280 / 540} s={7.2} a={3} />
          <Tree src={midB} x={238} y={178} h={98} ratio={230 / 540} s={6.8} a={3} />
          <Tree src={midA} x={294} y={178} h={120} ratio={250 / 540} s={7.6} a={3} />
          <P src={mist} x={-60} y={112} w={640} h={90} style={{ opacity: 0.7 }} />
          <Tree src={nearB} x={86} y={206} h={124} ratio={NB} s={6.6} a={5} />
          <Tree src={nearA} x={14} y={210} h={206} ratio={NA} s={7.4} a={5} />
          <Tree src={nearB} x={326} y={206} h={112} ratio={NB} s={7} a={5} />
          <Tree src={nearA} x={376} y={210} h={190} ratio={NA} s={8.2} a={5} />
          <P src={floor} x={-5} y={150} w={400} h={150} />
        </>
      )}
      {view === 'water' && (
        <>
          <P src={far} x={-70} y={52} w={330} h={105} style={{ opacity: 0.9 }} />
          <P src={far} x={190} y={62} w={290} h={92} style={{ opacity: 0.8 }} />
          <B x={0} y={128} w={390} h={92} style={{ overflow: 'hidden' }}>
            <P src={sea} x={-20} y={-14} w={430} h={667} anim="wb-drift 13s ease-in-out infinite" />
          </B>
          <P
            src={foam}
            x={-60}
            y={138}
            w={520}
            h={104}
            anim="wb-tide 9s ease-in-out infinite"
            style={{ opacity: 0.85 }}
          />
          <Tree src={nearB} x={46} y={186} h={120} ratio={NB} s={6.6} a={5} />
          <Tree src={nearA} x={4} y={208} h={178} ratio={NA} s={7.4} a={5} />
          <Tree src={nearB} x={380} y={190} h={136} ratio={NB} s={7.8} a={5} />
        </>
      )}
      {view === 'deep' && (
        <>
          <P src={far} x={-60} y={44} w={520} h={165} />
          <Tree src={midC} x={150} y={184} h={112} ratio={280 / 540} s={7.2} a={3} />
          <Tree src={midA} x={232} y={184} h={128} ratio={250 / 540} s={8} a={3} />
          <P
            src={mist}
            x={-60}
            y={96}
            w={640}
            h={110}
            anim="wb-mist 24s ease-in-out infinite"
            style={{ opacity: 0.85 }}
          />
          <Tree src={nearA} x={52} y={214} h={260} ratio={NA} s={8.4} a={4} />
          <Tree src={nearA} x={330} y={216} h={286} ratio={NA} s={9} a={4} />
          <P src={floor} x={-5} y={150} w={400} h={150} />
          <P
            src={fernA}
            x={112}
            y={132}
            w={74}
            h={62}
            t={150}
            a={8}
            anim="wb-fern 5s ease-in-out infinite"
            style={{ transformOrigin: '50% 100%', objectFit: 'contain' }}
          />
          <P
            src={fernB}
            x={232}
            y={140}
            w={66}
            h={54}
            t={260}
            a={8}
            anim="wb-fern 5.800s ease-in-out -2s infinite"
            style={{ transformOrigin: '50% 100%', objectFit: 'contain' }}
          />
        </>
      )}
      <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
      {night &&
        !weather &&
        FIREFLIES.map(([x, y, s]) => (
          <B
            key={x}
            x={x}
            y={y}
            w={4}
            h={4}
            className="wband-firefly"
            anim={`wb-firefly ${s}s ease-in-out -${s / 2}s infinite`}
          />
        ))}
      {!night &&
        [leafA, leafB, leafA].map((l, i) => (
          <P
            key={i}
            src={l}
            x={150 + i * 84}
            y={30}
            w={13}
            h={10}
            anim={`wb-leaf ${10 + i * 3}s linear -${i * 4 + 2}s infinite`}
          />
        ))}
      <Weather weather={weather} />
    </>
  );
}
