// Settings rows (.ds-group / .ds-set-row): a round coloured icon, a label (with an optional small line),
// a value with a chevron, or a switch. Rows sit in a SettingsGroup with a title; rows are split by a line.
import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { Switch } from './Switch';

export interface SettingsRowProps {
  icon: IconName;
  /** Icon background, a token (e.g. 'var(--cat-sleep)'). Accent by default. */
  color?: string;
  label: ReactNode;
  /** Small line under the label. */
  sub?: ReactNode;
  /** Value at the end, followed by a chevron. */
  value?: ReactNode;
  /** Show the chevron (default: true for tappable rows without a switch). */
  chevron?: boolean;
  /** Makes the row a switch row (a <label> around a Switch). */
  toggle?: { checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; label?: string };
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  id?: string;
  valueId?: string;
}

export function SettingsRow({
  icon,
  color,
  label,
  sub,
  value,
  chevron,
  toggle,
  danger,
  disabled,
  onClick,
  className,
  id,
  valueId,
}: SettingsRowProps) {
  const style = color ? ({ '--row-c': color } as CSSProperties) : undefined;
  const cls = cx('ds-set-row', danger && 'ds-set-row--danger', className);
  const head = (
    <>
      <span className="ds-set-ic">
        <Icon name={icon} />
      </span>
      <span className="ds-set-label">
        {label}
        {sub !== undefined && <small>{sub}</small>}
      </span>
    </>
  );
  if (toggle) {
    return (
      <label className={cls} style={style} id={id}>
        {head}
        <Switch
          as="span"
          label={toggle.label || (typeof label === 'string' ? label : 'Switch')}
          checked={toggle.checked}
          defaultChecked={toggle.defaultChecked}
          onChange={toggle.onChange}
          disabled={disabled}
        />
      </label>
    );
  }
  const showChev = chevron ?? (!danger && !disabled);
  return (
    <button
      type="button"
      className={cls}
      style={style}
      id={id}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={() => {
        if (disabled) return;
        haptic('tap');
        onClick?.();
      }}
    >
      {head}
      {(value !== undefined || showChev) && (
        <span className="ds-set-val" id={valueId}>
          {value}
          {showChev && <Icon name="caret-right" />}
        </span>
      )}
    </button>
  );
}

export function SettingsGroup({
  title,
  children,
  className,
}: {
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('ds-group', className)}>
      {title && <h3 className="ds-group-title">{title}</h3>}
      <div className="ds-group-body">{children}</div>
    </div>
  );
}
