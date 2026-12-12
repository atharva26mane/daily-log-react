// Tile grid (.ds-tiles, 4 columns or 3): icon tiles used in the + sheet and Settings. Labels wrap,
// never cut off.
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import { haptic, type HapticType } from './haptic';
import { Icon, type IconName } from './Icon';

export interface TileProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: ReactNode;
  /** Small second line. */
  sub?: ReactNode;
  /** Icon colour, a token (e.g. 'var(--cat-water)'). Accent by default. */
  color?: string;
  haptic?: HapticType;
}

export function Tile({
  icon,
  label,
  sub,
  color,
  haptic: hType = 'tap',
  className,
  style,
  onClick,
  type = 'button',
  ...rest
}: TileProps) {
  return (
    <button
      type={type}
      className={cx('ds-tile', className)}
      style={color ? ({ '--tile-c': color, ...style } as CSSProperties) : style}
      onClick={(e) => {
        if (!e.currentTarget.disabled) haptic(hType);
        onClick?.(e);
      }}
      {...rest}
    >
      <span className="ds-tile-ic">
        <Icon name={icon} />
      </span>
      {label}
      {sub !== undefined && <small>{sub}</small>}
    </button>
  );
}

export interface TileGridProps {
  cols?: 3 | 4;
  className?: string;
  children?: ReactNode;
}
export function TileGrid({ cols = 4, className, children }: TileGridProps) {
  return <div className={cx('ds-tiles', cols === 3 && 'ds-tiles--3', className)}>{children}</div>;
}
