// Settings > Appearance > Design: the new worlds or the design before them. Shows in both looks and changes the whole
// app at once, without a reload. After a crash the previous design is on by itself; the row then says so, and either
// choice can be tapped (New worlds tries again, Previous design keeps this one for good).
import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { lookCrashed, readLook } from '../../app/body';
import { haptic, Icon } from '../../components/kit';
import { DESIGN_CRASH_NOTE, DESIGN_NOTE, DESIGN_OPTIONS } from '../../lib/settings/look';
import { switchLook } from '../worlds/picker/switch';

export function DesignRow() {
  const look = readLook();
  const row = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  // the two designs differ in height above this row: keep it under the finger
  useLayoutEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    row.current?.scrollIntoView?.({ block: 'center' });
  }, [look]);
  const i = DESIGN_OPTIONS.findIndex((o) => o.id === look);
  return (
    <div
      className="ds-set-row r4-row set-design"
      id="set-design-row"
      ref={row}
      style={{ '--row-c': 'var(--accent)' } as CSSProperties}
    >
      <span className="ds-set-ic">
        <Icon name="undo" />
      </span>
      <span className="ds-set-label">
        <span id="set-design-label">Design</span>
        <small id="set-design-note">{lookCrashed() ? DESIGN_CRASH_NOTE : DESIGN_NOTE}</small>
      </span>
      <div
        className="ds-seg"
        role="radiogroup"
        aria-labelledby="set-design-label"
        aria-describedby="set-design-note"
        style={{ '--n': 2, '--i': i } as CSSProperties}
      >
        <span className="ds-seg-thumb" aria-hidden="true"></span>
        {DESIGN_OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            data-design={o.id}
            aria-checked={o.id === look}
            className={o.id === look ? 'on' : undefined}
            onClick={() => {
              haptic('success');
              tapped.current = o.id !== look;
              switchLook(o.id);
            }}
          >
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}
