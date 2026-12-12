// Swipe row (.ds-swipe, old swipeInit): swipe right to edit, left to delete. Past about a third of the
// width the action "arms" (icon grows, tick haptic). Delete: warn haptic, the row slides out and closes up,
// then onDelete runs (the parent removes the item) and an undo toast shows; Undo runs onUndo (the parent
// puts it back) and the row fades in again. Keyboard: Enter edits, Delete / Backspace deletes.
// Rows sit in a SwipeList. A Tick at the start makes a to-do row.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
  type ReactNode,
} from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { clearAnims, enter, leave, reducedMotion } from './motion';
import { showToast } from './Toast';

export interface SwipeRowProps {
  /** Stable id of the item: lets the row fade back in after Undo. */
  rowKey?: string;
  onEdit?: () => void;
  /** Called after the row has slid out (remove the item here). */
  onDelete?: () => void;
  /** Undo in the toast (put the item back here). Without it the toast has no Undo. */
  onUndo?: () => void;
  /** Toast text after a delete (default "Deleted"). */
  deletedText?: string;
  /** ToastHost for the undo toast (default 'main'). */
  toastHost?: string;
  done?: boolean;
  late?: boolean;
  editLabel?: string;
  deleteLabel?: string;
  className?: string;
  /** Put on the row as data-id (the item's id), for the page to find it. */
  dataId?: string;
  children?: ReactNode;
}

const restoring = new Set<string>();

export function SwipeRow({
  rowKey,
  onEdit,
  onDelete,
  onUndo,
  deletedText = 'Deleted',
  toastHost,
  done,
  late,
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  className,
  dataId,
  children,
}: SwipeRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onEdit, onDelete, onUndo, deletedText, toastHost, rowKey });
  cbs.current = { onEdit, onDelete, onUndo, deletedText, toastHost, rowKey };

  useLayoutEffect(() => {
    const r = row.current;
    if (!r) return;
    r.classList.toggle('is-done', !!done);
    r.classList.toggle('is-late', !!late);
  }, [done, late]);

  useEffect(() => {
    if (rowKey && restoring.has(rowKey)) {
      restoring.delete(rowKey);
      enter(row.current);
    }
  }, [rowKey]);

  const edit = () => {
    haptic('tap');
    cbs.current.onEdit?.();
  };
  const del = () => {
    const r = row.current;
    const f = front.current;
    if (!r || !f) return;
    haptic('warn');
    if (!reducedMotion()) f.style.transform = 'translateX(-100%)';
    setTimeout(
      () => {
        leave(r, () => {
          clearAnims(r);
          r.classList.remove('is-left');
          f.style.transform = '';
          r.style.cssText = '';
          const c = cbs.current;
          c.onDelete?.();
          showToast(c.deletedText, {
            icon: 'trash',
            host: c.toastHost,
            ...(c.onUndo
              ? {
                  action: 'Undo',
                  onAction: () => {
                    if (c.rowKey) restoring.add(c.rowKey);
                    c.onUndo?.();
                  },
                }
              : {}),
          });
        });
      },
      reducedMotion() ? 0 : 180,
    );
  };

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    const r = row.current;
    const f = front.current;
    if (!r || !f) return;
    const st = { x0: e.clientX, y0: e.clientY, dx: 0, on: false, armed: false, id: e.pointerId, w: r.offsetWidth };
    const stop = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', end);
      document.removeEventListener('pointercancel', end);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      const dx = ev.clientX - st.x0;
      const dy = ev.clientY - st.y0;
      if (!st.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return stop();
        if (Math.abs(dx) < 10) return;
        st.on = true;
        r.classList.add('is-dragging');
        try {
          f.setPointerCapture(ev.pointerId);
        } catch {
          /* not supported */
        }
      }
      st.dx = dx;
      const lim = st.w * 0.85;
      const shown = Math.sign(dx) * Math.min(Math.abs(dx), lim);
      f.style.transform = 'translateX(' + shown + 'px)';
      r.classList.toggle('is-right', dx > 0);
      r.classList.toggle('is-left', dx < 0);
      const armed = Math.abs(dx) > Math.max(80, st.w * 0.3);
      if (armed !== st.armed) {
        st.armed = armed;
        r.classList.toggle('is-armed', armed);
        haptic('tick');
      }
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      stop();
      if (!st.on) return;
      r.classList.remove('is-dragging', 'is-armed');
      if (st.armed && st.dx > 0) {
        f.style.transform = '';
        setTimeout(() => r.classList.remove('is-right'), 220);
        edit();
      } else if (st.armed && st.dx < 0) del();
      else {
        f.style.transform = '';
        setTimeout(() => r.classList.remove('is-right', 'is-left'), 220);
      }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  };

  return (
    <div ref={row} className={cx('ds-swipe', className)} data-id={dataId}>
      <div className="ds-swipe-act ds-swipe-act--edit">
        <Icon name="edit" />
        {editLabel}
      </div>
      <div className="ds-swipe-act ds-swipe-act--delete">
        {deleteLabel}
        <Icon name="trash" />
      </div>
      <div
        ref={front}
        className="ds-swipe-front"
        tabIndex={0}
        onPointerDown={down}
        onKeyDown={(e) => {
          // keys on the row itself (not on a Tick or button inside it)
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            edit();
          }
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            del();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function SwipeList({ children, className, id }: { children?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={cx('ds-swipe-list', className)} id={id}>
      {children}
    </div>
  );
}

/** Usual content of a swipe row's front: icon badge, title, sub line, time. */
export function SwipeRowContent({
  icon,
  color,
  title,
  sub,
  time,
  lead,
}: {
  icon?: IconName;
  color?: string;
  title: ReactNode;
  sub?: ReactNode;
  time?: ReactNode;
  /** Something before the text instead of the icon badge (e.g. a Tick). */
  lead?: ReactNode;
}) {
  return (
    <>
      {lead}
      {icon && (
        <span className="ds-badge-ic" style={color ? ({ '--ic-c': color } as CSSProperties) : undefined}>
          <Icon name={icon} />
        </span>
      )}
      <span className="ds-row-main">
        <span className="ds-row-title">{title}</span>
        {sub !== undefined && <span className="ds-row-sub">{sub}</span>}
      </span>
      {time !== undefined && <span className="ds-swipe-time">{time}</span>}
    </>
  );
}
