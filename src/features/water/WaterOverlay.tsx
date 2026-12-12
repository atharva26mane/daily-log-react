// The old ".overlay > .sheet" modal for water sheets whose old code closed on a backdrop tap but had no
// Escape key (#qk-modal, #ws-modal, #bt-modal), or neither (#ts-modal). Same markup as components/Overlay.
import type { ReactNode } from 'react';
import { ui, useSheet } from '../../app/ui';

export function WaterOverlay({
  name,
  id,
  label,
  labelledBy,
  sheetClass = '',
  backdrop = true,
  children,
}: {
  name: string;
  id: string;
  label?: string;
  labelledBy?: string;
  sheetClass?: string;
  backdrop?: boolean;
  children: ReactNode;
}) {
  const { open } = useSheet(name);
  return (
    <div
      id={id}
      className={'overlay' + (open ? ' open' : '')}
      onClick={(e) => {
        if (backdrop && e.target === e.currentTarget) ui.close(name);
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
