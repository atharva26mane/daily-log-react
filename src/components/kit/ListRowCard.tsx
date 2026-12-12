// List-row card (.ds-row-card): icon badge + title + subtitle + end (chevron by default).
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';

export interface ListRowCardProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> {
  icon: IconName;
  /** Icon colour, a token (e.g. 'var(--cat-meds)'). Accent by default. */
  color?: string;
  title: ReactNode;
  sub?: ReactNode;
  /** End of the row. Default: a chevron. Pass null for nothing. */
  end?: ReactNode;
  /** Render a <div> instead of a <button> (a row that is not tappable). */
  static?: boolean;
}

export function ListRowCard({
  icon,
  color,
  title,
  sub,
  end,
  static: isStatic,
  className,
  onClick,
  disabled,
  type = 'button',
  ...rest
}: ListRowCardProps) {
  const badgeStyle = color ? ({ '--ic-c': color } as CSSProperties) : undefined;
  const endNode = end === undefined ? <Icon name="caret-right" size="sm" /> : end;
  const inner = (
    <>
      <span className="ds-badge-ic" style={badgeStyle}>
        <Icon name={icon} />
      </span>
      <span className="ds-row-main">
        <span className="ds-row-title">{title}</span>
        {sub !== undefined && <span className="ds-row-sub">{sub}</span>}
      </span>
      {endNode !== null && <span className="ds-row-end">{endNode}</span>}
    </>
  );
  if (isStatic) return <div className={cx('ds-row-card', className)}>{inner}</div>;
  return (
    <button
      type={type}
      className={cx('ds-row-card', className)}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={(e) => {
        if (disabled) return;
        haptic('tap');
        onClick?.(e);
      }}
      {...rest}
    >
      {inner}
    </button>
  );
}
