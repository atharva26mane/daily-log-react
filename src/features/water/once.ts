// A double tap on a "Drank it" button must log the water once.
import { useRef } from 'react';

export const ONCE_MS = 600;

/** Call the result first in onClick: false when the last tap was a moment ago. */
export function useOnce(): () => boolean {
  const last = useRef(-Infinity);
  return () => {
    const t = Date.now();
    if (t - last.current >= 0 && t - last.current < ONCE_MS) return false;
    last.current = t;
    return true;
  };
}
