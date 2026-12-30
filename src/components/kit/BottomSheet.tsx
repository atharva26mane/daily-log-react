// Bottom sheet (.ds-scrim + .ds-sheet, old DS.sheet). Slides up over a dimmed page; closes on the x,
// a tap on the dim area, Escape, or a drag down by the handle or the head (more than a quarter of its
// height, or a quick flick). Haptic on open and close; focus goes into the sheet and back after.
// Under reduced motion it fades instead of sliding (the CSS multiplies movement by --motion).
import { useEffect, useId, useLayoutEffect, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon } from './Icon';
import { reducedMotion } from './motion';

export interface BottomSheetProps {
  open: boolean;
  /** Asked to close (x, dim area, Escape, drag). The parent sets open to false. */
  onClose: () => void;
  title: ReactNode;
  closeLabel?: string;
  id?: string;
  className?: string;
  children?: ReactNode;
}

const FOCUSABLE = '[autofocus], button, input, [tabindex]:not([tabindex="-1"])';

/** Open bottom sheets, oldest first. One Escape closes only the top one. */
const openStack: object[] = [];

export function BottomSheet({ open, onClose, title, closeLabel = 'Close', id, className, children }: BottomSheetProps) {
  const scrim = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  const lastFocus = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();

  // Hidden until first opened (set before paint, so a closed sheet never shows).
  useLayoutEffect(() => {
    if (scrim.current && !open) scrim.current.hidden = true;
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const s = scrim.current;
    const sh = sheet.current;
    if (!s || !sh) return;
    if (open) {
      wasOpen.current = true;
      lastFocus.current = document.activeElement;
      s.hidden = false;
      void s.offsetWidth;
      s.classList.add('is-open');
      sh.style.transform = '';
      haptic('tap');
      const f = sh.querySelector<HTMLElement>(FOCUSABLE);
      const t = f ? setTimeout(() => f.focus({ preventScroll: true }), 50) : undefined;
      const token = {};
      openStack.push(token);
      const esc = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || openStack.at(-1) !== token) return;
        closeRef.current();
      };
      document.addEventListener('keydown', esc);
      return () => {
        clearTimeout(t);
        document.removeEventListener('keydown', esc);
        const i = openStack.indexOf(token);
        if (i >= 0) openStack.splice(i, 1);
      };
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    s.classList.remove('is-open');
    sh.style.transform = '';
    const ms = parseFloat(getComputedStyle(sh).transitionDuration) * 1000 + 40 || 420;
    const t = setTimeout(() => {
      if (!s.classList.contains('is-open')) s.hidden = true;
    }, ms);
    haptic('tap');
    const lf = lastFocus.current as HTMLElement | null;
    if (lf && typeof lf.focus === 'function') lf.focus({ preventScroll: true });
    return () => clearTimeout(t);
  }, [open]);

  const drag = (e: RPointerEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    if (target.closest('button, input, a')) return;
    const sh = sheet.current;
    if (!sh) return;
    const g = e.currentTarget;
    const st = { y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId };
    sh.classList.add('is-dragging');
    try {
      g.setPointerCapture(e.pointerId);
    } catch {
      /* not supported */
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      st.dy = Math.max(0, ev.clientY - st.y0);
      const r = reducedMotion();
      sh.style.transform = 'translateY(' + (r ? 0 : st.dy) + 'px)';
      if (r) sh.style.opacity = String(1 - Math.min(0.6, st.dy / 400));
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', end);
      document.removeEventListener('pointercancel', end);
      sh.classList.remove('is-dragging');
      sh.style.opacity = '';
      const v = st.dy / Math.max(1, performance.now() - st.t0);
      if (st.dy > sh.offsetHeight * 0.25 || (v > 0.6 && st.dy > 24)) closeRef.current();
      else sh.style.transform = '';
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  };

  return (
    <div
      ref={scrim}
      className={cx('ds-scrim', className)}
      id={id}
      onClick={(e) => {
        if (e.target === scrim.current) closeRef.current();
      }}
    >
      <section ref={sheet} className="ds-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ds-sheet-grab" onPointerDown={drag}>
          <span className="ds-sheet-handle"></span>
        </div>
        <div className="ds-sheet-head" onPointerDown={drag}>
          <h2 className="ds-h2" id={titleId}>
            {title}
          </h2>
          <button type="button" className="ds-icon-btn" aria-label={closeLabel} onClick={() => closeRef.current()}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
