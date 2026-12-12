// Segmented control (.ds-seg), 2 to 4 options. A thumb slides under the chosen one (--i of --n).
// role radiogroup; Left / Right arrows move the choice. Tick haptic on change.
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';

export interface SegOption<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<V extends string = string> {
  options: SegOption<V>[];
  value?: V;
  defaultValue?: V;
  onChange?: (v: V, index: number) => void;
  /** Accessible name, or the id of the label (labelledBy). */
  label?: string;
  labelledBy?: string;
  className?: string;
  id?: string;
}

export function SegmentedControl<V extends string = string>({
  options,
  value,
  defaultValue,
  onChange,
  label,
  labelledBy,
  className,
  id,
}: SegmentedControlProps<V>) {
  const [own, setOwn] = useState<V>(defaultValue ?? options[0].value);
  const cur = value !== undefined ? value : own;
  const i = Math.max(
    0,
    options.findIndex((o) => o.value === cur),
  );
  const box = useRef<HTMLDivElement>(null);
  const pick = (j: number) => {
    if (j === i || !options[j]) return;
    if (value === undefined) setOwn(options[j].value);
    haptic('tick');
    onChange?.(options[j].value, j);
  };
  const keys = (e: KeyboardEvent<HTMLButtonElement>, j: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const k = j + (e.key === 'ArrowRight' ? 1 : -1);
    if (!options[k]) return;
    e.preventDefault();
    box.current?.querySelectorAll('button')[k]?.focus();
    pick(k);
  };
  return (
    <div
      ref={box}
      className={cx('ds-seg', className)}
      id={id}
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      style={{ '--n': options.length, '--i': i } as CSSProperties}
    >
      <span className="ds-seg-thumb" aria-hidden="true"></span>
      {options.map((o, j) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          value={o.value}
          aria-checked={j === i ? 'true' : 'false'}
          tabIndex={j === i ? 0 : -1}
          disabled={o.disabled}
          onClick={() => pick(j)}
          onKeyDown={(e) => keys(e, j)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
