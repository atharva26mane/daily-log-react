import { useState, type ReactNode } from 'react';
import { Icon } from '../../../components/kit';
import { Pic, useCount } from '../stage';
import { WATER_STEPS, type WorldProps } from '../types';
import { art } from './art';

const STONE = [
  { w: 84, up: 0 },
  { w: 94, up: 6 },
  { w: 98, up: 4 },
  { w: 112, up: 12 },
];

export function Sea({ m, a, children }: WorldProps & { children: ReactNode }) {
  const { water } = m;
  const shown = useCount(water.ml);
  const [drops, setDrops] = useState<Record<number, number>>({});
  const wet = m.weather === 'rain' || m.weather === 'storm';
  return (
    <section className="fo-seazone" data-zone="" aria-label="Water today">
      <div className="fo-art" aria-hidden="true">
        {/* low tide 46 px down the beach, high tide 50 px up it */}
        <div className="fo-sea" style={{ transform: `translateY(${Math.round(46 - water.f * 96)}px)` }}>
          <Pic src={art('w1_wet')} x={-50} y={-86} w={500} h={150} style={{ animation: 'fo-wet 9s ease-in-out infinite' }} />
          <img className="wd-pic fo-deep" src={art('w1_sea')} alt="" />
          <Pic src={art('w1_foamC')} x={-70} y={60} w={520} h={150} style={{ opacity: 0.55, animation: 'fo-drift 13s ease-in-out infinite' }} />
          <Pic src={art('w1_foamB')} x={-90} y={-34} w={520} h={156} style={{ animation: 'fo-wave 9s cubic-bezier(.45,.05,.45,.95) -4.5s infinite' }} />
          <Pic src={art('w1_foamA')} x={-50} y={-36} w={500} h={150} style={{ animation: 'fo-wave 9s cubic-bezier(.45,.05,.45,.95) infinite' }} />
        </div>
        <div className="fo-depth" />
        {water.reached &&
          Array.from({ length: 9 }, (_, i) => (
            <i key={i} className="fo-glint" style={{ left: (i * 97 + 30) % 370, top: 70 + ((i * 43) % 120), animationDelay: -i * 0.7 + 's' }} />
          ))}
        {wet && (
          <div className="fo-rainbox fo-searain">
            <i className="fo-rain" />
          </div>
        )}
      </div>
      <div className="fo-water">
        <div className="fo-amount">
          <div>
            <h2 id="wd-ml">{shown.toLocaleString('en-IN')}</h2>
            <p id="wd-left">
              {water.reached ? 'High tide. Goal reached' : 'ml today, ' + water.leftText.replace(' ml to go', ' to go')}
            </p>
          </div>
          <button type="button" id="wd-undo" aria-label="Undo last water" disabled={!water.canUndo} onClick={() => a.undoWater()}>
            <Icon name="undo" />
          </button>
        </div>
        <div className="fo-stones">
          {WATER_STEPS.map((n, i) => {
            const { w, up } = STONE[i];
            const h = Math.round((w * 250) / 300);
            return (
              <button
                key={n}
                type="button"
                data-add={n}
                aria-label={'Add ' + n + ' ml'}
                style={{ width: w, height: h, marginBottom: up }}
                onClick={() => {
                  setDrops((d) => ({ ...d, [n]: (d[n] || 0) + 1 }));
                  a.addWater(n);
                }}
              >
                {!!drops[n] && <i key={'r' + drops[n]} className="fo-ripple" aria-hidden="true" />}
                <span key={'s' + (drops[n] || 0)} className={drops[n] ? 'fo-stone fo-plop' : 'fo-stone'}>
                  <img src={art('w1_peb' + i)} alt="" />
                  <b style={{ fontSize: Math.round(16 + w / 28) }}>+{n}</b>
                </span>
              </button>
            );
          })}
        </div>
        <p className="fo-hint">
          {water.reached ? 'The sea is full. You can still add more' : 'Drop a stone and the sea climbs the beach'}
        </p>
        {children}
      </div>
    </section>
  );
}
