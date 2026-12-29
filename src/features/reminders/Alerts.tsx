// Settings > Alerts: Call-like or Normal for each kind of alert (water sips, bottle steps, reminders, to-dos), how
// long a call-like alert vibrates, and (in the app) the "Full screen alerts" switch and a test. Also the one-time
// question that asks for "Full screen alerts" with its reason. "Quiet for today" makes the kinds you pick come as
// silent notifications (no vibration, no full screen) until the 4 AM day change.
import { useCallback, useEffect, useRef, useState } from 'react';
import { readLook } from '../../app/body';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { schedSoon } from '../../app/native';
import {
  AttrSeg,
  Button,
  Chip,
  Chips,
  DoneHead as SheetHead,
  FormRow,
  Note,
  SettingsGroup,
  SettingsRow,
  Switch,
} from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { phoneSetup, type PhoneSetupPlugin } from '../../lib/native/plugins';
import { isNative } from '../../lib/native/platform';
import {
  ALERT_KINDS,
  CALL_LENGTHS,
  callSecs,
  kindStyle,
  QUIET_LABEL,
  quietLine,
  quietOn,
  quietStart,
  quietStop,
  quietToggle,
  STYLE_LABEL,
  type AlertKind,
  type AlertStyle,
} from '../../lib/reminders/alerts';
import { store } from '../../lib/storage/store';
import { HealthGroup, useHealthBad } from './Health';
import { SNOOZE_MIN } from '../../lib/nativeBridge/constants';
import { setSettings } from '../../app/actions';

export const CALL_NOTE =
  'Call-like: full screen, also on the lock screen, with big Drank it or Done, Snooze and Reject buttons. Reject closes the alert and logs nothing. It only vibrates, never rings. In Do not disturb it stays silent and shows a normal notification.';
export const FS_WHY =
  'Call-like alerts show full screen, even when the phone is locked, so you do not miss a sip or a reminder. Android needs you to allow this once for Daily Log Next.';
export const TEST_CALL_TOAST = 'A test alert is coming now';
export const QUIET_NOTE =
  'The kinds you pick come as silent notifications: no vibration, no full screen. It turns itself off at 4:00 AM.';

/** New look: one plain line per kind and for Quiet for today. */
export const KIND_WHY: Record<AlertKind, string> = {
  water: 'The small sips of your water plan.',
  bottle: 'When to drink your bottle down to the next mark.',
  reminder: 'Your own reminders and medicines.',
  todo: 'To-dos that have a time.',
};

function save(patch: Partial<typeof store.settings>) {
  setSettings({ ...store.settings, ...patch });
  schedSoon();
}
export function setKindStyle(kind: AlertKind, v: AlertStyle) {
  save({ alerts: { ...(store.settings.alerts || {}), [kind]: v } });
}
export function setCallSecs(secs: number) {
  save({ callSecs: secs });
}
function saveAll(next: typeof store.settings) {
  setSettings(next);
  schedSoon();
}
/** Quiet for today on (all kinds) or off. */
export function setQuiet(on: boolean, now: Date = new Date()) {
  saveAll(on ? quietStart(store.settings, now) : quietStop(store.settings));
}
/** Tap on a kind chip while Quiet for today is on. */
export function pickQuietKind(pick: AlertKind | 'all', now: Date = new Date()) {
  const q = store.settings.quietToday;
  saveAll(quietStart(store.settings, now, quietToggle(q ? q.kinds : 'all', pick)));
}

/** "Quiet for today": a switch, and while on the kinds it covers, the time it ends and "Turn off now". */
function QuietGroup() {
  const s = useStore().settings;
  const now = new Date();
  const on = quietOn(s, now);
  const kinds = on && s.quietToday ? s.quietToday.kinds : 'all';
  const has = (k: AlertKind) => kinds !== 'all' && kinds.indexOf(k) >= 0;
  return (
    <SettingsGroup title={QUIET_LABEL}>
      <FormRow
        id="al-quiet-row"
        icon="moon"
        color="var(--cat-sleep)"
        label={QUIET_LABEL}
        sub={
          on
            ? quietLine(s, now)
            : readLook() === 'worlds'
              ? 'Turns off vibrations and full screen until 4:00 AM'
              : 'Silent until 4:00 AM'
        }
        tap
      >
        <Switch as="span" id="al-quiet" label={QUIET_LABEL} checked={on} onChange={(v) => setQuiet(v)} />
      </FormRow>
      {on && (
        <div className="r4-add">
          <h3 className="r4-h3" id="al-quiet-kinds-h">
            Keep quiet
          </h3>
          <Chips id="al-quiet-kinds">
            <Chip selected={kinds === 'all'} data-k="all" onClick={() => pickQuietKind('all')}>
              All
            </Chip>
            {ALERT_KINDS.map((k) => (
              <Chip key={k.kind} selected={has(k.kind)} data-k={k.kind} onClick={() => pickQuietKind(k.kind)}>
                {k.label}
              </Chip>
            ))}
          </Chips>
        </div>
      )}
      <Note id="al-quiet-note">{QUIET_NOTE}</Note>
      {on && (
        <SettingsRow
          id="al-quiet-off"
          icon="bell"
          color="var(--accent)"
          label="Turn off now"
          value=""
          chevron={false}
          onClick={() => setQuiet(false)}
        />
      )}
    </SettingsGroup>
  );
}

const STYLE_OPTS = (['call', 'normal'] as const).map((v) => ({
  value: v,
  label: STYLE_LABEL[v],
  attrs: { 'data-v': v },
}));

/** The "Full screen alerts" row (in the app only): On, or Allow with the reason. */
function FullScreenRow({ plugin }: { plugin: PhoneSetupPlugin }) {
  const [on, setOn] = useState<boolean | undefined>(undefined);
  const refresh = useCallback(() => {
    plugin.status().then(
      (s) => setOn(s ? s.fullScreen : undefined),
      () => {},
    );
  }, [plugin]);
  useEffect(() => {
    refresh();
    const vis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [refresh]);
  if (on === undefined) return null; // an older app: it has no call-like alerts yet
  return (
    <SettingsRow
      id="al-fs"
      icon="bell"
      color={on ? 'var(--good)' : 'var(--warn)'}
      label="Full screen alerts"
      sub="So call-like alerts can show over the lock screen."
      value={on ? 'On' : 'Allow'}
      chevron={!on}
      onClick={() => {
        if (!on && plugin.askFullScreen) void plugin.askFullScreen().then(refresh, () => {});
      }}
    />
  );
}

function AlertsBody() {
  const s = useStore().settings;
  const plugin = isNative() ? phoneSetup() : null;
  const secs = callSecs(s);
  const worlds = readLook() === 'worlds';
  // new look: the health check comes first only when it has something to fix; opened from its row it is in view
  const bad = useHealthBad();
  const healthFirst = !worlds || !!bad;
  const top = useRef<HTMLDivElement>(null);
  const toHealth = ui.arg('alerts') === 'health';
  const testing = useRef(false);
  useEffect(() => {
    if (!toHealth) return;
    const t = setTimeout(() => {
      top.current?.parentElement?.querySelector('.hc-group')?.scrollIntoView({ block: 'start' });
    }, 320);
    return () => clearTimeout(t);
  }, [toHealth]);
  return (
    <>
      <SheetHead title="Alerts" doneId="al-close" onDone={() => ui.close('alerts')} />
      {worlds && <div ref={top} hidden />}
      {healthFirst && <HealthGroup />}
      <SettingsGroup title="How each kind alerts you">
        {ALERT_KINDS.map((k) => (
          <FormRow
            key={k.kind}
            icon="bell"
            color="var(--cat-meds)"
            label={<span id={'al-h-' + k.kind}>{k.label}</span>}
            sub={worlds ? KIND_WHY[k.kind] : undefined}
            className={worlds ? 'al-kind' : undefined}
          >
            <AttrSeg
              id={'al-' + k.kind}
              labelledBy={'al-h-' + k.kind}
              value={kindStyle(s, k.kind)}
              options={STYLE_OPTS}
              onChange={(v) => setKindStyle(k.kind, v as AlertStyle)}
            />
          </FormRow>
        ))}
        <Note id="al-note">{CALL_NOTE}</Note>
      </SettingsGroup>
      <QuietGroup />
      <SettingsGroup title="Call-like alerts">
        <div className="r4-add">
          <h3 className="r4-h3" id="al-len-h">
            Vibrate for
          </h3>
          <AttrSeg
            id="al-len"
            labelledBy="al-len-h"
            value={String(secs)}
            options={CALL_LENGTHS.map((x) => ({
              value: String(x.secs),
              label: x.label,
              attrs: { 'data-secs': String(x.secs) },
            }))}
            onChange={(v) => setCallSecs(+v)}
          />
        </div>
        {worlds && (
          <Note id="al-snooze">
            {'Snooze brings an alert back in ' + SNOOZE_MIN + ' minutes. Reject closes it and logs nothing.'}
          </Note>
        )}
        <Note>It stops sooner when you tap it. Each of your own reminders can pick its own style in Reminders.</Note>
        {plugin && <FullScreenRow plugin={plugin} />}
        {plugin && plugin.testCall && (
          <SettingsRow
            id="al-test"
            icon="send"
            color="var(--accent)"
            label="Try a call-like alert"
            value="Now"
            chevron={false}
            onClick={() => {
              if (testing.current) return;
              testing.current = true;
              void plugin
                .testCall?.({ secs })
                .then(
                  () => toast(TEST_CALL_TOAST),
                  () => toast('Could not start the test alert'),
                )
                .finally(() => (testing.current = false));
            }}
          />
        )}
      </SettingsGroup>
      {!healthFirst && <HealthGroup />}
    </>
  );
}

export function AlertsSheet() {
  return (
    <Overlay name="alerts" id="al-modal" label="Alerts" sheetClass="r4-sheet">
      <AlertsBody />
    </Overlay>
  );
}

/** Asked once (in the app, when call-like alerts are on and Android has not allowed full screen alerts yet). */
export function FullScreenAsk() {
  const plugin = isNative() ? phoneSetup() : null;
  return (
    <Overlay name="fs-ask" id="fs-ask" label="Allow full screen alerts" sheetClass="r4-sheet fs-ask">
      <SheetHead title="Full screen alerts" doneId="fs-ask-close" onDone={() => ui.close('fs-ask')} />
      <div className="fs-ask-body">
        <p className="fs-ask-why" id="fs-ask-why">
          {FS_WHY}
        </p>
        <Button
          variant="primary"
          id="fs-ask-open"
          onClick={() => {
            ui.close('fs-ask');
            if (plugin && plugin.askFullScreen) void plugin.askFullScreen().catch(() => {});
          }}
        >
          Open settings
        </Button>
        <Button variant="ghost" id="fs-ask-later" onClick={() => ui.close('fs-ask')}>
          Not now
        </Button>
        <Note>You can turn it on later in Settings, Alerts.</Note>
      </div>
    </Overlay>
  );
}
