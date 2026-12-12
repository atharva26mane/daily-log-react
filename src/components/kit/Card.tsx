// Card (.ds-card): one surface level. Optional head with a title and one quiet action.
// Inside a card, group with space or <Divider />, never another card (RULES.md 1).
import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: ReactNode;
  /** Shown at the end of the head (e.g. a ghost Button). */
  action?: ReactNode;
  children?: ReactNode;
}

export function Card({ title, action, className, children, ...rest }: CardProps) {
  return (
    <div className={cx('ds-card', className)} {...rest}>
      {(title || action) && (
        <div className="ds-card-head">
          {title && <h3 className="ds-h3">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

/** Thin divider inside a card (.ds-divider). */
export function Divider({ className }: { className?: string }) {
  return <hr className={cx('ds-divider', className)} />;
}
