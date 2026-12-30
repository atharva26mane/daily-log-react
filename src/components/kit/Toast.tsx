// Toast (old DS.toast): a dark pill above the tab bar, never over the main content. One at a time per
// host: a new toast closes the one showing. Optional icon and one action (e.g. Undo), which gives a tap
// haptic, runs, and closes the toast. Closes by itself after 2.6 s (5 s with an action).
// Mount <ToastHost /> once (fixed above the tab bar), or <ToastHost host="x" inline /> inside a box
// that is position: relative, then call showToast('Saved', { icon: 'check' }).
// The app's own toast (src/components/Toast.tsx + toast.ts) stays until the new Home switches over.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { anim, reducedMotion } from './motion';

export interface ToastOptions {
  icon?: IconName;
  /** Label of the one action button (e.g. "Undo"). */
  action?: string;
  onAction?: () => void;
  /** ms; default 2600, or 5000 with an action. */
  duration?: number;
  /** Which ToastHost shows it (default 'main'). */
  host?: string;
}

interface Item extends ToastOptions {
  id: number;
  msg: string;
  host: string;
  closing: boolean;
  /** Epoch ms when it closes by itself. Fixed at show time, so a remount never restarts it. */
  until: number;
}

let items: Item[] = [];
let nextId = 1;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const snapshot = () => items;

function closeToast(id: number) {
  if (!items.some((t) => t.id === id && !t.closing)) return;
  items = items.map((t) => (t.id === id ? { ...t, closing: true } : t));
  emit();
}
function removeToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}
/** A host left the screen: its toasts (and any Undo on them) go with it, so they never come back stale. */
function dropHost(host: string) {
  if (!items.some((t) => t.host === host)) return;
  items = items.filter((t) => t.host !== host);
  emit();
}

export function showToast(msg: string, o: ToastOptions = {}): { close: () => void } {
  const host = o.host || 'main';
  const id = nextId++;
  const duration = o.duration || (o.action ? 5000 : 2600);
  // A new plain toast replaces the plain one showing; a toast with an action (Undo) stays until its time runs out.
  // At most two with an action: quick taps must not fill the screen.
  const acts = items.filter((t) => t.host === host && !t.closing && t.action);
  const oldest = o.action && acts.length > 1 ? acts.slice(0, acts.length - 1) : [];
  items = items.map((t) =>
    t.host === host && !t.closing && (!t.action || oldest.includes(t)) ? { ...t, closing: true } : t,
  );
  items = [...items, { ...o, id, msg, host, closing: false, until: Date.now() + duration }];
  emit();
  return { close: () => closeToast(id) };
}

/** Test helper: drop every toast at once. */
export function clearToasts() {
  items = [];
  emit();
}

function ToastView({ t }: { t: Item }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    anim(
      el.current,
      reducedMotion()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: 'translateY(12px) scale(0.98)' },
            { opacity: 1, transform: 'none' },
          ],
      {
        duration: 220,
        easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-spring').trim() || 'ease-out',
      },
    );
    const timer = setTimeout(() => closeToast(t.id), Math.max(0, t.until - Date.now()));
    return () => clearTimeout(timer);
  }, [t.id, t.until]);
  useEffect(() => {
    if (!t.closing) return;
    const a = anim(
      el.current,
      reducedMotion()
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: 'translateY(8px)' },
          ],
      { duration: 160, fill: 'forwards' },
    );
    if (a) a.onfinish = () => removeToast(t.id);
    else removeToast(t.id);
  }, [t.closing, t.id]);
  return (
    <div className="ds-toast" ref={el}>
      {t.icon && <Icon name={t.icon} size="sm" />}
      <span className="ds-toast-msg">{t.msg}</span>
      {t.action && (
        <button
          type="button"
          className="ds-toast-act"
          onClick={() => {
            haptic('tap');
            t.onAction?.();
            closeToast(t.id);
          }}
        >
          {t.action}
        </button>
      )}
    </div>
  );
}

export interface ToastHostProps {
  host?: string;
  /** Inside a box (position: absolute) instead of fixed above the tab bar. */
  inline?: boolean;
  className?: string;
}

export function ToastHost({ host = 'main', inline, className }: ToastHostProps) {
  const all = useSyncExternalStore(subscribe, snapshot, snapshot);
  const mine = all.filter((t) => t.host === host);
  useEffect(() => () => dropHost(host), [host]);
  return (
    <div className={cx('ds-toasts', inline && 'ds-toasts--static', className)} role="status" aria-live="polite">
      {mine.map((t) => (
        <ToastView key={t.id} t={t} />
      ))}
    </div>
  );
}
