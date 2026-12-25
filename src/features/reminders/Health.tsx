// Reminder health check (Settings > Alerts > Health check): each thing the phone needs for reminders, green or red,
// with a Fix button on each red one. Also the two Home cards that point here: "Some reminders may not ring" and
// "Alerts are on in more than one app" (with the per-phone "This app sends my alerts" choice).
import { useState } from 'react';
import { schedSoon } from '../../app/native';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { AlertCard, Button, Note, SettingsGroup, SettingsRow } from '../../components/kit';
import { phoneSetup } from '../../lib/native/plugins';
import { anyCall } from '../../lib/reminders/alerts';
import {
  DUP_TITLE,
  healthItems,
  healthProblems,
  healthRefresh,
  otherApps,
  showDupCard,
  useHealth,
  WARN_TITLE,
  warnText,
  type HealthCtx,
  type HealthItem,
} from '../../lib/reminders/health';
import { subscribedHere } from '../../lib/reminders/push';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { getTodayKey } from '../../lib/time/day';
import { setPref } from '../../app/actions';

/** Hides the warning card for the rest of the day (this phone). */
const HIDE_KEY = 'dl_health_hide';

/** "This app sends my alerts" (here) or another of the owner's apps does (other): saved on this phone only. */
export function setAlertsFrom(v: 'here' | 'other'): void {
  setPref(KEYS.alertsFrom, v);
  schedSoon(); // "other": this app clears its alarms; "here": sets them again
}

function ctxNow(settings: Parameters<typeof anyCall>[0]): HealthCtx {
  return { anyCall: anyCall(settings), from: lsGet(KEYS.alertsFrom), alertsOn: subscribedHere(lsGet(KEYS.push)) };
}

/** How many things need a fix on this phone (null = not in the app, or the phone has not answered). */
export function useHealthBad(): number | null {
  const s = useStore().settings;
  const st = useHealth();
  return st ? healthItems(st, ctxNow(s)).filter((x) => !x.ok).length : null;
}

/** Open the phone's own screen that fixes one red line. The check runs again when you come back. */
export async function fixHealth(it: HealthItem): Promise<void> {
  const p = phoneSetup();
  if (!p) return;
  try {
    if (it.fix === 'notes') await p.openNotes();
    else if (it.fix === 'exact') await p.askExact();
    else if (it.fix === 'full' && p.askFullScreen) await p.askFullScreen();
    else if (it.fix === 'battery') await (p.openBattery ? p.openBattery() : p.askBattery());
    else if (it.fix === 'channel') await (p.openChannel ? p.openChannel({ id: it.channel || '' }) : p.openNotes());
  } catch {
    /* the screen did not open: the line stays red */
  }
  healthRefresh();
}

/** Settings > Alerts: the health check (in the app, once the phone answered). */
export function HealthGroup() {
  const s = useStore().settings;
  const st = useHealth();
  const [, redraw] = useState(0);
  if (!st) return null;
  const c = ctxNow(s);
  const items = healthItems(st, c);
  const bad = items.filter((x) => !x.ok).length;
  const pick = (v: 'here' | 'other') => {
    setAlertsFrom(v);
    redraw((n) => n + 1);
  };
  return (
    <SettingsGroup title="Health check" className="hc-group">
      {items.map((it) =>
        it.fix === 'apps' ? (
          <div key={it.key} id="hc-apps" className="hc-apps">
            <SettingsRow
              id="hc-apps-row"
              icon={it.ok ? 'check' : 'warning'}
              color={it.ok ? 'var(--good)' : 'var(--warn)'}
              label={it.label}
              sub={it.sub}
              chevron={false}
            />
            <div className="hc-apps-btns">
              <Button
                variant={c.from === 'here' ? 'primary' : 'secondary'}
                id="hc-from-here"
                onClick={() => pick('here')}
              >
                This app sends my alerts
              </Button>
              <Button
                variant={c.from === 'other' ? 'primary' : 'secondary'}
                id="hc-from-other"
                onClick={() => pick('other')}
              >
                Keep this one silent
              </Button>
            </div>
          </div>
        ) : (
          <SettingsRow
            key={it.key}
            id={'hc-' + it.key}
            className={it.ok ? 'hc-ok' : 'hc-bad'}
            icon={it.ok ? 'check' : 'warning'}
            color={it.ok ? 'var(--good)' : 'var(--warn)'}
            label={it.label}
            sub={it.sub}
            value={!it.ok && it.fix ? 'Fix' : it.ok ? 'OK' : ''}
            chevron={!it.ok && !!it.fix}
            onClick={() => {
              if (!it.ok && it.fix) void fixHealth(it);
            }}
          />
        ),
      )}
      <Note id="hc-note">
        {bad
          ? bad + (bad === 1 ? ' thing needs' : ' things need') + ' a fix. Each Fix opens the right phone setting.'
          : 'Everything is set for reminders on this phone.'}
      </Note>
    </SettingsGroup>
  );
}

/** Home (and Reminders): a card when something on the phone can stop reminders, or when two apps send the same alerts. */
export function HealthCards({ where = 'home' }: { where?: 'home' | 'reminders' }) {
  const s = useStore().settings;
  const st = useHealth();
  const [, redraw] = useState(0);
  if (!st) return null;
  const c = ctxNow(s);
  const open = () => {
    if (where === 'reminders') ui.close('reminders');
    ui.open('alerts');
  };
  if (showDupCard(st, c)) {
    const others = otherApps(st);
    return (
      <AlertCard
        id={'hc-dup-' + where}
        className="hc-card"
        tone="warn"
        icon="bell"
        title={DUP_TITLE}
        text={
          others.join(' and ') +
          ' is on this phone too, so you could get every alert twice. Which app should send them?'
        }
        actions={
          <>
            <Button
              variant="primary"
              id={'hc-dup-here-' + where}
              onClick={() => {
                setAlertsFrom('here');
                redraw((n) => n + 1);
              }}
            >
              This app sends my alerts
            </Button>
            <Button
              variant="ghost"
              id={'hc-dup-other-' + where}
              onClick={() => {
                setAlertsFrom('other');
                redraw((n) => n + 1);
              }}
            >
              {others.length === 1 ? others[0] + ' sends them' : 'Another app sends them'}
            </Button>
          </>
        }
      />
    );
  }
  const p = healthProblems(st, c);
  if (!p.length || lsGet(HIDE_KEY) === getTodayKey()) return null;
  return (
    <AlertCard
      id={'hc-warn-' + where}
      className="hc-card"
      tone="warn"
      icon="warning"
      role="alert"
      title={WARN_TITLE}
      text={warnText(p)}
      actions={
        <Button
          variant="primary"
          id={'hc-fix-' + where}
          onClick={() => (p.length === 1 ? void fixHealth(p[0]) : open())}
        >
          Fix
        </Button>
      }
      onDismiss={() => setPref(HIDE_KEY, getTodayKey())}
      dismissLabel="Hide for today"
    />
  );
}
