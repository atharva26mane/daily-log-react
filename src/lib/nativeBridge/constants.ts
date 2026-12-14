// Numbers and words the web page shares with the Android code (old android-app/native/java: WidgetUtil.LEVEL,
// ReminderCore SNOOZE_MIN/COVER_MIN/COVER_PCT, Wp2Widgets SIGNAL_TTL_MS/KINDS/OPTS). The old native-js-tests 4a-4f
// check that both sides agree; the new Java code must use the same values.
import { NATIVE_SCHEME } from '../config';

/** Plugin names (kept from the old app, see NATIVE.md 7.2). */
export const WIDGET_PLUGIN = 'WidgetBridge';
export const WP2_PLUGIN = 'Wp2Bridge';
/** New in Daily Log Next (no old app has it). */
export const SETUP_PLUGIN = 'PhoneSetup';
/** Weekly backups on the phone (PhoneBackupPlugin.java). */
export const BACKUP_PLUGIN = 'PhoneBackup';
/** SharePicturePlugin.java: the "Share today" picture to other apps and to the gallery. */
export const SHARE_PLUGIN = 'SharePicture';

/** Native level of the app this page needs (old NATIVE_NEEDED). */
export const NATIVE_NEEDED = 4;
/** What `info()` of a current app reports (WidgetUtil.LEVEL). */
export const NATIVE_LEVEL = 6;
/** Level 6+: every alert runs on the phone (Snooze and Done on all of them, one alarm, daily repeats without the app). */
export const ALL_ON_PHONE_LEVEL = 6;

export const SNOOZE_MIN = 10;
export const COVER_MIN = 15;
export const COVER_PCT = 50;
export const SIGNAL_TTL_MIN = 180;

export const SIGNAL_KINDS = ['urine', 'lips', 'sweat'] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];
/** Widget words for each signal answer (index = value). */
export const SIGNAL_OPTS: Record<SignalKind, readonly string[]> = {
  urine: ['Whitish', 'Light', 'Yellow', 'Dark yellow'],
  lips: ['Fine', 'Dry'],
  sweat: ['Little', 'Some', 'Heavy'],
};

/** Intent actions, renamed to the new package (NATIVE.md 7.2). */
export const ACTION_ADD_WATER = NATIVE_SCHEME + '.ADD_WATER';
export const ACTION_WIDGET_TICK = NATIVE_SCHEME + '.WIDGET_TICK';

/** Deep link a widget opens: `<scheme>://go/<target>` (WidgetUtil.open). */
export function widgetLink(target: string): string {
  return NATIVE_SCHEME + '://go/' + target;
}
/** Sign-in return address. */
export const AUTH_LINK = NATIVE_SCHEME + '://auth';
