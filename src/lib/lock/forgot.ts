// "Forgot PIN?": remove the lock, then sign out. Ports `accState`, the texts and the decision of the `lk-fg-go` handler
// (index.html ~10795-10825). The screen reads the account label and the sign-in gate and passes them in.
export type AccState = 'synced' | 'unsynced' | 'out' | 'unknown';

export const FG_UNKNOWN = 'Could not check your account. Try again in a moment.';
export const FG_OFFLINE = 'Connect to the internet first so nothing is lost.';
export const FG_CHECKING = 'Checking your account...';
export const FG_REMOVED = 'Lock removed';
/** look again up to 12 times, 250 ms apart, while unknown */
export const FG_RETRIES = 12;
export const FG_RETRY_MS = 250;

export interface AccView {
  /** text of the account sync label (#acc-sync), trimmed by this function */
  syncLabel: string | null;
  /** the Sign out row is there and visible */
  rowUsable: boolean;
  /** the sign-in gate shows with state "signin" */
  gateSignin: boolean;
}

/**
 * synced = signed in, label "Synced", Sign out row usable; unsynced = some other label (Saving, Waiting for internet);
 * out = the sign-in screen shows; unknown = anything else (the lock is kept).
 */
export function accState(v: AccView): AccState {
  const st = String(v.syncLabel || '').trim();
  if (st === 'Synced') return v.rowUsable ? 'synced' : 'unknown';
  if (st) return 'unsynced';
  if (v.gateSignin) return 'out';
  return 'unknown';
}

export type ForgotStep = { do: 'msg'; msg: string } | { do: 'removeLock'; toast: string } | { do: 'signOut' };
/** What to do once the state is settled (after the retries). signOut: arm the Sign out row; if it arms, clear the lock and tap again. */
export function forgotStep(st: AccState): ForgotStep {
  if (st === 'unknown') return { do: 'msg', msg: FG_UNKNOWN };
  if (st === 'unsynced') return { do: 'msg', msg: FG_OFFLINE };
  if (st === 'out') return { do: 'removeLock', toast: FG_REMOVED };
  return { do: 'signOut' };
}
