// Count dot (.ds-badge) on an icon: a number (99+ above 99) or a plain dot. Hidden at 0. Bumps when the
// number changes. Put it inside a .ds-tab-ic box next to the icon.
import { useEffect, useRef } from 'react';
import { cx } from './cx';

export interface CountDotProps {
  /** The number; 0 or undefined hides it (unless `dot`). */
  count?: number;
  /** A plain dot, no number. */
  dot?: boolean;
  className?: string;
  id?: string;
}

export function countText(n: number): string {
  return n > 99 ? '99+' : String(n);
}

export function CountDot({ count, dot, className, id }: CountDotProps) {
  const el = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const b = el.current;
    if (!b || !count) return;
    b.classList.remove('is-bump');
    void b.offsetWidth; // restart the animation
    b.classList.add('is-bump');
  }, [count]);
  if (dot) return <span className={cx('ds-badge', 'ds-badge--dot', className)} id={id}></span>;
  return (
    <span ref={el} className={cx('ds-badge', className)} id={id} hidden={!count}>
      {count ? countText(count) : ''}
    </span>
  );
}
