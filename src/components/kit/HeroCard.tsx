// Hero number card (.ds-card + .ds-hero): a big number with a label, a sub line, an optional ring and
// actions (e.g. amount chips). The number pops when the value changes.
import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import { pop } from './motion';
import { Ring } from './Ring';

export interface HeroCardProps {
  label: ReactNode;
  value: ReactNode;
  /** Small unit after the number (e.g. "ml"). */
  unit?: ReactNode;
  sub?: ReactNode;
  ring?: { p: number; tone?: 'water' | 'good'; text?: ReactNode; className?: string; stroke?: number };
  /** Row under the number (.ds-hero-actions), e.g. amount chips. */
  actions?: ReactNode;
  className?: string;
  id?: string;
}

export function HeroCard({ label, value, unit, sub, ring, actions, className, id }: HeroCardProps) {
  const num = useRef<HTMLParagraphElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pop(num.current);
  }, [value]);
  const main = (
    <>
      <p className="ds-hero-label">{label}</p>
      <p className="ds-hero-num" ref={num}>
        {value}
        {unit !== undefined && <small>{unit}</small>}
      </p>
      {sub !== undefined && <p className="ds-hero-sub">{sub}</p>}
    </>
  );
  return (
    <div className={cx('ds-card', className)} id={id}>
      {ring ? (
        <div className="ds-hero">
          <div className="ds-hero-main">{main}</div>
          <Ring p={ring.p} tone={ring.tone} stroke={ring.stroke ?? 3.5} className={ring.className}>
            {ring.text}
          </Ring>
        </div>
      ) : (
        main
      )}
      {actions && <div className="ds-hero-actions">{actions}</div>}
    </div>
  );
}
