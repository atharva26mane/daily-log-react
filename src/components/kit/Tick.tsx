// Tick (.ds-tick): the round "done" button at the start of a to-do row. checked fills it green with a
// check. Haptic: success when ticked, tap when unticked.
import { useState } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon } from './Icon';

export interface TickProps {
  /** Accessible name, e.g. "Done: Call the bank". */
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (on: boolean) => void;
  className?: string;
}

export function Tick({ label, checked, defaultChecked, onChange, className }: TickProps) {
  const [own, setOwn] = useState(!!defaultChecked);
  const on = checked !== undefined ? checked : own;
  return (
    <button
      type="button"
      className={cx('ds-tick', className)}
      role="checkbox"
      aria-checked={on ? 'true' : 'false'}
      aria-label={label}
      onClick={() => {
        if (checked === undefined) setOwn(!on);
        haptic(!on ? 'success' : 'tap');
        onChange?.(!on);
      }}
    >
      <Icon name="check" />
    </button>
  );
}
