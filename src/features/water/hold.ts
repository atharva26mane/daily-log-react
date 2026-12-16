// A press that is held for half a second does something else than a tap (used by "Drank it": hold to change the amount).
import { useRef, type PointerEvent } from 'react';

export const HOLD_MS = 550;

export interface HoldProps {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
  onContextMenu: (e: { preventDefault: () => void }) => void;
}

/** `props` go on the button; call `took()` first in onClick: it is true (once) when the hold already did its thing. */
export function useHold(onHold: () => void): { props: HoldProps; took: () => boolean } {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    props: {
      onPointerDown: () => {
        fired.current = false;
        clear();
        timer.current = setTimeout(() => {
          fired.current = true;
          timer.current = null;
          onHold();
        }, HOLD_MS);
      },
      onPointerUp: clear,
      onPointerLeave: clear,
      onPointerCancel: clear,
      onContextMenu: (e) => e.preventDefault(),
    },
    took: () => {
      const f = fired.current;
      fired.current = false;
      return f;
    },
  };
}
