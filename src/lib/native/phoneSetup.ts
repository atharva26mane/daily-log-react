// Phone setup (Settings > Reminders, in the app): what reminders and the AI mic need on the phone, each with a
// short reason shown before Android's own screen opens. Also the reminder times that still buzz on silent.
import { REMINDER_CHANNEL, type ScheduleItem } from '../reminders/schedule';

export { REMINDER_CHANNEL };

export type SetupKey = 'notes' | 'exact' | 'battery' | 'mic';
export interface SetupStatus {
  notes: boolean;
  exact: boolean;
  battery: boolean;
  mic: boolean;
  ringer?: 'silent' | 'vibrate' | 'normal';
  /** Level 5+: full screen alerts allowed (always true before Android 14). Missing on an older app. */
  fullScreen?: boolean;
  /** Level 5+: Do not disturb is on right now. */
  dnd?: boolean;
}
export interface SetupRow {
  key: SetupKey;
  icon: 'bell' | 'clock' | 'lightning' | 'mic';
  label: string;
  /** Why the app asks, in one short line. */
  why: string;
}

export const SETUP_ROWS: readonly SetupRow[] = [
  { key: 'notes', icon: 'bell', label: 'Notifications', why: 'So reminders and the water plan can reach you.' },
  { key: 'exact', icon: 'clock', label: 'Alarms and reminders', why: 'So a reminder rings on its minute, not late.' },
  {
    key: 'battery',
    icon: 'lightning',
    label: 'Run in the background',
    why: 'So the phone does not put the app to sleep and drop reminders.',
  },
  { key: 'mic', icon: 'mic', label: 'Microphone', why: 'Only when you talk to the AI instead of typing.' },
];

/** How many of the four are still off. The mic is optional, so it never counts as missing for reminders. */
export function setupMissing(s: SetupStatus | null): SetupKey[] {
  if (!s) return [];
  return SETUP_ROWS.map((r) => r.key).filter((k) => k !== 'mic' && !s[k]);
}

export function setupNote(s: SetupStatus | null): string {
  if (!s) return '';
  const n = setupMissing(s).length;
  const silent = s.ringer === 'silent' ? ' Your phone is on silent: reminders will still buzz.' : '';
  return (
    (n
      ? n + (n === 1 ? ' thing is' : ' things are') + ' still off, so some reminders may not come.'
      : 'All set for reminders.') + silent
  );
}

/** Reminder times that should still buzz when the phone is on silent: your own and meal reminders, still to come. */
export function buzzTimes(list: readonly ScheduleItem[], nowMs: number): number[] {
  return Array.from(
    new Set(list.filter((x) => x.channel === REMINDER_CHANNEL && x.at > nowMs).map((x) => Math.round(x.at))),
  ).sort((a, b) => a - b);
}
