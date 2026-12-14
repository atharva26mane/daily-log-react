// Settings > Reminders > Phone setup (in the app only): notifications, exact alarms, running in the background and
// the mic, each with a short reason; a tap opens Android's own screen for that one. Rechecked when you come back.
// Also "Full screen alerts" (call-like alerts, app level 5) and "Test the silent buzz".
import { useCallback, useEffect, useState } from 'react';
import { nativeAskNotes } from '../../app/native';
import { Note, SettingsGroup, SettingsRow } from '../../components/kit';
import { toast } from '../../components/toast';
import { phoneSetup, type PhoneSetupPlugin } from '../../lib/native/plugins';
import { SETUP_ROWS, setupNote, type SetupKey, type SetupStatus } from '../../lib/native/phoneSetup';

export const BUZZ_TOAST = 'That is how a reminder buzzes when the phone is on silent.';

export function PhoneSetup({
  plugin = phoneSetup(),
  askNotes = nativeAskNotes,
}: {
  plugin?: PhoneSetupPlugin | null;
  askNotes?: () => Promise<boolean>;
}) {
  const [st, setSt] = useState<SetupStatus | null>(null);
  const refresh = useCallback(() => {
    if (plugin) plugin.status().then(setSt, () => {});
  }, [plugin]);
  useEffect(() => {
    refresh();
    const vis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [refresh]);
  if (!plugin) return null;

  const allow = async (k: SetupKey) => {
    try {
      if (k === 'notes') {
        if (!(await askNotes())) await plugin.openNotes();
      } else if (k === 'exact') await plugin.askExact();
      else if (k === 'battery') await plugin.askBattery();
      else {
        const r = await plugin.askMic();
        if (!r || !r.mic) toast('Allow the microphone for Daily Log Next in phone settings');
      }
    } catch {
      /* the screen did not open: the row stays on Allow */
    }
    refresh();
  };

  return (
    <SettingsGroup title="Phone setup">
      {SETUP_ROWS.map((r) => {
        const on = !!st && st[r.key];
        return (
          <SettingsRow
            key={r.key}
            id={'ps-' + r.key}
            icon={r.icon}
            color={on ? 'var(--good)' : 'var(--warn)'}
            label={r.label}
            sub={r.why}
            value={st ? (on ? 'On' : 'Allow') : ''}
            chevron={!!st && !on}
            onClick={() => {
              if (st && !on) void allow(r.key);
            }}
          />
        );
      })}
      {st && st.fullScreen !== undefined && (
        <SettingsRow
          id="ps-fullScreen"
          icon="bell"
          color={st.fullScreen ? 'var(--good)' : 'var(--warn)'}
          label="Full screen alerts"
          sub="So call-like alerts can show over the lock screen."
          value={st.fullScreen ? 'On' : 'Allow'}
          chevron={!st.fullScreen}
          onClick={() => {
            if (!st.fullScreen && plugin.askFullScreen) void plugin.askFullScreen().then(refresh, () => {});
          }}
        />
      )}
      <SettingsRow
        id="ps-buzz"
        icon="vibrate"
        color="var(--accent)"
        label="Test the silent buzz"
        sub="Reminders still buzz when the phone is on silent."
        value="Now"
        chevron={false}
        onClick={() => {
          plugin.testBuzz().then(
            () => toast(BUZZ_TOAST),
            () => {},
          );
        }}
      />
      <Note id="ps-note">{setupNote(st)}</Note>
    </SettingsGroup>
  );
}
