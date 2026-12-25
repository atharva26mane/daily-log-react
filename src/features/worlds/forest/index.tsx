// Forest to Shore: pines and hills, the soil with the root of the day, the beach of the week, the sea of today's water.
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from '../../../components/kit';
import { WorldFoot } from '../parts';
import { Stage } from '../stage';
import type { WorldModel, WorldProps, WorldWeather } from '../types';
import { Beach } from './Beach';
import { Sea } from './Sea';
import { Sky } from './Sky';
import { Soil } from './Soil';
import { Wind } from './Wind';
import './forest.css';

const PARTS: WorldModel['part'][] = ['dawn', 'day', 'dusk', 'night'];
const SKIES: WorldWeather[] = [null, 'rain', 'snow', 'fog', 'storm', 'cloud'];
const PEEK_MS = 12_000;

export default function Forest({ m, a }: WorldProps) {
  // a look at another time or weather by hand: it goes back to the real one by itself
  const [peek, setPeek] = useState<Partial<Pick<WorldModel, 'part' | 'weather'>>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const look = useCallback((p: typeof peek) => {
    haptic('tap');
    setPeek((o) => ({ ...o, ...p }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPeek({}), PEEK_MS);
  }, []);
  const s: WorldModel = { ...m, ...peek };
  return (
    <Stage className="wd-forest" label="Home" m={s}>
      <Wind m={m} storm={s.weather === 'storm'} />
      <Sky
        m={s}
        a={a}
        onTime={() => look({ part: PARTS[(PARTS.indexOf(s.part) + 1) % PARTS.length] })}
        onWeather={() => look({ weather: SKIES[(SKIES.indexOf(s.weather) + 1) % SKIES.length] })}
      />
      <Soil m={s} a={a} />
      <Beach m={s} a={a} />
      <Sea m={s} a={a}>
        <WorldFoot />
      </Sea>
      <div className="fo-tint fo-tint-dawn" aria-hidden="true" />
      <div className="fo-tint fo-tint-dusk" aria-hidden="true" />
      <div className="fo-tint fo-tint-night" aria-hidden="true" />
    </Stage>
  );
}
