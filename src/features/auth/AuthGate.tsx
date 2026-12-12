import { useSyncExternalStore } from 'react';
import { cloud } from '../../app/cloud';
import { IconGoogle } from '../../design/icons';

/** Sign-in / approval screen. Same markup, classes and words as the old #auth-gate. */
export function AuthGate() {
  const st = useSyncExternalStore(cloud.subscribe, () => cloud.gate);
  const msg = useSyncExternalStore(cloud.subscribe, () => cloud.gateMsg);
  if (st === 'open') return null;
  return (
    <div id="auth-gate" className="auth-gate" data-st={st}>
      <div className="auth-inner">
        <div className="auth-brand">Daily Log</div>
        <div data-s="loading">
          <div className="auth-spin" aria-hidden="true"></div>
          <p className="auth-sub">Opening your log</p>
        </div>
        <div data-s="signin">
          <p className="auth-sub">A calm place for water, food, sleep and the small things you want to remember.</p>
          <p className="auth-sub auth-sub-small">Pick the Google account you want to use on the next screen.</p>
          <button className="auth-google" id="auth-google" type="button" onClick={() => cloud.signIn()}>
            <IconGoogle />
            <span>Continue with Google</span>
          </button>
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
          <button className="auth-btn" id="auth-check" type="button" onClick={() => cloud.recheck()}>
            Check again
          </button>
          <button className="auth-link" id="auth-out" type="button" onClick={() => cloud.plainSignOut()}>
            Sign out
          </button>
        </div>
        <div data-s="blocked">
          <h2 className="auth-h">No access</h2>
          <p className="auth-sub">This account can't use the app. Ask the person who shared the link.</p>
          <button className="auth-link" id="auth-out2" type="button" onClick={() => cloud.plainSignOut()}>
            Sign out
          </button>
        </div>
        <div data-s="error">
          <h2 className="auth-h">Can't connect</h2>
          <p className="auth-sub" id="auth-msg">
            {msg || 'Check your internet and try again.'}
          </p>
          <button className="auth-btn" id="auth-retry" type="button" onClick={() => cloud.retry()}>
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}
