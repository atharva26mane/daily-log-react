// Chip (.ds-chip): default, amount (water), suggest (outlined with an accent icon). With `selected` it is a
// toggle (aria-pressed). A category dot comes from `dot` (a token, e.g. 'var(--cat-food)').
// Chips (.ds-chips) wraps a row; `scroll` makes it one line that scrolls sideways.
import { useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  variant?: 'default' | 'amount' | 'suggest';
  icon?: IconName;
  iconFill?: boolean;
  dot?: string;
  /** Selectable chip, controlled: aria-pressed follows this. */
  selected?: boolean;
  /** Selectable chip, uncontrolled: starts with this and toggles itself on tap. */
  defaultSelected?: boolean;
  onSelectedChange?: (on: boolean) => void;
  children?: ReactNode;
}

export function Chip({
  variant = 'default',
  icon,
  iconFill,
  dot,
  selected,
  defaultSelected,
  onSelectedChange,
  className,
  onClick,
  type = 'button',
  children,
  ...rest
}: ChipProps) {
  const [own, setOwn] = useState(!!defaultSelected);
  const selectable = selected !== undefined || defaultSelected !== undefined;
  const on = selected !== undefined ? selected : own;
  return (
    <button
      type={type}
      className={cx('ds-chip', variant !== 'default' && 'ds-chip--' + variant, className)}
      aria-pressed={selectable ? (on ? 'true' : 'false') : undefined}
      onClick={(e) => {
        if (e.currentTarget.disabled) return;
        if (selectable) {
          if (selected === undefined) setOwn(!on);
          onSelectedChange?.(!on);
        }
        haptic('tap');
        onClick?.(e);
      }}
      {...rest}
    >
      {dot && <span className="ds-dot" style={{ '--dot': dot } as CSSProperties}></span>}
      {icon && <Icon name={icon} fill={iconFill} />}
      {children}
    </button>
  );
}

export interface ChipsProps {
  scroll?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  id?: string;
}
export function Chips({ scroll, className, style, children, id }: ChipsProps) {
  return (
    <div className={cx('ds-chips', scroll && 'ds-chips--scroll', className)} style={style} id={id}>
      {children}
    </div>
  );
}

/** One-at-a-time chips (old [data-single] group): tapping a chip turns the others off. */
export function ChoiceChips<V extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: V; label: ReactNode; disabled?: boolean; dot?: string }[];
  value: V;
  onChange: (v: V) => void;
  className?: string;
}) {
  return (
    <Chips className={className}>
      {options.map((o) => (
        <Chip
          key={o.value}
          dot={o.dot}
          selected={o.value === value}
          disabled={o.disabled}
          onSelectedChange={() => onChange(o.value)}
        >
          {o.label}
        </Chip>
      ))}
    </Chips>
  );
}
