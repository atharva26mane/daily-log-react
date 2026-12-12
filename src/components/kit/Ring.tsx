// Progress ring (.ds-ring, old DS.ring). p = 0..1. The first draw animates from empty.
// Colour: --ring-c (accent by default; tone 'water' or 'good').
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cx } from './cx';

export interface RingProps {
  p: number;
  tone?: 'water' | 'good';
  /** Stroke width in a 36 x 36 box (default 4). */
  stroke?: number;
  className?: string;
  style?: CSSProperties;
  /** Text in the middle (.ds-ring-in). */
  children?: ReactNode;
  /** Props for the middle text box. */
  innerHidden?: boolean;
  innerId?: string;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, +v || 0));

export function Ring({ p, tone, stroke = 4, className, style, children, innerHidden, innerId }: RingProps) {
  const bar = useRef<SVGCircleElement>(null);
  const v = clamp01(p);
  const r = 18 - stroke / 2;
  useLayoutEffect(() => {
    const b = bar.current;
    if (!b) return;
    // start from empty so the first draw animates (old: getBoundingClientRect before setting the offset)
    b.getBoundingClientRect();
    b.style.strokeDashoffset = String(100 - v * 100);
    b.style.opacity = v > 0 ? '1' : '0';
  }, [v]);
  return (
    <span className={cx('ds-ring', tone && 'ds-ring--' + tone, className)} style={style} data-p={v}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="ds-ring-track" cx="18" cy="18" r={r} strokeWidth={stroke} />
        <circle
          ref={bar}
          className="ds-ring-bar"
          cx="18"
          cy="18"
          r={r}
          strokeWidth={stroke}
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset="100"
        />
      </svg>
      {children !== undefined && (
        <span className="ds-ring-in" id={innerId} aria-hidden={innerHidden ? 'true' : undefined}>
          {children}
        </span>
      )}
    </span>
  );
}
