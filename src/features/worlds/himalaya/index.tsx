// Stars to Rooftop: space, the Himalaya (the week, next), the village (to-dos), the ghat road (today), the rooftop
// kite (water). The top is space and stays dark; everything below follows the time of day and the weather.
import mistA from '../../../assets/worlds/himalaya/w1_mistA.webp';
import mistB from '../../../assets/worlds/himalaya/w1_mistB.webp';
import { Extras } from '../parts';
import { gust, Pic, Stage, useEvery, useStage } from '../stage';
import type { WorldProps, WorldWeather } from '../types';
import { Roof } from './roof';
import { Board, Sky } from './sky';
import { Road, Village } from './village';
import './himalaya.css';

function Weather({ kind }: { kind: WorldWeather }) {
  if (!kind || kind === 'cloud') return null;
  return (
    <div className="him-weather" aria-hidden="true">
      <div>
        {kind === 'fog' ? (
          <>
            <Pic src={mistA} x={-150} y={90} w={760} h={260} className="him-fog" />
            <Pic src={mistB} x={-150} y={430} w={760} h={280} className="him-fog is-2" />
          </>
        ) : (
          <>
            <i className={kind === 'snow' ? 'him-snow' : 'him-rain'} />
            <i className={(kind === 'snow' ? 'him-snow' : 'him-rain') + ' is-2'} />
            {kind === 'storm' && <i className="him-flash" />}
          </>
        )}
      </div>
    </div>
  );
}

function Scene({ m, a }: WorldProps) {
  const stage = useStage();
  useEvery(15000, () => gust(stage.current));
  return (
    <>
      <Sky m={m} a={a} />
      <Board m={m} a={a} />
      <Village m={m} a={a} />
      <Road m={m} a={a} />
      <div className="him-calm">
        <Extras m={m} />
      </div>
      <Roof m={m} a={a} />
      <Weather kind={m.weather} />
    </>
  );
}

export default function Himalaya({ m, a }: WorldProps) {
  return (
    <Stage className="wd-himalaya" label="Home" m={m}>
      <Scene m={m} a={a} />
    </Stage>
  );
}
