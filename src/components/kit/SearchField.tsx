// Search field (.ds-search): leading icon, round input, clear button (shown only when there is text).
import { useRef, useState, type InputHTMLAttributes } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon } from './Icon';

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  /** Accessible name of the input. */
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  clearLabel?: string;
}

export function SearchField({
  label,
  value,
  defaultValue = '',
  onChange,
  placeholder = ' ',
  clearLabel = 'Clear',
  className,
  ...rest
}: SearchFieldProps) {
  const [own, setOwn] = useState(defaultValue);
  const v = value !== undefined ? value : own;
  const input = useRef<HTMLInputElement>(null);
  const set = (x: string) => {
    if (value === undefined) setOwn(x);
    onChange?.(x);
  };
  return (
    <div className={cx('ds-search', className)}>
      <Icon name="search" />
      <input
        ref={input}
        className="ds-input"
        type="search"
        placeholder={placeholder}
        aria-label={label}
        value={v}
        onChange={(e) => set(e.target.value)}
        {...rest}
      />
      <button
        type="button"
        className="ds-icon-btn"
        aria-label={clearLabel}
        onClick={() => {
          set('');
          input.current?.focus();
          haptic('tap');
        }}
      >
        <Icon name="close-circle" fill size="sm" />
      </button>
    </div>
  );
}
