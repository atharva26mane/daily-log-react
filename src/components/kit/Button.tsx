// Button (old components.css section 1, .ds-btn). Variants: primary (one per screen), secondary, outline,
// ghost, danger. Loading keeps the label for size and shows a spinner on top. Every tap gives a haptic.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { haptic, type HapticType } from './haptic';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Full width. */
  block?: boolean;
  loading?: boolean;
  /** Leading icon. */
  icon?: IconName;
  iconFill?: boolean;
  /** Haptic on tap (default 'tap'). */
  haptic?: HapticType;
  children?: ReactNode;
}

export function Button({
  variant,
  block,
  loading,
  icon,
  iconFill,
  haptic: hType = 'tap',
  className,
  onClick,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'ds-btn',
        variant && 'ds-btn--' + variant,
        block && 'ds-btn--block',
        loading && 'is-loading',
        className,
      )}
      aria-busy={loading ? 'true' : undefined}
      onClick={(e) => {
        if (!e.currentTarget.disabled && !loading) haptic(hType);
        onClick?.(e);
      }}
      {...rest}
    >
      {icon && <Icon name={icon} fill={iconFill} />}
      {children}
    </button>
  );
}
