// Empty state (.ds-empty): a drawing, a title, a short line and one action. The default drawing is the
// old gallery's glass of water (tokens only).
import type { ReactNode } from 'react';
import { cx } from './cx';

export function WaterGlassArt() {
  return (
    <svg viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="56" style={{ fill: 'var(--accent-soft)' }} />
      <path
        d="M42 34h36l-4 52a6 6 0 0 1-6 5.5H52a6 6 0 0 1-6-5.5z"
        style={{ fill: 'var(--surface)', stroke: 'var(--text-2)', strokeWidth: 3, strokeLinejoin: 'round' }}
      />
      <path
        d="M45.6 62c6-3 11-3 15 0s9 3 13.8 0L72 86a4 4 0 0 1-4 3.5H52a4 4 0 0 1-4-3.5z"
        style={{ fill: 'var(--water)' }}
      />
      <circle cx="88" cy="36" r="4" style={{ fill: 'var(--water)' }} />
      <circle cx="30" cy="48" r="3" style={{ fill: 'var(--water)' }} />
    </svg>
  );
}

export interface EmptyStateProps {
  title: ReactNode;
  text?: ReactNode;
  /** One action, e.g. a primary Button. */
  action?: ReactNode;
  art?: ReactNode;
  className?: string;
}

export function EmptyState({ title, text, action, art, className }: EmptyStateProps) {
  return (
    <div className={cx('ds-empty', className)}>
      <div className="ds-empty-art" aria-hidden="true">
        {art ?? <WaterGlassArt />}
      </div>
      <h3 className="ds-h3">{title}</h3>
      {text !== undefined && <p className="ds-text-2">{text}</p>}
      {action}
    </div>
  );
}
