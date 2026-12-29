// The full-screen PIN pad (old #lock-screen, static markup at the top of <body>, old index.html ~1787-1803).
// Drawn straight into <body> (a portal), next to #root, so the old `setInert` can make everything else inert
// without touching the lock itself. Same ids, classes, aria and words as the old markup.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Button, haptic } from '../../components/kit';
import { WorldBand } from '../worlds/band';
import '../settings/settings.css';
import './lock.worlds.css';
import {
  countdown,
  forgotCancel,
  forgotGo,
  forgotOpen,
  getLock,
  leaveSetup,
  press,
  setInert,
  subscribeLock,
} from './controller';

const KEYS_PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function Pad({ wait }: { wait: boolean }) {
  return (
    <div
      className={'lk-pad' + (wait ? ' lk-wait' : '')}
      id="lk-pad"
      aria-disabled={wait ? 'true' : 'false'}
      onClick={(e) => {
        const b = (e.target as Element).closest('button[data-k]') as HTMLButtonElement | null;
        if (b && b.dataset.k) {
          haptic(b.dataset.k === 'del' ? 'tick' : 'tap');
          press(b.dataset.k);
        }
      }}
    >
      {KEYS_PAD.map((k) => (
        <button type="button" data-k={k} key={k}>
          {k}
        </button>
      ))}
      <span aria-hidden="true"></span>
      <button type="button" data-k="0">
        0
      </button>
      <button type="button" data-k="del" aria-label="Delete">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 5H9l-6 7 6 7h12z" />
          <path d="M13 9l4 6M17 9l-4 6" />
        </svg>
      </button>
    </div>
  );
}

export function LockScreen() {
  const u = useSyncExternalStore(subscribeLock, getLock);
  const boxRef = useRef<HTMLDivElement>(null);

  // Locked: everything else inert and nothing focused behind (old lockNow / unlock). Before paint, so nothing behind
  // can be reached even for a frame.
  useLayoutEffect(() => {
    if (!u.locked) return;
    setInert(true);
    try {
      const a = document.activeElement as HTMLElement | null;
      if (a && a.blur) a.blur();
    } catch {
      /* ignore */
    }
    return () => setInert(false);
  }, [u.locked]);

  // A wait saved before a restart keeps counting on the first draw (old lockNow -> show -> countdown).
  useEffect(() => {
    if (getLock().visible) countdown();
  }, []);

  // Shake (restart the CSS animation, old `bad`).
  useEffect(() => {
    const b = boxRef.current;
    if (!u.bad || !b) return;
    b.classList.remove('bad');
    void b.offsetWidth;
    b.classList.add('bad');
  }, [u.bad]);

  // Number keys and Backspace while the pad shows.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = getLock();
      if (!s.visible || s.confirm) return;
      if (/^[0-9]$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') void press('del');
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  const p = u.pin;
  const title = (
    <h2 className="lk-title" id="lk-title">
      {p.title}
    </h2>
  );
  const node = (
    <div
      id="lock-screen"
      className="lk r4-lock ds-body"
      role="dialog"
      aria-modal="true"
      aria-label="App lock"
      hidden={!u.visible}
    >
      <div className="lk-box" id="lk-box" ref={boxRef} hidden={u.confirm}>
        {/* the scene is drawn only while the pad shows (the previous design draws just the title) */}
        {u.visible ? <WorldBand screen="auth" title={title} /> : title}
        <p className="lk-msg" id="lk-msg" aria-live="polite">
          {p.msg}
        </p>
        <div className="lk-dots" id="lk-dots" role="img" aria-label={p.buf.length + ' of 4 digits entered'}>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i < p.buf.length ? 'on' : undefined}></i>
          ))}
        </div>
        <Pad wait={u.padWait} />
        <Button variant="ghost" id="lk-forgot" hidden={p.mode !== 'unlock'} onClick={forgotOpen}>
          Forgot PIN?
        </Button>
        <Button variant="ghost" id="lk-cancel" hidden={p.mode === 'unlock'} onClick={leaveSetup}>
          Cancel
        </Button>
      </div>
      <div className="lk-confirm" id="lk-confirm" role="alertdialog" aria-labelledby="lk-fg-h" hidden={!u.confirm}>
        <h3 id="lk-fg-h">Forgot PIN?</h3>
        {u.unsent ? (
          <p id="lk-fg-warn" role="alert">
            Some entries have not reached your account yet. If you sign out now, they are lost for good. Cancel keeps
            them on this phone.
          </p>
        ) : (
          <p>
            This removes the lock and signs you out of this phone. Your logs are safe in your account and come back when
            you sign in.
          </p>
        )}
        <p className="lk-err" id="lk-fg-msg" aria-live="polite">
          {u.fgMsg}
        </p>
        <Button variant="danger" block id="lk-fg-go" haptic="warn" onClick={() => void forgotGo()}>
          {u.unsent ? 'Lose unsent entries and sign out' : 'Remove lock and sign out'}
        </Button>
        <Button variant="ghost" block id="lk-fg-no" onClick={forgotCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
  return createPortal(node, document.body);
}
