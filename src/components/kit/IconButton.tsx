// Round icon button (.ds-icon-btn): default, plain (no fill) and accent. Needs an accessible label.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { haptic, type HapticType } from './haptic';
import { Icon, type IconName, type IconSize } from './Icon';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  label: string;
  variant?: 'default' | 'plain' | 'accent';
  iconFill?: boolean;
  iconSize?: IconSize;
  haptic?: HapticType;
  /** Extra content after the icon (e.g. a CountDot inside .ds-tab-ic: use `wrap`). */
  children?: ReactNode;
  /** Put the icon and children in a .ds-tab-ic box (for a count dot on the icon). */
  wrap?: boolean;
}

export function IconButton({
  icon,
  label,
  variant = 'default',
  iconFill,
  iconSize,
  haptic: hType = 'tap',
  className,
  onClick,
  type = 'button',
  children,
  wrap,
  ...rest
}: IconButtonProps) {
  const ic = <Icon name={icon} fill={iconFill} size={iconSize} />;
  return (
    <button
      type={type}
      className={cx('ds-icon-btn', variant !== 'default' && 'ds-icon-btn--' + variant, className)}
      aria-label={label}
      onClick={(e) => {
        if (!e.currentTarget.disabled) haptic(hType);
        onClick?.(e);
      }}
      {...rest}
    >
      {wrap ? (
        <span className="ds-tab-ic">
          {ic}
          {children}
        </span>
      ) : (
        <>
          {ic}
          {children}
        </>
      )}
    </button>
  );
}
