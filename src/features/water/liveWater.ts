// The tank's live water (a row of 44 springy columns on a canvas) and the tilt of the water surface.
// Port of old index.html round 2 (~10029-10180): tiltLoop, setTilt, onOri, onMotion, devicemotion push, SIM.
// Off with reduced motion; paused when the tank is off screen or the app is hidden.
import { calm, setSim, type Sim } from './fx';
import { WC } from './palette.svg';

/** Shared tilt target (degrees) so the canvas slope follows the phone. */
const tiltState = { tiltT: 0 };

/** Old tilt block: the water surface (--tilt / --slosh on #tank-fill) follows the phone like a spring. */
export function startTilt(fill: HTMLElement): () => void {
  if (calm) return () => {};
  let tilt = 0;
  let tv = 0;
  let raf = 0;
  let oriSeen = false;
  const loop = () => {
    const tiltT = tiltState.tiltT;
    tv += (tiltT - tilt) * 0.045;
    tv *= 0.93;
    tilt += tv;
    tilt = Math.max(-30, Math.min(30, tilt));
    fill.style.setProperty('--tilt', tilt.toFixed(2) + 'deg');
    fill.style.setProperty('--slosh', (Math.min(1, Math.abs(tv) / 1.5) * 6).toFixed(1) + 'px');
    if (Math.abs(tiltT - tilt) > 0.04 || Math.abs(tv) > 0.03) raf = requestAnimationFrame(loop);
    else {
      raf = 0;
      fill.style.setProperty('--tilt', tiltT.toFixed(2) + 'deg');
      tilt = tiltT;
      tv = 0;
    }
  };
  const setTilt = (t: number) => {
    t = Math.max(-24, Math.min(24, t));
    if (Math.abs(t - tiltState.tiltT) < 0.15) return;
    tiltState.tiltT = t;
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const onOri = (e: DeviceOrientationEvent) => {
    if (typeof e.gamma !== 'number') return;
    oriSeen = true;
    if (document.hidden) return;
    setTilt(-e.gamma * 0.8);
  };
  // Android WebView sometimes sends no orientation events but does send motion events
  const onMotion = (e: DeviceMotionEvent) => {
    if (oriSeen) return;
    const g = e.accelerationIncludingGravity;
    if (!g || typeof g.x !== 'number') return;
    if (document.hidden) return;
    setTilt(((Math.asin(Math.max(-1, Math.min(1, g.x / 9.81))) * 180) / Math.PI) * 0.8);
  };
  window.addEventListener('deviceorientation', onOri);
  window.addEventListener('devicemotion', onMotion);
  let ask: (() => void) | null = null;
  try {
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<unknown> } })
      .DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      ask = () => {
        if (ask) document.removeEventListener('pointerup', ask);
        try {
          const r = DOE.requestPermission!();
          if (r && r.catch) r.catch(() => {});
        } catch {
          /* ignore */
        }
      };
      document.addEventListener('pointerup', ask, { once: true });
    }
  } catch {
    /* ignore */
  }
  return () => {
    window.removeEventListener('deviceorientation', onOri);
    window.removeEventListener('devicemotion', onMotion);
    if (ask) document.removeEventListener('pointerup', ask);
    if (raf) cancelAnimationFrame(raf);
  };
}

/** Old SIM: the canvas water. Returns a cleanup. */
export function startLiveWater(tk: HTMLElement, cv: HTMLCanvasElement): () => void {
  if (calm || !cv.getContext) return () => {};
  const ctx = cv.getContext('2d');
  if (!ctx) return () => {};
  const N = 44;
  const h: number[] = [];
  const v: number[] = [];
  let W = 0;
  let H = 0;
  let dpr = 1;
  let level: number | null = null;
  let fillC: string = WC.simFill;
  let waveC: string = WC.simWave;
  let colAt = 0;
  let seen = true;
  let run = false;
  let alive = true;
  type Drop = { x: number; y: number; vx: number; vy: number; r: number; life: number; fresh: boolean; i: number };
  const drops: Drop[] = [];
  const bubs: { x: number; y: number; vy: number; r: number; ph: number }[] = [];
  let lastNow = 0;
  for (let i = 0; i <= N; i++) {
    h.push(0);
    v.push(0);
  }
  let foam = 0;
  const fpool: { k: number; r: number; o: number }[] = [];
  for (let fi = 0; fi < 26; fi++)
    fpool.push({ k: Math.random() * N, r: 2 + Math.random() * 3.5, o: Math.random() * 6.3 });
  const size = () => {
    const r = tk.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    cv.width = W * dpr;
    cv.height = H * dpr;
  };
  const colors = () => {
    const b = tk.querySelector('.fill-body');
    const w = tk.querySelector('.wave');
    try {
      const c1 = b ? getComputedStyle(b).backgroundColor : '';
      const c2 = w ? getComputedStyle(w).fill : '';
      if (c1) fillC = c1;
      if (c2 && c2 !== 'none') waveC = c2;
    } catch {
      /* ignore */
    }
  };
  const dropPct = () => {
    const f = document.getElementById('tank-fill');
    const d = f ? parseFloat(f.style.getPropertyValue('--drop')) : NaN;
    return isNaN(d) ? 120 : d;
  };
  const splash = (n: number) => {
    for (let k = 0; k < n && drops.length < 40; k++) {
      const i = Math.floor(Math.random() * N);
      drops.push({
        x: (i / N) * W,
        y: 0,
        vx: (Math.random() - 0.5) * 2.5 + v[i] * 0.4,
        vy: -(1.5 + Math.random() * 2.6),
        r: 1.5 + Math.random() * 2.2,
        life: 1,
        fresh: true,
        i,
      });
    }
  };
  const kick = () => {
    if (!run && seen && alive) {
      run = true;
      lastNow = 0;
      requestAnimationFrame(frame);
    }
  };
  const S: Sim = {
    ripple(px) {
      const c = Math.round((px / (W || 1)) * N);
      for (let i = -3; i <= 3; i++) {
        const j = c + i;
        if (j >= 0 && j <= N) v[j] += (i === 0 ? 5 : 3 - Math.abs(i)) * -1.4;
      }
      foam = Math.min(1, foam + 0.15);
      kick();
    },
    plop() {
      S.ripple(W * (0.2 + Math.random() * 0.6));
      splash(4);
    },
    push(dx, dy) {
      for (let i = 0; i <= N; i++) {
        const x = i / N - 0.5;
        v[i] += dx * x * 2.2 + dy * (Math.sin(i * 0.9) * 0.4);
      }
      splash(Math.min(6, Math.abs(dx) * 2 + Math.abs(dy) * 2));
      kick();
    },
  };
  function frame(now: number) {
    if (!run || !alive) return;
    if (!seen || document.hidden) {
      run = false;
      return;
    }
    const c = ctx as CanvasRenderingContext2D;
    const dt = lastNow ? Math.min(2.2, (now - lastNow) / 16.7) : 1;
    lastNow = now;
    if (!W) size();
    if (now - colAt > 1000) {
      colAt = now;
      colors();
      if (Math.abs(tk.offsetWidth - W) > 2 || Math.abs(tk.offsetHeight - H) > 2) size();
    }
    const target = Math.max(0, Math.min(1.2, dropPct() / 100));
    if (level === null) level = target;
    level += (target - level) * 0.05 * dt;
    const baseY = level * H;
    const slope = Math.tan((Math.max(-26, Math.min(26, tiltState.tiltT)) * Math.PI) / 180) * 0.9;
    const t = now / 1000;
    let mean = 0;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i <= N; i++) {
        const x = (i / N - 0.5) * W;
        const eq = slope * x + Math.sin(t * 1.3 + i * 0.35) * 1.6 + Math.sin(t * 0.8 - i * 0.2) * 1.1;
        const l = h[i === 0 ? 0 : i - 1];
        const r = h[i === N ? N : i + 1];
        v[i] += ((eq - h[i]) * 0.022 + (l + r - 2 * h[i]) * 0.2) * dt * 0.5;
        v[i] *= 0.985;
      }
      for (let j = 0; j <= N; j++) {
        h[j] += v[j] * dt * 0.5;
        mean += h[j];
      }
    }
    mean /= 2 * (N + 1);
    for (let m = 0; m <= N; m++) h[m] -= mean * 0.5;
    let energy = 0;
    for (let e = 0; e <= N; e++) {
      if (h[e] > 70) h[e] = 70;
      if (h[e] < -70) h[e] = -70;
      energy += Math.abs(v[e]);
    }
    if (energy / N > 0.9 && Math.random() < 0.5) splash(1);
    foam = Math.min(1, foam + Math.min(0.06, (energy / N) * 0.02));
    foam *= 0.992;
    if (Math.random() < 0.05 && level < 1.1 && bubs.length < 14)
      bubs.push({
        x: Math.random() * W,
        y: H,
        vy: 0.5 + Math.random() * 0.9,
        r: 1 + Math.random() * 2,
        ph: Math.random() * 6,
      });
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (level < 1.15) {
      const path = (off: number, amp: number) => {
        c.beginPath();
        c.moveTo(0, H + 4);
        for (let i = 0; i <= N; i++) c.lineTo((i / N) * W, baseY + h[i] * amp + off);
        c.lineTo(W, H + 4);
        c.closePath();
      };
      c.fillStyle = waveC;
      c.globalAlpha = 0.75;
      path(-5, 1.12);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = fillC;
      path(0, 1);
      c.fill();
      c.strokeStyle = WC.simLine;
      c.lineWidth = 2;
      c.lineJoin = 'round';
      c.beginPath();
      for (let q = 0; q <= N; q++) {
        const px = (q / N) * W;
        const py = baseY + h[q] - 1;
        if (q === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
      if (foam > 0.04) {
        c.fillStyle = WC.simWhite((0.5 * foam).toFixed(2));
        for (let f2 = 0; f2 < fpool.length; f2++) {
          const fp = fpool[f2];
          const fk = Math.max(0, Math.min(N, Math.round(fp.k + Math.sin(t * 0.7 + fp.o) * 2)));
          c.beginPath();
          c.arc((fk / N) * W, baseY + h[fk] + 3 + Math.sin(t + fp.o) * 2, fp.r * (0.5 + foam), 0, 6.3);
          c.fill();
        }
        c.fillStyle = WC.simWhite((0.18 * foam).toFixed(2));
        path(6, 1);
        c.lineTo(W, baseY + 14);
        c.fill();
      }
      c.fillStyle = WC.simBubble;
      for (let b = bubs.length - 1; b >= 0; b--) {
        const bb = bubs[b];
        bb.y -= bb.vy * dt;
        bb.x += Math.sin(t * 2 + bb.ph) * 0.3;
        const sy = baseY + h[Math.max(0, Math.min(N, Math.round((bb.x / W) * N)))];
        if (bb.y < sy + 4) {
          bubs.splice(b, 1);
          continue;
        }
        c.beginPath();
        c.arc(bb.x, bb.y, bb.r, 0, 6.3);
        c.fill();
      }
      c.fillStyle = waveC;
      for (let d = drops.length - 1; d >= 0; d--) {
        const p = drops[d];
        if (p.fresh) {
          p.y = baseY + h[p.i] - 2;
          p.fresh = false;
        }
        p.vy += 0.16 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const si = Math.max(0, Math.min(N, Math.round((p.x / W) * N)));
        const sy2 = baseY + h[si];
        if (p.y > sy2 && p.vy > 0) {
          v[si] += 0.8;
          drops.splice(d, 1);
          continue;
        }
        if (p.x < 0 || p.x > W) {
          drops.splice(d, 1);
          continue;
        }
        c.beginPath();
        c.arc(p.x, p.y, p.r, 0, 6.3);
        c.fill();
      }
    }
    tk.classList.add('sim');
    requestAnimationFrame(frame);
  }
  setSim(S);
  let io: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((es) => {
      seen = es[0].isIntersecting;
      if (seen) kick();
    });
    io.observe(tk);
  }
  const onResize = () => {
    W = 0;
  };
  window.addEventListener('resize', onResize);
  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, a, input, .wp-card, .tank-bottle, .tank-quick')) return;
    const r = tk.getBoundingClientRect();
    S.ripple(e.clientX - r.left);
  };
  tk.addEventListener('pointerdown', onDown);
  // a shake of the phone pushes the water
  let lastAx: number | null = null;
  let lastAz: number | null = null;
  const onMotion = (e: DeviceMotionEvent) => {
    const g = e.accelerationIncludingGravity;
    if (!g || typeof g.x !== 'number' || document.hidden) return;
    if (lastAx !== null) {
      const d = g.x - lastAx;
      const dz = (g.z || 0) - (lastAz || 0);
      if (Math.abs(d) > 0.7 || Math.abs(dz) > 0.7)
        S.push(Math.max(-3, Math.min(3, d * -0.5)), Math.max(-3, Math.min(3, dz * 0.4)));
    }
    lastAz = g.z;
    lastAx = g.x;
  };
  window.addEventListener('devicemotion', onMotion);
  kick();
  return () => {
    alive = false;
    run = false;
    setSim(null);
    io?.disconnect();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('devicemotion', onMotion);
    tk.removeEventListener('pointerdown', onDown);
    tk.classList.remove('sim');
  };
}
