// Android app only: "App update ready" banner when the installed app is older than this page needs.
// Ports the update-prompt block (old index.html ~10944-10971).
import { NATIVE_NEEDED } from './constants';

/**
 * Download address of the newest APK. This is the OLD app's release; the new app must point at its own release
 * (NATIVE.md 7.1 suggests e.g. `next-latest` / `DailyLogNext.apk`), so the caller should pass its own URL.
 */
export const OLD_APK_URL = 'https://github.com/atharva26mane/daily-log/releases/download/app-latest/DailyLog.apk';
export const APK_SNOOZE_MS = 20 * 3600000;
export const APK_CHECK_AFTER_MS = 4000;

export const APK_TEXTS = {
  title: 'App update ready',
  text: 'New home-screen widgets need a quick install. Install it over this app; your data stays.',
  later: 'Later',
  install: 'Install',
  aria: 'App update',
} as const;

/** Level from `WidgetBridge.info()`: missing plugin, error or no level -> 1. */
export function apkLevel(info: unknown, hasPlugin: boolean): number {
  if (!hasPlugin) return 1;
  const r = info as { level?: unknown } | null | undefined;
  return +((r && r.level) as number) || 1;
}

/** Show the banner? Only on the app (`native`), below the needed level, and not snoozed in the last 20 h. */
export function showApkPrompt(native: boolean, level: number, snoozeStored: string | null, nowMs: number): boolean {
  if (!native) return false;
  if (level >= NATIVE_NEEDED) return false;
  const t = +(snoozeStored || 0) || 0;
  return !(nowMs - t < APK_SNOOZE_MS);
}

/** Both buttons snooze (store now); Install also opens the APK address. */
export function apkChoice(
  k: 'go' | 'later',
  nowMs: number,
  url: string = OLD_APK_URL,
): { open: string | null; snooze: string } {
  return { open: k === 'go' ? url : null, snooze: String(nowMs) };
}
