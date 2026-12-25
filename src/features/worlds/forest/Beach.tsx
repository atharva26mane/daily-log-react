import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from '../../../components/kit';
import { Extras } from '../parts';
import { Pic } from '../stage';
import type { WorldProps } from '../types';
import { art } from './art';

const TILT = [-14, 9, -6, 16, 12, -10, 5];
const DROP = [14, 0, 18, 2, 6, 14, 0];
const SAY_MS = 5000;

function CrabBody() {
  return (
    <span className="fo-crab" aria-hidden="true">
      <i style={{ backgroundImage: `url(${art('w1_crab')})` }} />
    </span>
  );
}

export function Beach({ m, a }: WorldProps) {
  const { water } = m;
  const [says, setSays] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const speak = useCallback(() => {
    setSays(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSays(false), SAY_MS);
  }, []);
  // the moment the goal is reached, from anywhere
  const was = useRef(water.reached);
  useEffect(() => {
    if (water.reached && !was.current) speak();
    was.current = water.reached;
  }, [water.reached, speak]);
  const line = water.reached
    ? 'Party time!'
    : water.f > 0.5
      ? 'Nice going.'
      : water.ml > 0
        ? 'My feet are still dry.'
        : 'Where is the sea?';
  return (
    <section className="fo-beach" data-zone="" aria-label="This week">
      <div className="fo-art fo-sandart" aria-hidden="true">
        <div className="fo-sand" style={{ backgroundImage: `url(${art('sand')})` }} />
      </div>
      <div className="fo-ashore">
        {m.show('week') && (
          <div className="fo-week">
            <h2>Your week on the shore</h2>
            <p>Coral shells are days you reached your goal.</p>
            <div className="fo-shells">
              {m.week.map((d, i) => (
                <button
                  key={d.key}
                  type="button"
                  data-day={d.key}
                  data-future={d.future ? '1' : undefined}
                  aria-label={d.label}
                  disabled={d.future}
                  onClick={() => {
                    haptic('tap');
                    a.openDay(d.key);
                  }}
                  style={{ marginTop: DROP[i] }}
                >
                  <span className="fo-shell" style={{ transform: `rotate(${TILT[i]}deg)` }}>
                    <img src={art('w1_shellB')} alt="" />
                    {(d.reached || d.today) && (
                      <img
                        src={art('w1_shellA')}
                        alt=""
                        className="fo-coral"
                        // today's shell colours from the base up as you drink
                        style={d.reached ? undefined : { clipPath: `inset(${Math.round((1 - d.p) * 72 + 14)}% 0 0 0)` }}
                      />
                    )}
                  </span>
                  <span className={'fo-dayname' + (d.today ? ' fo-today' : '')}>{d.name}</span>
                </button>
              ))}
              <img className="fo-star" src={art('w1_star')} alt="" aria-hidden="true" />
            </div>
          </div>
        )}
        <Extras m={m} />
        <div className="fo-crabs">
          <Pic src={art('w1_turret')} x={14} y={102} w={66} h={49} style={{ transform: 'rotate(-24deg)' }} />
          <Pic src={art('w1_hole')} x={244} y={122} w={124} h={83} />
          <div className="fo-strip">
            {water.reached && (
              <>
                <span className="fo-guest" style={{ left: -34 }}>
                  <CrabBody />
                </span>
                <span className="fo-guest fo-guest2" style={{ left: 10 }}>
                  <CrabBody />
                </span>
              </>
            )}
            <button
              type="button"
              id="wd-crab"
              aria-label="Crab"
              data-says={says ? '1' : undefined}
              onClick={() => {
                haptic('tap');
                speak();
              }}
            >
              <CrabBody />
            </button>
          </div>
          <div role="status" className="fo-says">
            {says && (
              <p>
                {water.text} ml. {line}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
