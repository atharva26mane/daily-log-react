// The painted backdrop of the today page: .hm-bg (home sky, old index.html ~1809-1828), .theme-bg (~1829-1833),
// the .sky-fx layer that buildFx adds (~5217-5232) with the weather layers (~7302-7313), the ground fireflies
// (~10190-10196), the time-of-day mood (applyMood ~5272-5290) and the tree scene
// that replaces .forest (~10862-10934).
import { useEffect, useMemo, useRef } from 'react';
import { readTheme } from '../../app/body';
import { hourOf, moodFor, seasonFor, skyColors, skyColorsOn, sunMoon } from '../../lib/home/sky';
import {
  bendAt,
  FRAME_MS,
  gustAt,
  GUST_PETALS,
  HOLD_BUZZ,
  HOLD_MS,
  nextOpens,
  openGust,
  petalAlpha,
  pickScene,
  randomGust,
  RANDOM_GUST_MS,
  SCENES,
  sceneSize,
  spawnPetals,
  START_PETALS,
  stepPetal,
  STRIP,
  strayPetal,
  TAP_GUST,
  VIEWER_HINT,
  windAt,
  type Petal,
} from '../../lib/forest/tree';
import { Kite } from './art.svg';
import { buzz, reducedMotion } from './homeBus';
import { setNote } from '../../app/actions';

const STARS: [number, number, number, number][] = [
  [33.4, 4.92, -3.3, 3.2],
  [53.4, 10.51, -0.3, 4.5],
  [6.5, 12.27, -0.3, 3.3],
  [42.9, 22.5, -0.6, 3.7],
  [62.0, 25.64, -2.9, 4.2],
  [94.8, 2.21, -4.3, 3.9],
  [16.6, 4.06, -1.5, 5.4],
  [20.0, 16.12, -3.2, 4.1],
  [54.5, 2.63, -0.3, 3.6],
  [67.0, 12.12, -1.6, 4.8],
  [45.6, 8.79, -4.0, 5.1],
  [25.9, 15.94, -2.6, 5.6],
  [71.6, 8.49, -4.9, 3.4],
  [42.3, 20.69, -0.8, 4.5],
  [6.7, 18.37, -3.8, 4.7],
  [85.3, 9.16, -3.5, 4.8],
];
const SMOKE: [number, number, number][] = [
  [47.26, 86.97, -0.0],
  [47.26, 86.97, -3.0],
  [61.69, 84.37, -1.1],
  [61.69, 84.37, -4.1],
  [73.88, 83.8, -2.2],
  [73.88, 83.8, -5.2],
  [83.54, 82.94, -3.3],
  [83.54, 82.94, -6.3],
  [89.63, 82.2, -4.4],
  [89.63, 82.2, -7.4],
];
const pct = (n: number, d = 1) => n.toFixed(d) + '%';

/** `.hm-bg`: the home sky (stars, aurora, clouds, chimney smoke, birds) and the kite. */
export function HomeBg() {
  return (
    <div className="hm-bg" aria-hidden="true">
      <div className="hm-top">
        {STARS.map(([l, t, d, u], i) => (
          <i
            key={i}
            className="hm-star"
            style={{
              left: pct(l),
              top: pct(t, 2),
              animationDelay: d.toFixed(1) + 's',
              animationDuration: u.toFixed(1) + 's',
            }}
          ></i>
        ))}
        <i className="hm-aur"></i>
        <i className="hm-cloud" style={{ top: '56.45%' }}></i>
        <i className="hm-cloud c2" style={{ top: '60.36%' }}></i>
        {SMOKE.map(([l, t, d], i) => (
          <i
            key={i}
            className="hm-smoke"
            style={{ left: pct(l, 2), top: pct(t, 2), animationDelay: (d === 0 ? '-0.0' : d.toFixed(1)) + 's' }}
          ></i>
        ))}
        <div className="hm-birds" style={{ top: '68.61%' }}>
          <svg viewBox="0 0 60 24">
            <path d="M2 8 Q7 2 12 8 Q17 2 22 8" />
            <path d="M28 16 Q32 11 36 16 Q40 11 44 16" />
            <path d="M46 6 Q49 2 52 6 Q55 2 58 6" />
          </svg>
        </div>
      </div>
      <div className="hm-fill"></div>
      <div className="hm-bot">
        <Kite />
      </div>
    </div>
  );
}

/** `.theme-bg`: the Volcano / Himalaya layers. */
export function ThemeBg() {
  return (
    <div className="theme-bg" aria-hidden="true">
      <div className="tl tl-top">
        <div className="lv lv-glow"></div>
        <div className="lv lv-flow">
          <i></i>
        </div>
        <i className="puff"></i>
        <i className="puff"></i>
        <i className="puff"></i>
      </div>
      <div className="tl tl-mid">
        <div className="lv lv-glow"></div>
        <div className="lv lv-flow">
          <i></i>
        </div>
        <div className="glow core"></div>
      </div>
      <div className="tl tl-bot">
        <div className="lv lv-glow"></div>
        <div className="lv lv-flow">
          <i></i>
        </div>
        <div className="glow mold"></div>
        <i className="ember"></i>
        <i className="ember"></i>
        <i className="ember"></i>
        <i className="ember"></i>
      </div>
    </div>
  );
}

const CLOUD_D =
  'M20 44 C6 44 2 30 14 26 C14 14 30 8 40 18 C46 6 70 6 76 20 C90 14 106 22 102 34 C112 36 112 44 100 44Z';
function Cloud({ c }: { c: string }) {
  return (
    <div className={'cloud ' + c}>
      <svg viewBox="0 0 120 50" aria-hidden="true">
        <path d={CLOUD_D} />
      </svg>
    </div>
  );
}

/** `.sky-fx`: sun, moon, 22 twinkling stars placed at random once, 3 clouds, 2 birds. */
export function SkyFx() {
  const stars = useMemo(
    () =>
      Array.from({ length: 22 }, () => ({
        left: (Math.random() * 100).toFixed(1) + '%',
        top: (4 + Math.random() * 190).toFixed(0) + 'px',
        animationDelay: '-' + (Math.random() * 5).toFixed(1) + 's',
        animationDuration: (3 + Math.random() * 3).toFixed(1) + 's',
      })),
    [],
  );
  return (
    <div className="sky-fx" aria-hidden="true">
      <div className="orb sun"></div>
      <div className="orb moon"></div>
      {stars.map((s, i) => (
        <i key={i} className="star" style={s}></i>
      ))}
      <Cloud c="c1" />
      <Cloud c="c2" />
      <Cloud c="c3" />
      <svg className="bird" viewBox="0 0 26 12" aria-hidden="true">
        <path d="M1 8 Q7 1 13 7 Q19 1 25 8" />
      </svg>
      <svg className="bird b2" viewBox="0 0 26 12" aria-hidden="true">
        <path d="M1 8 Q7 1 13 7 Q19 1 25 8" />
      </svg>
      <WxLayers />
    </div>
  );
}

/**
 * Weather layers the old weather block added at the end of every .sky-fx (`layer()`, old index.html ~7302-7313):
 * 46 rain drops, 30 snow flakes, fog and a storm flash. They are always there; body[data-wx] (set by the
 * weather sky in settings/effects.ts) shows the right one through the copied CSS.
 */
function WxLayers() {
  const { rain, snow } = useMemo(
    () => ({
      rain: Array.from({ length: 46 }, () => ({
        left: (Math.random() * 100).toFixed(1) + '%',
        animationDelay: '-' + (Math.random() * 1.2).toFixed(2) + 's',
        animationDuration: (0.55 + Math.random() * 0.4).toFixed(2) + 's',
      })),
      snow: Array.from({ length: 30 }, () => ({
        left: (Math.random() * 100).toFixed(1) + '%',
        animationDelay: '-' + (Math.random() * 8).toFixed(1) + 's',
        animationDuration: (5 + Math.random() * 5).toFixed(1) + 's',
      })),
    }),
    [],
  );
  return (
    <>
      <div className="wx-rain">
        {rain.map((s, i) => (
          <i key={i} style={s}></i>
        ))}
      </div>
      <div className="wx-snow">
        {snow.map((s, i) => (
          <i key={i} style={s}></i>
        ))}
      </div>
      <div className="wx-fog"></div>
      <div className="wx-flash"></div>
    </>
  );
}

/**
 * `.ground-fx`: 12 small fireflies on the forest floor, first child of #main-screen .ground (old ~10190-10196).
 * CSS shows them only at night in the Forest theme, and not on the Home / Water views.
 */
export function GroundFx() {
  const flies = useMemo(
    () =>
      Array.from({ length: 12 }, () => ({
        left: (4 + Math.random() * 92).toFixed(0) + '%',
        top: (2 + Math.random() * 90).toFixed(0) + '%',
        animationDelay: '-' + (Math.random() * 6).toFixed(1) + 's,-' + (Math.random() * 12).toFixed(1) + 's',
        animationDuration: (4 + Math.random() * 4).toFixed(1) + 's,' + (10 + Math.random() * 8).toFixed(1) + 's',
      })),
    [],
  );
  return (
    <div className="ground-fx" aria-hidden="true">
      {flies.map((s, i) => (
        <i key={i} className="gfly" style={s}></i>
      ))}
    </div>
  );
}

/** applyMood: body data-mood / data-season, sun and moon position, sky colours. Every 60 s, on body class change. */
export function applyMood(past: boolean): void {
  const b = document.body;
  const st = b.style;
  const now = new Date();
  const fh = (window as unknown as { __forceHour?: number }).__forceHour;
  const h = hourOf(now, typeof fh === 'number' ? fh : undefined);
  b.dataset.mood = moodFor(h, past);
  const sm = sunMoon(h);
  st.setProperty('--sun-x', sm.sunX);
  st.setProperty('--sun-y', sm.sunY);
  st.setProperty('--sun-o', sm.sunO);
  b.dataset.season = seasonFor(now.getMonth() + 1);
  const c = skyColorsOn({ weather: !!b.dataset.wx, theme: readTheme(), viewingPastDay: past }) ? skyColors(h) : null;
  if (c) {
    st.setProperty('--sky-top', c.top);
    st.setProperty('--sky-bottom', c.bottom);
  } else {
    st.removeProperty('--sky-top');
    st.removeProperty('--sky-bottom');
  }
  st.setProperty('--moon-x', sm.moonX);
  st.setProperty('--moon-y', sm.moonY);
  st.setProperty('--moon-o', sm.moonO);
}

export function useMood(past: boolean) {
  useEffect(() => {
    let on = false;
    const run = () => {
      if (on) return;
      on = true;
      try {
        applyMood(past);
      } finally {
        on = false;
      }
    };
    run();
    const t = setInterval(run, 60000);
    const mo = new MutationObserver(run);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-wx'] });
    const vis = () => {
      if (!document.hidden) run();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      mo.disconnect();
      document.removeEventListener('visibilitychange', vis);
    };
  }, [past]);
}

// ---------- the tree photo with wind, petals, fog; tap = gust, hold = full-screen photo ----------
let viewerEl: HTMLDivElement | null = null;
function viewer(on: boolean, cur: number) {
  if (!on) {
    if (viewerEl) viewerEl.classList.remove('on');
    return;
  }
  if (!viewerEl || !viewerEl.isConnected) {
    const v = document.createElement('div');
    v.id = 'tree-view';
    const sky = document.createElement('div');
    sky.className = 'tv-sky';
    const img = document.createElement('img');
    img.className = 'tv-img';
    img.alt = '';
    const cap = document.createElement('div');
    cap.className = 'tv-cap';
    const hint = document.createElement('div');
    hint.className = 'tv-hint';
    hint.textContent = VIEWER_HINT;
    v.append(sky, img, cap, hint);
    v.addEventListener('click', () => viewer(false, cur));
    document.body.appendChild(v);
    viewerEl = v;
  }
  const v = viewerEl;
  (v.querySelector('.tv-img') as HTMLImageElement).src = import.meta.env.BASE_URL + SCENES[cur].src;
  (v.querySelector('.tv-cap') as HTMLElement).textContent = SCENES[cur].n;
  requestAnimationFrame(() => v.classList.add('on'));
}

/** `.forest.tod-forest` inside .sky. */
export function TreeScene() {
  const forest = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const f = forest.current;
    const box = boxRef.current;
    const cv = cvRef.current;
    if (!f || !box || !cv) return;
    const sky = f.closest('.sky');
    if (sky) sky.classList.add('has-scene');
    document.body.classList.add('has-tod');
    let cx: CanvasRenderingContext2D | null = null;
    try {
      cx = cv.getContext('2d');
    } catch {
      cx = null;
    }
    const reduce = reducedMotion();
    const cur = pickScene(Date.now());
    let W = 0;
    let H = 0;
    let dpr = 1;
    let petals: Petal[] = [];
    let gustT = -99;
    let gustAmp = 0;
    let vis = true;
    let lastT = 0;
    let raf = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const img = new Image();
    const size = () => {
      const s = sceneSize(box.clientWidth, window.devicePixelRatio);
      W = s.W;
      H = s.H;
      dpr = s.dpr;
      cv.width = W;
      cv.height = H;
    };
    const spawn = (n: number) => {
      petals = spawnPetals(petals, n, W, H, dpr, SCENES[cur].petal, Math.random);
    };
    const gust = (a: number) => {
      gustT = performance.now() / 1000;
      gustAmp = a || 1;
      spawn(GUST_PETALS);
    };
    const frame = (ts: number) => {
      raf = requestAnimationFrame(frame);
      if (!vis || document.hidden || !img.complete || !img.naturalWidth || !cx) return;
      if (ts - lastT < FRAME_MS) return;
      lastT = ts;
      const t = ts / 1000;
      const base = SCENES[cur].base * H;
      const g = gustAt(gustAmp, t - gustT);
      cx.clearRect(0, 0, W, H);
      const sw = img.naturalWidth;
      const sh = img.naturalHeight;
      const k = sh / H;
      for (let y = 0; y < base; y += STRIP) {
        const amp = bendAt(y, base, t, g, dpr, reduce);
        cx.drawImage(img, 0, y * k, sw, Math.min(STRIP, H - y) * k + 1, amp, y, W, Math.min(STRIP, H - y) + 1);
      }
      cx.drawImage(img, 0, base * k, sw, sh - base * k, 0, base, W, H - base);
      const wind = windAt(t, g);
      const next: Petal[] = [];
      for (const p of petals) {
        const n = stepPetal(p, t, wind, W, H, dpr);
        if (!n) continue;
        next.push(n);
        cx.save();
        cx.globalAlpha = petalAlpha(n.y, H);
        cx.translate(n.x, n.y);
        cx.rotate(n.a);
        cx.fillStyle = n.c;
        cx.beginPath();
        cx.ellipse(0, 0, n.r, n.r * 0.62, 0, 0, 6.283);
        cx.fill();
        cx.restore();
      }
      petals = next;
      if (strayPetal(petals.length, reduce, Math.random())) spawn(1);
    };
    img.onload = () => {
      size();
      spawn(START_PETALS);
      try {
        const n = nextOpens(localStorage.getItem('dl_opens'));
        setNote('dl_opens', String(n));
        const og = openGust(n);
        if (og) timers.push(setTimeout(() => gust(og.amp), og.afterMs));
      } catch {
        /* storage off */
      }
    };
    img.src = import.meta.env.BASE_URL + SCENES[cur].src;
    const onResize = () => {
      if (img.complete) size();
    };
    window.addEventListener('resize', onResize);
    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((e) => (vis = e[0].isIntersecting), { threshold: 0 });
      io.observe(box);
    }
    let hold: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    const down = () => {
      held = false;
      clearTimeout(hold);
      hold = setTimeout(() => {
        held = true;
        buzz(HOLD_BUZZ);
        viewer(true, cur);
      }, HOLD_MS);
    };
    const up = () => clearTimeout(hold);
    const click = (e: MouseEvent) => {
      if (held) {
        held = false;
        e.stopImmediatePropagation();
        return;
      }
      gust(TAP_GUST);
      // the old .forest tap also replays the sway
      f.classList.remove('sway');
      void f.offsetWidth;
      f.classList.add('sway');
    };
    f.addEventListener('pointerdown', down);
    f.addEventListener('pointerup', up);
    f.addEventListener('pointerleave', up);
    f.addEventListener('pointercancel', up);
    f.addEventListener('click', click, true);
    const rg = setInterval(() => {
      if (document.hidden || !vis) return;
      const a = randomGust(Math.random(), Math.random());
      if (a !== null) gust(a);
    }, RANDOM_GUST_MS);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(rg);
      clearTimeout(hold);
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      if (io) io.disconnect();
      f.removeEventListener('pointerdown', down);
      f.removeEventListener('pointerup', up);
      f.removeEventListener('pointerleave', up);
      f.removeEventListener('pointercancel', up);
      f.removeEventListener('click', click, true);
      img.onload = null;
    };
  }, []);
  return (
    <div className="forest tod-forest" aria-hidden="true" ref={forest}>
      <div className="tod-box" id="tod-box" ref={boxRef}>
        <canvas id="tod-canvas" ref={cvRef}></canvas>
        <div className="tod-fog" aria-hidden="true"></div>
        <div className="tod-base" aria-hidden="true"></div>
      </div>
    </div>
  );
}
