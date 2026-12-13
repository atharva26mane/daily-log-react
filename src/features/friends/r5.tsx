// Shared bits for the R5 sheets (new file in the R5 folder; R0 can move it into the kit later).
import type { ReactNode } from 'react';
import { Button } from '../../components/kit';
import './r5.css';

/** Sheet title with the kit's round close button at the end (and optional extra actions before it). */
export function SheetHead({
  title,
  onClose,
  closeLabel = 'Close',
  closeId,
  extra,
  closeAttrs,
}: {
  title: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeId?: string;
  extra?: ReactNode;
  closeAttrs?: Record<string, string>;
}) {
  return (
    <div className="r5-head">
      <h2 className="ds-h2 sheet-title">{title}</h2>
      <div className="r5-head-btns">
        {extra}
        <Button variant="ghost" id={closeId} onClick={onClose} {...closeAttrs}>
          {closeLabel}
        </Button>
      </div>
    </div>
  );
}
