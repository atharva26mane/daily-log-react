// Ocean Depth: one dive from the boat to the sea floor. Surface (sky, boat), rope (next, to-dos, the day), reef (the
// week), a calm stretch for the extra cards, then the submarine and today's water.
import { Extras, WorldFoot } from '../parts';
import { animateAll, gust, Stage, useEvery, useStage } from '../stage';
import type { WorldProps } from '../types';
import { Dive } from './dive';
import { Reef } from './reef';
import { Rope } from './rope';
import { Surface } from './surface';
import './ocean.css';

function Scene({ m, a }: WorldProps) {
  const stage = useStage();
  useEvery(14000, () => gust(stage.current));
  // touching the water: the fish dart away and come back
  const poke = () => {
    gust(stage.current);
    animateAll(stage.current, '[data-f]', (n) =>
      n.animate(
        [
          { translate: '0 0' },
          {
            translate: `${50 + Math.random() * 70}px ${Math.random() * 44 - 22}px`,
            offset: 0.28,
            easing: 'ease-in-out',
          },
          { translate: '0 0' },
        ],
        { duration: 2600, easing: 'cubic-bezier(.1,.8,.3,1)' },
      ),
    );
  };
  return (
    <>
      <Surface m={m} a={a} onPoke={poke} />
      <Rope m={m} a={a} />
      {m.show('week') && <Reef m={m} a={a} />}
      <div className="oc-calm">
        <Extras m={m} />
      </div>
      <Dive m={m} a={a} />
      <div className="oc-bottom">
        <WorldFoot />
      </div>
    </>
  );
}

export default function Ocean({ m, a }: WorldProps) {
  return (
    <Stage className="wd-ocean" label="Home" m={m}>
      <Scene m={m} a={a} />
    </Stage>
  );
}
