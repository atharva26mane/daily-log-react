// Volcano to Foundry: the lava of a smoking volcano runs down into the earth (next, to-dos, the day), through the
// foundry, to the week on a chain and the tank where today's water cools today's bar to steel.
import { Extras } from '../parts';
import { animateAll, gust, Stage, useEvery, useStage } from '../stage';
import type { WorldProps } from '../types';
import { Earth } from './earth';
import { Foundry, Week } from './foundry';
import { Mountain } from './mountain';
import { Tank } from './tank';
import './volcano.css';

function Scene({ m, a }: WorldProps) {
  const stage = useStage();
  useEvery(17000, () => gust(stage.current));
  const erupt = () => {
    const el = stage.current;
    gust(el);
    animateAll(el, '[data-pf]', (n) =>
      n.animate([{ scale: '1' }, { scale: '1.6', offset: 0.35 }, { scale: '1' }], {
        duration: 5200,
        delay: Number(n.dataset.pf) * 90,
        easing: 'ease-out',
      }),
    );
    animateAll(el, '[data-bomb]', (n) => {
      const x = Number(n.dataset.x);
      const up = Number(n.dataset.up);
      n.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1, easing: 'cubic-bezier(.2,.7,.5,1)' },
          {
            transform: `translate(${x * 0.5}px, ${-up}px) scale(1.1)`,
            opacity: 1,
            offset: 0.45,
            easing: 'cubic-bezier(.5,0,.8,.4)',
          },
          { transform: `translate(${x}px, 190px) scale(.7)`, opacity: 0 },
        ],
        { duration: 2300, delay: Number(n.dataset.bomb) * 110 },
      );
    });
    animateAll(el, '.vo-crater', (n) =>
      n.animate([{ scale: '1' }, { scale: '3', offset: 0.2 }, { scale: '1' }], { duration: 3000, easing: 'ease-out' }),
    );
    animateAll(el, '.vo-top', (n) =>
      n.animate(
        [
          { translate: '0 0' },
          { translate: '2px -2px' },
          { translate: '-2px 2px' },
          { translate: '1px 1px' },
          { translate: '0 0' },
        ],
        { duration: 420, iterations: 2 },
      ),
    );
  };
  return (
    // everything stands in front of dark rock or a deep sky, so the kit's dark colours apply in both modes
    <div className="vo" data-mode="dark">
      <Mountain m={m} a={a} onErupt={erupt} />
      <Earth m={m} a={a} />
      <Foundry />
      {m.show('week') && <Week m={m} a={a} />}
      <div className="vo-calm">
        <Extras m={m} />
      </div>
      <Tank m={m} a={a} />
    </div>
  );
}

export default function Volcano({ m, a }: WorldProps) {
  return (
    <Stage className="wd-volcano" label="Home" m={m}>
      <Scene m={m} a={a} />
    </Stage>
  );
}
