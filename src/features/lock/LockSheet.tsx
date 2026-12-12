// Settings > Lock sheet (old #lock-modal > #lock-body, drawn by `drawModal`, old index.html ~10826-10847):
// the PIN lock switch, Change PIN (only when on), the no-WebCrypto note and the two notes.
import { useSyncExternalStore } from 'react';
import { ui } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { NO_CRYPTO_NOTE } from '../../lib/lock';
import { cfg, changePin, getLock, subscribeLock, subtle, switchChanged } from './controller';

function LockBody() {
  // Redrawn whenever the saved lock changes (rev) or the pad opens / closes.
  useSyncExternalStore(subscribeLock, getLock);
  const o = cfg();
  const can = !!subtle();
  return (
    <div id="lock-body">
      <div className="chat-head">
        <h2 className="sheet-title">Lock</h2>
        <div className="chat-head-btns">
          <button type="button" data-lk="done" onClick={() => ui.close('lock')}>
            Done
          </button>
        </div>
      </div>
      <div className="set-group">
        <div className="set-row">
          <span className="set-name">PIN lock</span>
          <label className="switch">
            <input
              type="checkbox"
              id="lk-sw"
              checked={!!o}
              disabled={!(can || o)}
              aria-label="PIN lock"
              onChange={(e) => switchChanged(e.target.checked)}
            />
            <span></span>
          </label>
        </div>
        {o && (
          <button className="set-row set-link" type="button" data-lk="change" onClick={changePin}>
            <span className="set-name">Change PIN</span>
            <span className="set-val">Needs the old one</span>
          </button>
        )}
        {!(can || o) && (
          <p className="set-note" id="lk-nocrypto">
            {NO_CRYPTO_NOTE}
          </p>
        )}
        <p className="set-note">
          The lock only covers the screens. Widgets, reminders, snooze, widget water logging and timers keep running
          underneath.
        </p>
        <p className="set-note">
          Forgot the PIN? Tap &quot;Forgot PIN?&quot; on the lock screen. It removes the lock and signs you out of this
          phone. Your logs come back from your account when you sign in.
        </p>
      </div>
    </div>
  );
}

export function LockSheet() {
  const visible = useSyncExternalStore(subscribeLock, () => getLock().visible);
  // While the PIN pad covers the screen, Escape must not close the sheet underneath (the old sheet had no Escape).
  return (
    <Overlay name="lock" id="lock-modal" label="App lock" sheetClass="settings-sheet" sticky={visible}>
      <LockBody />
    </Overlay>
  );
}
