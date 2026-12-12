// Alert card (.ds-alert): tinted card with an icon, title, text, actions and a dismiss x.
// Dismiss: haptic, the card slides out and collapses, then it hides and onDismiss runs.
import { useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { clearAnims, leave } from './motion';

export type AlertTone = 'accent' | 'good' | 'warn' | 'bad' | 'water';

export interface AlertCardProps {
  tone?: AlertTone;
  icon?: IconName;
  title: ReactNode;
  text?: ReactNode;
  actions?: ReactNode;
  /** Shows the x. Called after the card has gone. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /** 'status' (default) or 'alert' for errors. */
  role?: 'status' | 'alert';
  id?: string;
  className?: string;
}

export function AlertCard({
  tone = 'accent',
  icon,
  title,
  text,
  actions,
  onDismiss,
  dismissLabel = 'Dismiss',
  role = 'status',
  id,
  className,
}: AlertCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);
  const dismiss = () => {
    const el = ref.current;
    haptic('tap');
    const done = () => {
      if (el) {
        el.hidden = true;
        el.style.cssText = '';
        clearAnims(el);
      }
      setGone(true);
      onDismiss?.();
    };
    if (el) leave(el, done);
    else done();
  };
  return (
    <div
      ref={ref}
      id={id}
      className={cx('ds-alert', tone !== 'accent' && 'ds-alert--' + tone, className)}
      role={role}
      hidden={gone}
    >
      {icon && <Icon name={icon} fill />}
      <div className="ds-alert-body">
        <p className="ds-alert-title">{title}</p>
        {text !== undefined && <p className="ds-alert-text">{text}</p>}
        {actions && <div className="ds-alert-actions">{actions}</div>}
      </div>
      {onDismiss && (
        <button type="button" className="ds-alert-close" aria-label={dismissLabel} onClick={dismiss}>
          <Icon name="x" size="sm" />
        </button>
      )}
    </div>
  );
}
