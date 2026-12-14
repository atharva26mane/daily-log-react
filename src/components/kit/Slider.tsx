// Slider (.ds-slider): label + value on top, a range input filled up to the value (--p), optional end
// ticks. A tick haptic each time the value changes step.
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';

export interface SliderProps {
  label: ReactNode;
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Words under the two ends of the track. */
  ticks?: [ReactNode, ReactNode];
  disabled?: boolean;
  onChange?: (v: number) => void;
  /** Called once when the finger or key lets go, with the value then (for "move it and let go" controls). */
  onCommit?: (v: number) => void;
  /** Shown in place of the number (for steps with names, e.g. "Dark"). */
  format?: (v: number) => ReactNode;
  className?: string;
  id?: string;
}

export function Slider({
  label,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  unit,
  ticks,
  disabled,
  onChange,
  onCommit,
  format,
  className,
  id,
}: SliderProps) {
  const [own, setOwn] = useState(defaultValue ?? (min + max) / 2);
  const v = value !== undefined ? value : own;
  const last = useRef(v);
  const lid = useId();
  const p = (v - min) / (max - min || 1);
  return (
    <div className={cx('ds-slider', className)} id={id} style={{ '--p': p } as CSSProperties} data-unit={unit}>
      <div className="ds-slider-top">
        <span className="ds-label" id={lid}>
          {label}
        </span>
        <output>{format ? format(v) : v.toLocaleString() + (unit ? ' ' + unit : '')}</output>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        disabled={disabled}
        aria-labelledby={lid}
        onChange={(e) => {
          const n = +e.target.value;
          if (n !== last.current) haptic('tick');
          last.current = n;
          if (value === undefined) setOwn(n);
          onChange?.(n);
        }}
        onPointerUp={onCommit ? (e) => onCommit(+e.currentTarget.value) : undefined}
        onKeyUp={
          onCommit
            ? (e) => {
                if (/^(Arrow|Home|End|Page)/.test(e.key)) onCommit(+e.currentTarget.value);
              }
            : undefined
        }
      />
      {ticks && (
        <div className="ds-slider-ticks" aria-hidden="true">
          <span>{ticks[0]}</span>
          <span>{ticks[1]}</span>
        </div>
      )}
    </div>
  );
}
