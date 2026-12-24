import { useEffect, useState, useSyncExternalStore } from 'react';
import { readLook } from '../../app/body';
import { cloud } from '../../app/cloud';
import { IconGoogle } from '../../design/icons';
import { Button, haptic, Icon } from '../../components/kit';
import { WorldBand } from '../worlds/band';
import './auth.css';
import '../../design/worlds/flows.css';
import './auth.worlds.css';

/** New look: the cover waits this long at most for Home to be drawn behind it, then fades out this fast. */
export const COVER_MAX_MS = 1200;
export const COVER_FADE_MS = 260;

const onLine = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => {
    window.removeEventListener('online', f);
    window.removeEventListener('offline', f);
  };
};
const isOffline = () => navigator.onLine === false;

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
  if (open && (!worlds || cover === 'gone')) return null;
  const st = open ? 'loading' : gate;
  const signIn = () => {
    // without internet the browser would leave the app for an error page
    if (worlds && isOffline()) {
      haptic('warn');
      return;
    }
    void cloud.signIn();
  };
  return (
    <div id="auth-gate" className={'auth-gate' + (open && cover === 'leaving' ? ' is-leaving' : '')} data-st={st}>
      <div className="auth-inner">
        <WorldBand screen="auth" title={<div className="auth-brand">Daily Log</div>} />
        <div data-s="loading">
          <div className="auth-spin" aria-hidden="true"></div>
          <p className="auth-sub">Opening your log</p>
        </div>
        <div data-s="signin">
          <p className="auth-sub">A calm place for water, food, sleep and the small things you want to remember.</p>
          <p className="auth-sub auth-sub-small">Pick the Google account you want to use on the next screen.</p>
          <Button variant="primary" block id="auth-google" onClick={signIn}>
            <IconGoogle />
            <span>Continue with Google</span>
          </Button>
          {worlds && offline && (
            <p className="fl-why fl-why--warn" id="auth-offline" role="status">
              <Icon name="warning" />
              <span>No internet right now. Signing in needs it, so try again once you are back online.</span>
            </p>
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
          <Button variant="primary" block id="auth-check" onClick={() => cloud.recheck()}>
            Check again
          </Button>
          <Button variant="ghost" block id="auth-out" onClick={() => cloud.plainSignOut()}>
            Sign out
          </Button>
        </div>
        <div data-s="blocked">
          <h2 className="auth-h">No access</h2>
          <p className="auth-sub">This account can't use the app. Ask the person who shared the link.</p>
          <Button variant="secondary" block id="auth-out2" onClick={() => cloud.plainSignOut()}>
            Sign out
          </Button>
        </div>
        <div data-s="error">
          <h2 className="auth-h">Can't connect</h2>
          <p className="auth-sub" id="auth-msg">
            {msg || 'Check your internet and try again.'}
          </p>
          <Button variant="primary" block id="auth-retry" onClick={() => cloud.retry()}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
