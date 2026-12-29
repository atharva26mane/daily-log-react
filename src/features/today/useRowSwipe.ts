// Swipe a row: left past 88 px = delete, right = edit; the row moves at most 150 px.
// Ports the touch handlers of the entry swipe (old index.html ~7233-7278) and the Home to-do swipe (~7719-7758).
// Works on the DOM directly, like the old code, so the row follows the finger without re-rendering.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { swipeAction, swipeClamp } from '../../lib/home/dayCards';
import { buzz } from './homeBus';

export function useRowSwipe(
  ref: RefObject<HTMLElement | null>,
  rowSelector: string,
  canSwipe: () => boolean,
  onAction: (act: 'del' | 'edit', id: string) => void,
) {
  // the listeners are bound once, so a redraw in the middle of a swipe does not forget the finger
  const cb = useRef({ canSwipe, onAction });
  useLayoutEffect(() => {
    cb.current = { canSwipe, onAction };
  });
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let st: { li: HTMLElement; x: number; y: number; dx: number; on: boolean } | null = null;
    let buzzed = false;
    let lastSwipe = 0;
    const start = (e: TouchEvent) => {
      const li = (e.target as HTMLElement).closest(rowSelector) as HTMLElement | null;
      if (!li || e.touches.length !== 1 || !cb.current.canSwipe()) {
        st = null;
        return;
      }
      st = { li, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
      buzzed = false;
    };
    const move = (e: TouchEvent) => {
      if (!st) return;
      const dx = e.touches[0].clientX - st.x;
      const dy = e.touches[0].clientY - st.y;
      if (!st.on) {
        if (Math.abs(dx) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          st = null;
          return;
        }
        st.on = true;
        st.li.classList.add('swiping', 'drag');
      }
      if (e.cancelable) e.preventDefault();
      st.dx = swipeClamp(dx);
      st.li.dataset.dir = st.dx < 0 ? 'del' : 'edit';
      st.li.style.setProperty('--sx', st.dx + 'px');
      const armed = swipeAction(st.dx) !== null;
      st.li.classList.toggle('armed', armed);
      if (armed && !buzzed) {
        buzzed = true;
        buzz(8);
      } else if (!armed) buzzed = false;
    };
    const end = () => {
      if (!st || !st.on) {
        st = null;
        return;
      }
      const s = st;
      st = null;
      lastSwipe = Date.now();
      s.li.classList.remove('drag');
      const act = swipeAction(s.dx);
      const { onAction: run } = cb.current;
      const id = s.li.dataset.id || '';
      s.li.style.setProperty('--sx', act === 'del' ? '-110%' : '0px');
      setTimeout(
        () => {
          s.li.classList.remove('swiping', 'armed');
          s.li.style.removeProperty('--sx');
          delete s.li.dataset.dir;
          if (act) run(act, id);
        },
        act ? 180 : 230,
      );
    };
    // a tap right after a swipe does nothing
    const click = (e: MouseEvent) => {
      if (Date.now() - lastSwipe < 400) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    box.addEventListener('touchstart', start, { passive: true });
    box.addEventListener('touchmove', move, { passive: false });
    box.addEventListener('touchend', end, { passive: true });
    box.addEventListener('touchcancel', end, { passive: true });
    box.addEventListener('click', click, true);
    return () => {
      box.removeEventListener('touchstart', start);
      box.removeEventListener('touchmove', move);
      box.removeEventListener('touchend', end);
      box.removeEventListener('touchcancel', end);
      box.removeEventListener('click', click, true);
    };
  }, [ref, rowSelector]);
}
