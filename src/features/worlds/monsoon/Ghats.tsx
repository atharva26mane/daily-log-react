// Top of the scene: sky, green ghats with waterfalls, the local train on its viaduct, coconut palms, rain; then the
// board on the platform, which says what is next.
import grass from '../../../assets/worlds/monsoon/w5_grass.webp';
import hills from '../../../assets/worlds/monsoon/w5_hills.webp';
import lights from '../../../assets/worlds/monsoon/w5_lights.webp';
import mistA from '../../../assets/worlds/monsoon/w1_mistA.webp';
import mistB from '../../../assets/worlds/monsoon/w1_mistB.webp';
import palmA from '../../../assets/worlds/monsoon/w5_palmA.webp';
import palmB from '../../../assets/worlds/monsoon/w5_palmB.webp';
import st0 from '../../../assets/worlds/monsoon/w5_st0.webp';
import st1 from '../../../assets/worlds/monsoon/w5_st1.webp';
import train from '../../../assets/worlds/monsoon/w5_train.webp';
import via from '../../../assets/worlds/monsoon/w5_via.webp';
import { Bell } from '../parts';
import { gust, Pic, useStage } from '../stage';
import type { WorldModel, WorldNext, WorldProps } from '../types';
import { Fall, Mark, Rain } from './bits';

const STARS = [
  [34, 150],
  [66, 190],
  [96, 140],
  [128, 206],
  [152, 168],
  [176, 136],
  [204, 190],
  [226, 150],
  [262, 206],
  [352, 214],
  [372, 170],
  [18, 220],
  [306, 226],
  [112, 176],
  [240, 226],
];

/** "Next, at 3:15 pm, in 42 min" or "Next, due now". */
export function nextLine(when: string): string {
  return 'Next, ' + (/^\d/.test(when) ? 'at ' + when : when.charAt(0).toLowerCase() + when.slice(1));
}

function Board({ m }: { m: WorldModel }) {
  const n: WorldNext | null = m.next;
  const what = n ? n.what : 'All set';
  return (
    <section className="mg-led" id="wd-next" aria-label="Next">
      <div className="mg-led-top">
        <div className="mg-led-txt">
          <p className="mg-led-when">{n ? nextLine(n.when) : 'Nothing else is planned for today'}</p>
          <h2 className={'mg-dot' + (what.length > 28 ? ' is-long' : what.length > 13 ? ' is-mid' : '')}>{what}</h2>
          {n?.sub ? <p className="mg-led-sub">{n.sub}</p> : null}
        </div>
        {n?.primary && (
          <button type="button" id="wd-next-go" className="mg-led-go" onClick={(e) => n.primary?.run(e.currentTarget)}>
            {n.primary.label}
          </button>
        )}
      </div>
      <div className="mg-led-bar" aria-hidden="true">
        <i style={{ width: Math.round(m.water.f * 100) + '%' }} />
      </div>
      <div className="mg-led-foot">
        <span>{m.water.leftText}</span>
        {n && (
          <button
            type="button"
            id="wd-next-more"
            className="mg-led-more"
            onClick={(e) => n.secondary.run(e.currentTarget)}
          >
            {n.secondary.label}
          </button>
        )}
      </div>
    </section>
  );
}

export function Ghats({ m, a, peek, onPeek }: WorldProps & { peek: boolean; onPeek: () => void }) {
  const stage = useStage();
  const long = m.name.length > 14;
  return (
    <section className="mg-ghats" data-zone="ghats">
      <div className="mg-art" aria-hidden="true">
        <div className="mg-sky" />
        <div className="mg-clear mg-py" style={{ ['--p' as string]: '130px' }}>
          <div className="mg-blue" />
          <div className="mg-orb" />
          <div className="mg-bow mg-bow-sky">
            <i />
          </div>
        </div>
        <div className="mg-clouds mg-py" style={{ ['--p' as string]: '110px' }}>
          <Pic className="mg-c1" src={st0} x={0} y={-14} w={560} h={213} />
          <Pic className="mg-c2" src={st1} x={0} y={84} w={470} h={178} />
          <Pic className="mg-c3" src={st1} x={0} y={20} w={400} h={151} />
        </div>
        <div className="mg-hills mg-py" style={{ ['--p' as string]: '60px' }}>
          <Pic src={hills} x={0} y={0} w={390} h={380} />
          <Fall x={120} y={152} w={9} h={66} />
          <Fall x={117} y={218} w={15} h={46} s={0.95} />
          <Fall x={251} y={104} w={7} h={50} />
          <Fall x={265} y={160} w={11} h={58} />
          <Fall x={41} y={60} w={6} h={40} />
          <Fall x={347} y={190} w={13} h={52} s={0.95} />
        </div>
        <Pic className="mg-mist mg-m1" src={mistA} x={-110} y={300} w={660} h={130} />
        <Pic className="mg-mist mg-m2" src={mistB} x={-70} y={392} w={660} h={120} />
        <div className="mg-line">
          <div className="mg-train">
            <Pic src={train} x={0} y={0} w={832} h={65} />
          </div>
        </div>
        <Pic src={via} x={0} y={444} w={390} h={165} />
        <Pic className="mg-mist mg-m3" src={mistB} x={-90} y={486} w={640} h={120} />
        <Pic className="mg-palm mg-pB" src={palmB} x={274} y={326} w={196} h={290} t={340} a={5} />
        <Pic className="mg-palm mg-pA" src={palmA} x={-104} y={296} w={226} h={330} t={30} a={5} />
        <Pic src={grass} x={-10} y={552} w={410} h={68} />
        <Pic src={grass} x={-30} y={574} w={440} h={74} style={{ transform: 'scaleX(-1)' }} />
        <div className="mg-tint" />
        <div className="mg-line mg-lights">
          <div className="mg-train">
            <Pic src={lights} x={0} y={0} w={832} h={65} />
          </div>
        </div>
        <div className="mg-stars">
          {STARS.map(([x, y]) => (
            <i key={x} style={{ left: x, top: y }} />
          ))}
        </div>
        <Pic className="mg-mist mg-fog" src={mistA} x={-130} y={170} w={700} h={330} />
        <Rain />
        {m.weather === 'storm' && !peek && (
          <>
            <svg className="mg-bolt" viewBox="0 0 90 150" width="90" height="150" fill="none" strokeLinejoin="round">
              <path d="M52 0l-14 40 18 6-26 40 14 6-22 54" strokeWidth="2.600" />
              <path d="M38 40l-20 18M44 92l18 22" strokeWidth="1.500" />
            </svg>
            <div className="mg-flash" />
          </>
        )}
        <div className="mg-scrim" />
      </div>
      <button type="button" className="mg-shake" aria-label="Shake the palms" onClick={() => gust(stage.current)} />
      <header className="mg-head">
        <div className="mg-hi">
          <h1 className={long ? 'is-long' : ''}>
            {m.greeting}
            {m.name ? (
              <>
                ,<br />
                {m.name}
              </>
            ) : null}
          </h1>
          <p>{m.date}</p>
        </div>
        <div className="mg-plates">
          <Bell m={m} a={a} />
          <button
            type="button"
            className="mg-plate"
            id="wd-sky"
            aria-pressed={peek}
            aria-label={peek ? 'Bring the rain back' : 'Let the sky clear'}
            onClick={onPeek}
          >
            <Mark name={peek ? 'sun' : 'rain'} size={26} />
          </button>
        </div>
      </header>
      {m.show('next') && <Board m={m} />}
    </section>
  );
}
