// haptic(): the old kit's DS.haptic (design/components.js), for the React kit.
//   tap     light tick for any button, chip, tab
//   tick    very short, once per slider / stepper step
//   success logged, saved, goal reached
//   warn    delete, error, refused
// Does nothing when Settings > Vibration is off (daily_log_haptics_v1 = 'off'). Uses the Capacitor Haptics
// plugin when the Android app has it (it does not yet: no @capacitor/haptics in package.json), otherwise
// navigator.vibrate, otherwise nothing.
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';

export type HapticType = 'tap' | 'tick' | 'success' | 'warn';
export const HAPTIC_PATTERN: Record<HapticType, number | number[]> = {
  tap: 8,
  tick: 4,
  success: [12, 40, 18],
  warn: [30, 60, 30],
};

interface HapticsPlugin {
  selectionChanged?: () => unknown;
  impact: (o: { style: string }) => unknown;
  notification: (o: { type: string }) => unknown;
}
interface CapWindow {
  Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { Haptics?: HapticsPlugin } };
}

export function haptic(type: HapticType | string = 'tap'): boolean {
  const t: HapticType = type in HAPTIC_PATTERN ? (type as HapticType) : 'tap';
  if (lsGet(KEYS.haptics) === 'off') return false;
  try {
    const C = (window as unknown as CapWindow).Capacitor;
    const H = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Haptics;
    if (H) {
      if (t === 'tick') H.selectionChanged?.();
      else if (t === 'tap') H.impact({ style: 'LIGHT' });
      else H.notification({ type: t === 'success' ? 'SUCCESS' : 'WARNING' });
      return true;
    }
  } catch {
    /* fall through to vibrate */
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      return navigator.vibrate(HAPTIC_PATTERN[t]);
    }
  } catch {
    /* not supported */
  }
  return false;
}
