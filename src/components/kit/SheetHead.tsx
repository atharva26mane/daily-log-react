// Shared sheet header: title with the kit's round close button (styles: sheet.css, also the shared sheet frame).
import type { ReactNode } from 'react';
import { Button } from './Button';
import './sheet.css';

/** Sheet title with the kit's round close button at the end (and optional extra actions before it). */
export function SheetHead({
  title,
  onClose,
  closeLabel = 'Close',
  closeId,
  titleId,
  extra,
  closeAttrs,
}: {
  title: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeId?: string;
  titleId?: string;
  extra?: ReactNode;
  closeAttrs?: Record<string, string>;
}) {
  return (
    <div className="r5-head">
      <h2 className="ds-h2 sheet-title" id={titleId}>{title}</h2>
      <div className="r5-head-btns">
        {extra}
        <Button variant="ghost" id={closeId} onClick={onClose} {...closeAttrs}>
          {closeLabel}
        </Button>
      </div>
    </div>
  );
}
