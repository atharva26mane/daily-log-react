import { useEffect, type ReactNode } from 'react';
import { ui, useSheet } from '../app/ui';

/**
 * The old ".overlay > .sheet" modal. Same markup and classes, so the old CSS applies.
 * Open/close goes through ui.open(name) / ui.close(name). Tap on the dim backdrop or Escape closes,
 * like the old pages (unless `sticky`).
 */
export function Overlay({
  name,
  id,
  label,
  labelledBy,
  sheetClass = '',
  overlayClass = '',
  sticky = false,
  onClose,
  children,
}: {
  name: string;
  id: string;
  label?: string;
  labelledBy?: string;
  sheetClass?: string;
  overlayClass?: string;
  sticky?: boolean;
  onClose?: () => void;
  children: ReactNode;
}) {
  const { open } = useSheet(name);
  const close = () => {
    ui.close(name);
    onClose?.();
  };
  useEffect(() => {
    if (!open || sticky) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ui.openNames().at(-1) === name) close();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sticky, name]);
  return (
    <div
      id={id}
      className={'overlay' + (overlayClass ? ' ' + overlayClass : '') + (open ? ' open' : '')}
      onClick={(e) => {
        if (!sticky && e.target === e.currentTarget) close();
      }}
    >
      {open && (
        <div
          className={'sheet' + (sheetClass ? ' ' + sheetClass : '')}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          aria-labelledby={labelledBy}
        >
          {children}
        </div>
      )}
    </div>
  );
}
