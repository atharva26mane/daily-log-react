// Stepper (.ds-stepper): − value +. Rounds to the step, stops at min / max (that button turns off),
// pops the number and gives a tick haptic on every step.
import { useEffect, useRef, useState } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon } from './Icon';
import { pop } from './motion';

export interface StepperProps {
  value?: number;
  defaultValue?: number;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  onChange?: (v: number) => void;
  lessLabel?: string;
  moreLabel?: string;
  className?: string;
  id?: string;
}

export function stepperValue(v: number, step: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v / step) * step));
}

export function Stepper({
  value,
  defaultValue = 0,
  step = 1,
  min = 0,
  max = Infinity,
  unit,
  onChange,
  lessLabel = 'Less',
  moreLabel = 'More',
  className,
  id,
}: StepperProps) {
  const [own, setOwn] = useState(() => stepperValue(defaultValue, step, min, max));
  const v = stepperValue(value !== undefined ? value : own, step, min, max);
  const out = useRef<HTMLOutputElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    pop(out.current);
  }, [v]);
  const go = (dir: number) => {
    const next = stepperValue(v + dir * step, step, min, max);
    moved.current = true;
    if (value === undefined) setOwn(next);
    haptic('tick');
    onChange?.(next);
  };
  return (
    <div className={cx('ds-stepper', className)} id={id} data-value={v}>
      <button type="button" data-step="-1" aria-label={lessLabel} disabled={v <= min} onClick={() => go(-1)}>
        <Icon name="minus" />
      </button>
      <output aria-live="polite" ref={out}>
        {v.toLocaleString()}
        {unit && <small>{unit}</small>}
      </output>
      <button type="button" data-step="1" aria-label={moreLabel} disabled={v >= max} onClick={() => go(1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}
