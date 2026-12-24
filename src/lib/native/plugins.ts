// The app's own Android plugins (android-shell/native/java: WidgetBridgePlugin, Wp2BridgePlugin), registered once.
// Old page: window.Capacitor.Plugins.WidgetBridge / .Wp2Bridge, only when window.__NATIVE.
// Both getters return null on the website and on an app that does not have the plugin, so callers never call it there.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { BACKUP_PLUGIN, SETUP_PLUGIN, SHARE_PLUGIN, WIDGET_PLUGIN, WP2_PLUGIN } from '../nativeBridge/constants';
import type { BackupInfo } from '../backup/weekly';
import type { SetupStatus } from './phoneSetup';
import { isNative } from './platform';

/** WidgetBridgePlugin.java */
export interface WidgetBridgePlugin {
  /** Save the widget summary (JSON) and redraw the classic widgets. */
  update(o: { json: string }): Promise<void>;
  /** Water tapped on widgets while the app was closed; cleared once read. `list` = JSON [[ms, ml], ...]. */
  takePending(): Promise<{ ml?: number; list?: string }>;
  /** `{level}`: what this app's native side can do (WidgetUtil.LEVEL). */
  info(): Promise<{ level?: number }>;
  /** Block screenshots and screen recording (FLAG_SECURE) while on. */
  secure(o: { on: boolean }): Promise<void>;
}

/** Wp2BridgePlugin.java (app level 4+). */
export interface Wp2BridgePlugin {
  info(): Promise<{ level?: number; snoozeMin?: number }>;
  /**
   * Plan reminders JSON [{id, at, end, ml, title, body}]; replaces the list, snoozes stay.
   * Level 6+: `live` = JSON [src, ...] of every reminder that exists; snoozes of others are dropped.
   */
  /** `off`: alerts were turned off here, snoozed ones go too. */
  setReminders(o: { json: string; live?: string; off?: boolean }): Promise<void>;
  /** Plan summary JSON for the plan widgets and the reminder "covered" check. */
  update(o: { json: string }): Promise<void>;
  /** Body-signal answers tapped on the Signals widget; cleared once read. `list` = JSON [[ms, kind, v], ...]. */
  takeSignals(): Promise<{ list?: string }>;
  /** Level 5+: bathroom visits tapped on the Urine widget; cleared once read. `list` = JSON [[ms, level], ...]. */
  takeVisits?(): Promise<{ list?: string }>;
}

/** PhoneSetupPlugin.java: what is allowed on the phone, Android's screens to allow the rest, and buzz on silent. */
export interface PhoneSetupPlugin {
  status(): Promise<SetupStatus>;
  askBattery(): Promise<void>;
  askExact(): Promise<void>;
  openNotes(): Promise<void>;
  askMic(): Promise<{ mic?: boolean }>;
  /** Reminder times (JSON [ms, ...]) that still buzz when the phone is on silent; replaces the list. */
  setBuzz(o: { json: string }): Promise<void>;
  testBuzz(): Promise<void>;
  /** Level 5+: Android's "Full screen alerts" switch for this app (Android 14+). */
  askFullScreen?(): Promise<void>;
  /** Level 5+: one call-like alert now, with the chosen length (seconds, 0 = until tapped). */
  testCall?(o: { secs: number }): Promise<void>;
  /** Level 6+: battery fix (Android's question, else App info > Battery). */
  openBattery?(): Promise<void>;
  /** Level 6+: one notification category's settings. */
  openChannel?(o: { id: string }): Promise<void>;
}

/** PhoneBackupPlugin.java: weekly backup files in Downloads/Daily Log Next (names daily-log-weekly-*.json only). */
export interface PhoneBackupPlugin {
  save(o: { name: string; text: string }): Promise<void>;
  list(): Promise<{ files?: BackupInfo[] }>;
  read(o: { name: string }): Promise<{ text?: string }>;
  remove(o: { name: string }): Promise<void>;
}

/** SharePicturePlugin.java: names daily-log-today-*.png only; base64 is the PNG (a data: URL is fine). */
export interface SharePicturePlugin {
  /** Android's share sheet with the picture (WhatsApp, Instagram story, ...). */
  share(o: { name: string; base64: string; title?: string; text?: string }): Promise<void>;
  /** Into the gallery, Pictures/Daily Log Next. */
  save(o: { name: string; base64: string }): Promise<{ uri?: string }>;
}

let wb: WidgetBridgePlugin | null = null;
let sp: SharePicturePlugin | null = null;
let pb: PhoneBackupPlugin | null = null;
let ps: PhoneSetupPlugin | null = null;
let wp: Wp2BridgePlugin | null = null;

function available(name: string): boolean {
  try {
    return isNative() && Capacitor.isPluginAvailable(name);
  } catch {
    return false;
  }
}

/** The WidgetBridge plugin, or null (website, or an app without it). */
export function widgetBridge(): WidgetBridgePlugin | null {
  if (!available(WIDGET_PLUGIN)) return null;
  if (!wb) wb = registerPlugin<WidgetBridgePlugin>(WIDGET_PLUGIN);
  return wb;
}

/** The Wp2Bridge plugin, or null (website, or an app older than level 4). */
export function wp2Bridge(): Wp2BridgePlugin | null {
  if (!available(WP2_PLUGIN)) return null;
  if (!wp) wp = registerPlugin<Wp2BridgePlugin>(WP2_PLUGIN);
  return wp;
}

/** The PhoneSetup plugin, or null (website, or an app built before it). */
export function phoneSetup(): PhoneSetupPlugin | null {
  if (!available(SETUP_PLUGIN)) return null;
  if (!ps) ps = registerPlugin<PhoneSetupPlugin>(SETUP_PLUGIN);
  return ps;
}

/** The PhoneBackup plugin, or null (website, or an app built before it). */
export function phoneBackup(): PhoneBackupPlugin | null {
  if (!available(BACKUP_PLUGIN)) return null;
  if (!pb) pb = registerPlugin<PhoneBackupPlugin>(BACKUP_PLUGIN);
  return pb;
}

/** The SharePicture plugin, or null (website, or an app built before it). */
export function sharePicturePlugin(): SharePicturePlugin | null {
  if (!available(SHARE_PLUGIN)) return null;
  if (!sp) sp = registerPlugin<SharePicturePlugin>(SHARE_PLUGIN);
  return sp;
}
