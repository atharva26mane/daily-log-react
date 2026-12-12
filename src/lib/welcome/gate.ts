// Is the full-screen morning welcome open right now? Things that must not pop up over it (badge toasts, the
// check-in cards) wait until it closes. The welcome screen calls setWelcomeOpen(true) when it opens and
// setWelcomeOpen(false) when it closes (saved, skipped or Escape); everyone else asks isWelcomeOpen() or hands a
// job to afterWelcome().
//
// It is a tiny store: subscribe + isWelcomeOpen fit React's useSyncExternalStore directly:
//   const open = useSyncExternalStore(subscribeWelcomeOpen, isWelcomeOpen);
// Nothing here is saved; a reload starts closed.

type Listener = (open: boolean) => void;

/** When the welcome closes, the check-in cards look whether they are due this long after (old: 400 ms). */
export const WELCOME_CLOSED_CHECKIN_MS = 400;

let open = false;
let waiting: (() => void)[] = [];
const listeners = new Set<Listener>();

/** True while the full-screen welcome is showing. */
export function isWelcomeOpen(): boolean {
  return open;
}

/** The welcome screen tells the app it opened (true) or closed (false). Closing runs every waiting job, in order. */
export function setWelcomeOpen(next: boolean): void {
  next = !!next;
  if (next === open) return;
  open = next;
  listeners.forEach((l) => {
    try {
      l(open);
    } catch {
      /* a listener's error must not stop the others */
    }
  });
  if (!open) flush();
}

function flush(): void {
  while (waiting.length && !open) {
    const job = waiting.shift() as () => void;
    try {
      job();
    } catch {
      /* ignore, like the old try around showToast */
    }
  }
}

/** Run `job` now when the welcome is closed, or as soon as it closes (e.g. a "Badge earned" toast). */
export function afterWelcome(job: () => void): void {
  if (!open) {
    job();
    return;
  }
  waiting.push(job);
}

/** Listen for open / close. Returns the unsubscribe function. */
export function subscribeWelcomeOpen(fn: Listener | (() => void)): () => void {
  listeners.add(fn as Listener);
  return () => {
    listeners.delete(fn as Listener);
  };
}

/** For tests: closed, nothing waiting, no listeners. */
export function resetWelcomeGate(): void {
  open = false;
  waiting = [];
  listeners.clear();
}
