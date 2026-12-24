import { Bell, Extras, SayLine, WorldFoot } from '../parts';
import { Stage } from '../stage';
import type { WorldProps } from '../types';

export default function Ocean({ m, a }: WorldProps) {
  return (
    <Stage className="wd-ocean" label="Home" m={m}>
      <h1>
        {m.greeting} {m.name}
      </h1>
      <Bell m={m} a={a} />
      <p id="wd-ml">{m.water.text}</p>
      <SayLine a={a} />
      <Extras m={m} />
      <WorldFoot />
    </Stage>
  );
}
