// Monsoon band: 'wide' = the local train on the bridge, 'water' = the dam with its gates open, 'deep' = palms in the hills.
import mistB from '../../../assets/worlds/monsoon/w1_mistB.webp';
import dam from '../../../assets/worlds/monsoon/w5_dam.webp';
import grass from '../../../assets/worlds/monsoon/w5_grass.webp';
import hills from '../../../assets/worlds/monsoon/w5_hills.webp';
import palmA from '../../../assets/worlds/monsoon/w5_palmA.webp';
import palmB from '../../../assets/worlds/monsoon/w5_palmB.webp';
import st0 from '../../../assets/worlds/monsoon/w5_st0.webp';
import st1 from '../../../assets/worlds/monsoon/w5_st1.webp';
import train from '../../../assets/worlds/monsoon/w5_train.webp';
import via from '../../../assets/worlds/monsoon/w5_via.webp';
import { B, P, Stars, Weather, type BandArtProps } from './shared';
import './monsoon.css';

function Fall({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <B x={x} y={y} w={w} h={h} className="wb-fall">
      <i />
    </B>
  );
}
function Palm({ src, x, y, w, h, s }: { src: string; x: number; y: number; w: number; h: number; s: number }) {
  return (
    <P
      src={src}
      x={x}
      y={y}
      w={w}
      h={h}
      t={Math.max(0, x)}
      a={5}
      anim={`wb-palm ${s}s ease-in-out -${(s / 3).toFixed(1)}s infinite`}
      style={{ transformOrigin: '46% 100%' }}
    />
  );
}

export default function MonsoonBand({ part, weather, view }: BandArtProps) {
  const night = part === 'night';
  const dark = weather === 'rain' || weather === 'storm';
  return (
    <>
      <Stars show={night && !weather} />
      <P
        src={st0}
        x={0}
        y={-52}
        w={430}
        h={163}
        anim="wb-storm 150s linear -70s infinite"
        style={{ opacity: dark ? 1 : 0.85 }}
      />
      {dark && <P src={st1} x={0} y={-80} w={430} h={163} anim="wb-storm 110s linear -20s infinite" />}
      <P src={hills} x={0} y={view === 'deep' ? -14 : 2} w={390} h={380} />
      {view === 'wide' && (
        <>
          <Fall x={248} y={98} w={7} h={44} />
          <Fall x={214} y={90} w={5} h={38} />
          <Fall x={319} y={118} w={6} h={40} />
          <P
            src={mistB}
            x={-90}
            y={78}
            w={640}
            h={100}
            anim="wb-mist 26s ease-in-out infinite"
            style={{ opacity: 0.7 }}
          />
          <B x={0} y={68} w={390} h={52} style={{ overflow: 'hidden' }}>
            <B x={0} y={0} anim="wb-train 30s linear -7s infinite">
              <P src={train} x={0} y={0} w={742} h={58} />
            </B>
          </B>
          <P src={via} x={0} y={110} w={390} h={165} />
          <Palm src={palmA} x={-92} y={22} w={174} h={254} s={7.2} />
          <Palm src={palmB} x={308} y={36} w={156} h={230} s={6.4} />
        </>
      )}
      {view === 'water' && (
        <>
          <P src={mistB} x={-90} y={34} w={640} h={90} style={{ opacity: 0.6 }} />
          <P src={dam} x={0} y={84} w={390} h={410} />
          {[58, 117, 175, 234, 293].map((x) => (
            <Fall key={x} x={x + 1} y={132} w={38} h={90} />
          ))}
          <Palm src={palmB} x={318} y={26} w={146} h={216} s={6.4} />
        </>
      )}
      {view === 'deep' && (
        <>
          <Fall x={39} y={60} w={7} h={42} />
          <Fall x={250} y={92} w={7} h={44} />
          <P
            src={mistB}
            x={-90}
            y={92}
            w={640}
            h={100}
            anim="wb-mist 26s ease-in-out infinite"
            style={{ opacity: 0.75 }}
          />
          <Palm src={palmA} x={-66} y={10} w={186} h={272} s={7.2} />
          <Palm src={palmB} x={206} y={62} w={112} h={166} s={5.8} />
          <Palm src={palmB} x={288} y={18} w={170} h={252} s={6.4} />
          <P src={grass} x={0} y={148} w={390} h={65} />
        </>
      )}
      <B x={-10} y={-200} w={410} h={420} className="wband-tint" />
      <Weather weather={weather} />
    </>
  );
}
