// section#shore: shore crab, the week of shells and the sea (old index.html ~1922-1937). Behaviour: --tide from the
// day's water (renderMain ~4966), renderShells (~5139-5157), sea ripple (~5189-5198), shell tap (~5201-5208), crab
// tap (~5354-5361), sea glints (buildFx ~5233-5239), shore texts per theme (~5847).
import { useMemo, useRef, type CSSProperties } from 'react';
import { readTheme } from '../../app/body';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Card } from '../../components/kit';
import { toast } from '../../components/toast';
import { shoreTexts } from '../../lib/settings/theme';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { dayEntries, getWaterTotal } from '../../lib/water/amount';
import { shells } from '../../lib/water/tank';
import { ShoreCrabSvg } from './art.svg';
import { reducedMotion, useNow } from './homeBus';

const STAR = '20.0,2.0 24.7,14.5 38.1,15.1 27.6,23.5 31.2,36.4 20.0,29.0 8.8,36.4 12.4,23.5 1.9,15.1 15.3,14.5';
const DRIPS: [number, number, number][] = [
  [83, -26, 1.2],
  [92, -4, 1.3],
  [87, -5, 0.8],
  [63, -10, 1.5],
  [87, -33, 1.4],
  [18, -23, 0.8],
  [35, -22, 0.9],
  [77, -27, 0.0],
  [31, -21, 0.4],
  [53, -29, 1.2],
  [13, -30, 1.0],
];
const WAVES: [string, string][] = [
  ['foam', 'M0 26 C75 20 225 32 300 26 C375 20 525 32 600 26 C675 20 825 32 900 26 C975 20 1125 32 1200 26 V60 H0Z'],
  ['l1', 'M0 28 C75 19 225 37 300 28 C375 19 525 37 600 28 C675 19 825 37 900 28 C975 19 1125 37 1200 28 V60 H0Z'],
  ['l2', 'M0 30 C75 22 225 38 300 30 C375 22 525 38 600 30 C675 22 825 38 900 30 C975 22 1125 38 1200 30 V60 H0Z'],
  ['l3', 'M0 30 C75 23 225 37 300 30 C375 23 525 37 600 30 C675 23 825 37 900 30 C975 23 1125 37 1200 30 V60 H0Z'],
];

export const CRAB_GOAL_TOAST = 'Target reached. Nice work!';
export const crabWaterToast = (ml: number) => 'Water so far: ' + ml + ' ml';

export function Shore({ dayKey }: { dayKey: string }) {
  useStore();
  const now = useNow(60000);
  const crab = useRef<HTMLButtonElement>(null);
  const goal = store.waterTarget;
  const water = getWaterTotal(dayEntries(store.data, dayKey));
  const tide = Math.round(Math.min(100, (water / goal) * 100));
  const list = shells(store.data, getTodayKey(now), dayKey, goal);
  const tx = shoreTexts(readTheme());
  const glints = useMemo(
    () =>
      Array.from({ length: 12 }, () => ({
        left: (Math.random() * 100).toFixed(0) + '%',
        top: (20 + Math.random() * 140).toFixed(0) + 'px',
        animationDelay: '-' + (Math.random() * 4).toFixed(1) + 's',
      })),
    [],
  );
  const onCrab = () => {
    const c = crab.current;
    if (c) {
      c.classList.remove('hop');
      void c.offsetWidth;
      c.classList.add('hop');
    }
    const ml = getWaterTotal(dayEntries(store.data, getTodayKey()));
    toast(ml >= goal ? CRAB_GOAL_TOAST : crabWaterToast(ml));
  };
  const onSea = (e: React.MouseEvent<HTMLDivElement>) => {
    const sea = e.currentTarget;
    const r = sea.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.left = e.clientX - r.left + 'px';
    dot.style.top = e.clientY - r.top + 'px';
    sea.appendChild(dot);
    setTimeout(() => dot.remove(), 1400);
  };
  const onShell = (key: string) => {
    ui.setDay(key === getTodayKey() ? null : key);
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <section className="shore" id="shore" style={{ '--tide': tide } as CSSProperties}>
      <svg
        className="deco"
        style={{ left: '6%', top: 250, width: 46, height: 46, transform: 'rotate(-14deg)' }}
        viewBox="0 0 40 40"
      >
        <polygon points={STAR} />
      </svg>
      <svg
        className="deco"
        style={{ right: '9%', top: 330, width: 34, height: 34, transform: 'rotate(22deg)', opacity: 0.7 }}
        viewBox="0 0 40 40"
      >
        <polygon points={STAR} />
      </svg>
      <svg className="deco" style={{ left: '38%', top: 285, width: 14, height: 14, opacity: 0.55 }} viewBox="0 0 10 10">
        <ellipse cx="5" cy="5" rx="5" ry="4" />
      </svg>
      <svg className="deco" style={{ left: '72%', top: 262, width: 10, height: 10, opacity: 0.5 }} viewBox="0 0 10 10">
        <ellipse cx="5" cy="5" rx="5" ry="4" />
      </svg>
      <button className="crab" id="crab" aria-label="Crab. Tap to check your water" ref={crab} onClick={onCrab}>
        <ShoreCrabSvg />
      </button>
      <Card className="shore-inner" title={tx.title}>
        <p className="shore-sub ds-caption">{tx.sub}</p>
        <div className="shells" id="shells">
          {list.map((s) => (
            <button
              key={s.key}
              className={'shell' + (s.met ? ' met' : '') + (s.empty ? ' empty' : '') + (s.sel ? ' sel' : '')}
              data-date={s.key}
              aria-label={s.label}
              onClick={() => onShell(s.key)}
            >
              <svg viewBox="0 0 40 42" aria-hidden="true">
                <path
                  className="sh-body"
                  d="M20 36 C8 33 3 22 7 13 C10 7 16 4 20 4 C24 4 30 7 33 13 C37 22 32 33 20 36Z"
                />
                <path className="sh-rib" d="M20 36 L20 7 M20 36 L11 10 M20 36 L29 10 M20 36 L6 19 M20 36 L34 19" />
                <path className="sh-base" d="M15 36 h10 l-2 4 h-6z" />
              </svg>
              <span className="s-day">{s.day}</span>
              <span className="s-ml">{s.ml}</span>
            </button>
          ))}
        </div>
      </Card>
      <div className="wet" aria-hidden="true"></div>
      <div className="hitfoam" aria-hidden="true"></div>
      {DRIPS.map(([l, b, d], i) => (
        <i
          key={i}
          className="drip"
          style={{ left: l + '%', bottom: 'calc(var(--sea-h) + ' + b + 'px)', animationDelay: d.toFixed(1) + 's' }}
        ></i>
      ))}
      <div className="sea" id="sea" aria-hidden="true" onClick={onSea}>
        <div className="wash">
          {WAVES.map(([c, d]) => (
            <div className={'wl ' + c} key={c}>
              <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
                <path d={d} />
              </svg>
            </div>
          ))}
        </div>
        {glints.map((g, i) => (
          <i key={i} className="glint" style={g}></i>
        ))}
      </div>
    </section>
  );
}
