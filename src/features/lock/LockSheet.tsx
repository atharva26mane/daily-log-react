// Settings > Lock sheet (old #lock-modal > #lock-body, drawn by `drawModal`, old index.html ~10826-10847):
// the PIN lock switch, Change PIN (only when on), the no-WebCrypto note and the two notes.
import { useSyncExternalStore, type CSSProperties } from 'react';
import { ui } from '../../app/ui';
import { haptic, Icon, SettingsGroup, Switch } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { NO_CRYPTO_NOTE } from '../../lib/lock';
import { DoneHead as SheetHead, FormRow, Note } from '../../components/kit';
import { cfg, changePin, getLock, subscribeLock, subtle, switchChanged } from './controller';

function LockBody() {
  // Redrawn whenever the saved lock changes (rev) or the pad opens / closes.
  useSyncExternalStore(subscribeLock, getLock);
  const o = cfg();
  const can = !!subtle();
  return (
    <div id="lock-body" className="r4-block">
      <SheetHead title="Lock" doneAttrs={{ 'data-lk': 'done' }} onDone={() => ui.close('lock')} />
      <SettingsGroup>
        <FormRow icon="lock" color="var(--cat-body)" label="PIN lock" tap>
          <Switch
            as="span"
            id="lk-sw"
            label="PIN lock"
            checked={!!o}
            disabled={!(can || o)}
            onChange={(on) => switchChanged(on)}
          />
        </FormRow>
        {o && (
          <button
            className="ds-set-row"
            type="button"
            data-lk="change"
            onClick={() => {
              haptic('tap');
              changePin();
            }}
          >
            <span className="ds-set-ic" style={{ '--row-c': 'var(--cat-body)' } as CSSProperties}>
              <Icon name="edit" />
            </span>
            <span className="ds-set-label">Change PIN</span>
            <span className="ds-set-val">
              Needs the old one
              <Icon name="caret-right" />
            </span>
          </button>
        )}
        {!(can || o) && <Note id="lk-nocrypto">{NO_CRYPTO_NOTE}</Note>}
      </SettingsGroup>
      <p className="r4-text">
        The lock only covers the screens. Widgets, reminders, snooze, widget water logging and timers keep running
        underneath.
      </p>
      <p className="r4-text">
        Forgot the PIN? Tap &quot;Forgot PIN?&quot; on the lock screen. It removes the lock and signs you out of this
        phone. Your logs come back from your account when you sign in.
      </p>
    </div>
  );
}

export function LockSheet() {
  const visible = useSyncExternalStore(subscribeLock, () => getLock().visible);
  // While the PIN pad covers the screen, Escape must not close the sheet underneath (the old sheet had no Escape).
  return (
    <Overlay name="lock" id="lock-modal" label="App lock" sheetClass="r4-sheet" sticky={visible}>
      <LockBody />
    </Overlay>
  );
}
