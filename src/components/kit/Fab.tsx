// FAB: the round + in the tab bar (.ds-fab). When `expanded` is true the + turns into an x.
import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';

export interface FabProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon?: IconName;
  /** aria-expanded: true rotates the + into an x. Leave undefined for no aria-expanded. */
  expanded?: boolean;
}

export function Fab({ label, icon = 'plus', expanded, className, onClick, type = 'button', ...rest }: FabProps) {
  return (
    <button
      type={type}
      className={cx('ds-fab', className)}
      aria-label={label}
      aria-expanded={expanded === undefined ? undefined : expanded ? 'true' : 'false'}
      onClick={(e) => {
        if (!e.currentTarget.disabled) haptic('tap');
        onClick?.(e);
      }}
      {...rest}
    >
      <Icon name={icon} size="lg" />
    </button>
  );
}
