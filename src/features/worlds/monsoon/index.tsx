// Monsoon Ghats: one tall wet place. Ghats and the local train, the station board (next), the fogged window (to-dos),
// the waterfall (today), paper boats (week), the dam (water). Design source: docs/worlds/w5.py.
import { useEffect, useState } from 'react';
import { gust, Stage, useEvery, useStage } from '../stage';
import type { WorldProps } from '../types';
import { Cliff } from './Cliff';
import { Dam } from './Dam';
import { Ghats } from './Ghats';
import { River } from './River';
import './monsoon.css';

/** The sky button is only a look: the real sky comes back by itself. */
const PEEK_MS = 20000;

function Wind({ storm }: { storm: boolean }) {
  const stage = useStage();
  useEvery(storm ? 5000 : 9000, () => gust(stage.current));
  return null;
}

export default function Monsoon({ m, a }: WorldProps) {
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(false), PEEK_MS);
    return () => clearTimeout(t);
  }, [peek]);
  return (
    <Stage className={'wd-monsoon' + (peek ? ' is-peek' : '')} label="Home" m={m}>
      <Wind storm={m.weather === 'storm'} />
      <Ghats m={m} a={a} peek={peek} onPeek={() => setPeek((p) => !p)} />
      <Cliff m={m} a={a} />
      <River m={m} a={a} />
      <Dam m={m} a={a} />
    </Stage>
  );
}
