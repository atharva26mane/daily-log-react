import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { readLook } from '../../app/body';
import { cloud } from '../../app/cloud';
import { IconGoogle } from '../../design/icons';
import { Button, haptic, Icon } from '../../components/kit';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { WorldBand } from '../worlds/band';
import './auth.css';
import '../../design/worlds/flows.css';
import './auth.worlds.css';

/** New look: the cover waits this long at most for Home to be drawn behind it, then fades out this fast. */
export const COVER_MAX_MS = 1200;
export const COVER_FADE_MS = 260;
/** A tapped button is usable again after this long, if nothing else happened. */
export const BUSY_MAX_MS = 15000;

const onLine = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => {
    window.removeEventListener('online', f);
    window.removeEventListener('offline', f);
  };
};
const isOffline = () => navigator.onLine === false;

/**
 * One tap at a time. The button stays busy until the screen changes, the person comes back to the app (they closed
 * the Google page), or BUSY_MAX_MS. `after` runs when the work ends; without it the button waits for one of those.
 */
function useOneTap(screen: string) {
  const [busy, setBusy] = useState(false);
  const held = useRef(false);
  const free = useCallback(() => {
    held.current = false;
    setBusy(false);
  }, []);
  useEffect(() => free, [screen, free]);
  useEffect(() => {
    if (!busy) return;
    const back = () => {
      if (document.visibilityState === 'visible') free();
    };
    const t = setTimeout(free, BUSY_MAX_MS);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', free);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', free);
    };
  }, [busy, free]);
  const run = (work: () => Promise<unknown> | void, after?: () => void) => {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    const done = work();
    if (!after) return;
    const end = () => {
      free();
      after();
    };
    void Promise.resolve(done).then(end, end);
  };
  return { busy, run };
}

function Offline({ id, children }: { id: string; children: string }) {
  return (
    <p className="fl-why fl-why--warn" id={id} role="status">
      <Icon name="warning" />
      <span>{children}</span>
    </p>
  );
}

/** Home (or the page asked for) is on the page and the pictures at its top are in. */
function homeDrawn(): boolean {
  const el = document.querySelector('#world, #world-water, #hx');
  if (!el) return false;
  return Array.from(el.querySelectorAll('img'))
    .slice(0, 12)
    .every((i) => i.complete);
}

/**
 * New look only: the cover stays until Home is drawn behind it, so Home is never seen coming in piece by piece.
 * 'on' = covers all, 'leaving' = fading out over a ready Home, 'gone' = off the page.
 */
function useCover(open: boolean, worlds: boolean): 'on' | 'leaving' | 'gone' {
  const [cover, setCover] = useState<'on' | 'leaving' | 'gone'>('on');
  useEffect(() => {
    if (!open || !worlds) {
      setCover('on');
      return;
    }
    let t: ReturnType<typeof setTimeout>;
    const t0 = performance.now();
    const look = () => {
      if (!homeDrawn() && performance.now() - t0 < COVER_MAX_MS) {
        t = setTimeout(look, 40);
        return;
      }
      setCover('leaving');
      t = setTimeout(() => setCover('gone'), COVER_FADE_MS);
    };
    look();
    return () => clearTimeout(t);
  }, [open, worlds]);
  return cover;
}

/** Sign-in / approval screen. Same markup, classes and words as the old #auth-gate; in the new look a full scene. */
export function AuthGate() {
  const gate = useSyncExternalStore(cloud.subscribe, () => cloud.gate);
  const msg = useSyncExternalStore(cloud.subscribe, () => cloud.gateMsg);
  const offline = useSyncExternalStore(onLine, isOffline);
  const worlds = readLook() === 'worlds';
  const open = gate === 'open';
  const cover = useCover(open, worlds);
  const st = open ? 'loading' : gate;
  const google = useOneTap(st);
  const check = useOneTap(st);
  const out = useOneTap(st);
  const [waiting, setWaiting] = useState(false);
  const [unsent, setUnsent] = useState(false);
  useEffect(() => setUnsent(false), [st]);
  if (open && (!worlds || cover === 'gone')) return null;
  // signing out clears this, so an account still noted here means the sign-in ran out
  const expired = st === 'signin' && !!lsGet(KEYS.uid);
  // without internet the browser would leave the app for an error page
  const noNet = () => {
    if (!worlds || !isOffline()) return false;
    haptic('warn');
    return true;
  };
  const signIn = () => {
    if (!noNet()) google.run(() => cloud.signIn());
  };
  const checkAgain = () => {
    if (noNet()) return;
    setWaiting(false);
    check.run(
      () => cloud.recheck(),
      () => setWaiting(true),
    );
  };
  // entries that never reached the account are only deleted after a second, clearly worded tap
  const signOut = () =>
    out.run(
      async () => {
        if ((await cloud.plainSignOut({ force: unsent })) === 'unsent') setUnsent(true);
      },
      () => {},
    );
  const outText = unsent ? 'Sign out and delete them' : 'Sign out';
  const unsentNote = unsent && (
    <p className="auth-sub auth-sub-small" role="alert">
      Some entries on this phone have not reached your account yet. Signing out now deletes them.
    </p>
  );
  return (
    <div id="auth-gate" className={'auth-gate' + (open && cover === 'leaving' ? ' is-leaving' : '')} data-st={st}>
      <div className="auth-inner">
        <WorldBand screen="auth" title={<div className="auth-brand">Daily Log</div>} />
        <div data-s="loading" role="status">
          <div className="auth-spin" aria-hidden="true"></div>
          <p className="auth-sub">Opening your log</p>
        </div>
        <div data-s="signin">
          <p className="auth-sub">A calm place for water, food, sleep and the small things you want to remember.</p>
          <p className="auth-sub auth-sub-small">Pick the Google account you want to use on the next screen.</p>
          {expired && (
            <p className="auth-sub" id="auth-expired" role="status">
              Your sign-in ran out. Your log is still on this phone. Use the same account to carry on.
            </p>
          )}
          <Button variant="primary" block id="auth-google" loading={google.busy} onClick={signIn}>
            <IconGoogle />
            <span>Continue with Google</span>
          </Button>
          {worlds && offline && (
            <Offline id="auth-offline">
              No internet right now. Signing in needs it, so try again once you are back online.
            </Offline>
          )}
          <ul className="auth-points">
            <li>
              Your logs are private. The person who runs this app sees your name, email and when you were last active.
              Never your logs.
            </li>
            <li>New accounts wait for approval before they can start.</li>
            <li>This is a tracker, not medical advice.</li>
          </ul>
        </div>
        <div data-s="pending">
          <h2 className="auth-h">Waiting for approval</h2>
          <p className="auth-sub">
            You are signed in as <b id="auth-email">{cloud.me?.email}</b>. Once you are approved, this page opens by
            itself.
          </p>
          <p className="auth-sub auth-sub-small">Nothing else to do. The person who runs this app has to say yes.</p>
          {worlds && offline && st === 'pending' && (
            <Offline id="auth-offline-wait">No internet right now. Checking needs it.</Offline>
          )}
          {waiting && st === 'pending' && !check.busy && (
            <p className="auth-sub auth-sub-small" id="auth-still" role="status">
              Not approved yet.
            </p>
          )}
          <Button variant="primary" block id="auth-check" loading={check.busy} onClick={checkAgain}>
            Check again
          </Button>
          {st === 'pending' && unsentNote}
          <Button variant="ghost" block id="auth-out" loading={out.busy} onClick={signOut}>
            {outText}
          </Button>
        </div>
        <div data-s="blocked">
          <h2 className="auth-h">No access</h2>
          <p className="auth-sub">This account can't use the app. Ask the person who shared the link.</p>
          {st === 'blocked' && unsentNote}
          <Button variant="secondary" block id="auth-out2" loading={out.busy} onClick={signOut}>
            {outText}
          </Button>
        </div>
        <div data-s="error">
          <h2 className="auth-h">Can't connect</h2>
          <p className="auth-sub" id="auth-msg" role="alert">
            {msg || 'Check your internet and try again.'}
          </p>
          {worlds && offline && st === 'error' && <Offline id="auth-offline-err">No internet right now.</Offline>}
          <Button variant="primary" block id="auth-retry" onClick={() => cloud.retry()}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
