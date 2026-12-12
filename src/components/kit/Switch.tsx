// Switch (.ds-switch): a checkbox with role="switch" over a track and knob. Haptic tap on change.
// `as="span"` for use inside a SettingsRow (which is itself the <label>).
import { useState } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';

export interface SwitchProps {
  /** Accessible name. */
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (on: boolean) => void;
  disabled?: boolean;
  as?: 'label' | 'span';
  className?: string;
  id?: string;
}

export function Switch({
  label,
  checked,
  defaultChecked,
  onChange,
  disabled,
  as = 'label',
  className,
  id,
}: SwitchProps) {
  const [own, setOwn] = useState(!!defaultChecked);
  const on = checked !== undefined ? checked : own;
  const Tag = as;
  return (
    <Tag className={cx('ds-switch', className)}>
      <input
        type="checkbox"
        role="switch"
        id={id}
        aria-label={label}
        checked={on}
        disabled={disabled}
        onChange={(e) => {
          if (checked === undefined) setOwn(e.target.checked);
          haptic('tap');
          onChange?.(e.target.checked);
        }}
      />
      <span className="ds-switch-track"></span>
    </Tag>
  );
}
