// Page header (.ds-header): a big title (wraps, never cut off), a sub line and actions at the end.
import type { ReactNode } from 'react';
import { cx } from './cx';

export interface PageHeaderProps {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** Heading level of the title (default h1). */
  as?: 'h1' | 'h2';
}

export function PageHeader({ title, sub, actions, className, as: H = 'h1' }: PageHeaderProps) {
  return (
    <header className={cx('ds-header', className)}>
      <div className="ds-header-main">
        <H className="ds-title">{title}</H>
        {sub !== undefined && <p className="ds-text-2">{sub}</p>}
      </div>
      {actions && <div className="ds-header-actions">{actions}</div>}
    </header>
  );
}
