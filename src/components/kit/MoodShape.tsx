// Mood shape (old DS.moodShape): one living SVG shape for a value from 1 to 5 (any value in between).
// It eases to a new value and breathes slowly; under reduced motion it jumps and stays still.
// Colours are theme tokens, re-read when the theme or mode changes.
import { useEffect, useRef } from 'react';
import { reducedMotion } from './motion';
import { colorAt, face, moodLerp as lerp, moodClamp, outline, pathFrom, readStops, type Rgb } from './mood';

export interface MoodShapeProps {
  /** 1..5, decimals allowed. */
  value: number;
  /** Accessible name (default "Mood shape"). */
  label?: string;
  className?: string;
}

export function MoodShape({ value, label = 'Mood shape', className }: MoodShapeProps) {
  const svg = useRef<SVGSVGElement>(null);
  const api = useRef<{ set: (v: number) => void } | null>(null);
  const target = moodClamp(+value || 3, 1, 5);
  const first = useRef(target);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const body = el.querySelector('.ds-mood-body') as SVGPathElement;
    const g = el.querySelector('.ds-mood-face') as SVGGElement;
    const brows = Array.from(g.querySelectorAll('.b')) as SVGPathElement[];
    const eyes = Array.from(g.querySelectorAll('ellipse'));
    const arcs = Array.from(g.querySelectorAll('.a')) as SVGPathElement[];
    const mouth = g.querySelector('.m') as SVGPathElement;
    let value = first.current;
    let shown = value;
    let ph = 0;
    let raf = 0;
    let colors: { stops: Rgb[]; ink: string } = { stops: [], ink: 'currentColor' };
    const host = el.parentElement || el;
    const readColors = () => {
      colors = readStops(host);
      g.setAttribute('stroke', colors.ink);
      eyes.forEach((e) => e.setAttribute('fill', colors.ink));
    };
    const draw = () => {
      const t = (shown - 1) / 4;
      body.setAttribute('d', pathFrom(outline(t, ph)));
      body.setAttribute('fill', colorAt(colors.stops, t));
      const f = face(t);
      f.brows.forEach((d, i) => {
        brows[i].setAttribute('d', d);
        brows[i].style.opacity = f.showBrows ? '1' : '0';
      });
      f.eyes.forEach((e, i) => {
        eyes[i].setAttribute('cx', String(e.x));
        eyes[i].setAttribute('cy', String(f.ey));
        eyes[i].setAttribute('rx', String(f.er * 0.85));
        eyes[i].setAttribute('ry', String(e.ry));
        eyes[i].style.opacity = String(1 - e.happy);
        arcs[i].setAttribute('d', e.arc);
        arcs[i].style.opacity = String(e.happy);
      });
      mouth.setAttribute('d', f.mouth);
    };
    const loop = () => {
      const moving = Math.abs(shown - value) > 0.002;
      shown = moving ? lerp(shown, value, 0.22) : value;
      if (!reducedMotion()) ph += 0.035;
      draw();
      raf = (moving || !reducedMotion()) && el.isConnected !== false ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    readColors();
    draw();
    kick();
    api.current = {
      set: (v: number) => {
        value = moodClamp(+v, 1, 5);
        if (reducedMotion()) shown = value;
        kick();
      },
    };
    // re-read colours when theme or mode changes (on <html>, or on the nearest element that sets them)
    const redo = () => {
      readColors();
      draw();
    };
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(redo) : null;
    const opts = { attributes: true, attributeFilter: ['data-theme', 'data-mode', 'class', 'style'] };
    if (mo) {
      mo.observe(document.documentElement, opts);
      const scope = el.closest('[data-theme],[data-mode]');
      if (scope && scope !== document.documentElement) mo.observe(scope, opts);
    }
    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', redo);
    } catch {
      mq = null;
    }
    return () => {
      if (raf) cancelAnimationFrame(raf);
      mo?.disconnect();
      mq?.removeEventListener('change', redo);
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.set(target);
  }, [target]);

  return (
    <svg
      ref={svg}
      viewBox="-1.15 -1.15 2.3 2.3"
      className={'ds-mood-svg' + (className ? ' ' + className : '')}
      role="img"
      aria-label={label}
    >
      <path className="ds-mood-body" />
      <g className="ds-mood-face" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="0.045">
        <path className="b" />
        <path className="b" />
        <ellipse stroke="none" />
        <ellipse stroke="none" />
        <path className="a" />
        <path className="a" />
        <path className="m" />
      </g>
    </svg>
  );
}
