// Android app only: the "App update ready" banner (old update-prompt IIFE, index.html ~10944-10971).
// 4 s after start it asks the WidgetBridge for its level; below NATIVE_NEEDED and not snoozed in the last 20 h it shows.
// On the website it never shows (the old code returned at once without window.__NATIVE).
// Install opens THIS app's release APK (APK_URL, next-latest/DailyLogNext.apk), never the old app's.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { isNative, openBrowser } from '../../lib/native/platform';
import { APK_CHECK_AFTER_MS, APK_TEXTS, apkChoice, apkLevel, showApkPrompt } from '../../lib/nativeBridge/apkPrompt';
import { WIDGET_PLUGIN } from '../../lib/nativeBridge/constants';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsSet } from '../../lib/storage/local';

let bridge: { info(): Promise<unknown> } | null = null;

async function nativeLevel(): Promise<number> {
  try {
    const has = Capacitor.isPluginAvailable(WIDGET_PLUGIN);
    if (!has) return apkLevel(null, false);
    if (!bridge) bridge = registerPlugin<{ info(): Promise<unknown> }>(WIDGET_PLUGIN);
    return apkLevel(await bridge.info(), true);
  } catch {
    return 1;
  }
}

export function ApkPrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!isNative()) return;
    let live = true;
    const t = setTimeout(async () => {
      const lv = await nativeLevel();
      if (live && showApkPrompt(isNative(), lv, lsGet(KEYS.apkSnooze), Date.now())) setShow(true);
    }, APK_CHECK_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, []);
  if (!show) return null;
  const pick = (k: 'go' | 'later') => {
    const c = apkChoice(k, Date.now());
    if (c.open) {
      const url = c.open;
      openBrowser(url).catch(() => {
        location.href = url;
      });
    }
    lsSet(KEYS.apkSnooze, c.snooze);
    setShow(false);
  };
  return (
    <div id="apk-up" className="apk-up" role="dialog" aria-label={APK_TEXTS.aria}>
      <b>{APK_TEXTS.title}</b>
      <span>{APK_TEXTS.text}</span>
      <div className="apk-btns">
        <button type="button" className="wp-btn" data-k="later" onClick={() => pick('later')}>
          {APK_TEXTS.later}
        </button>
        <button type="button" className="wp-btn solid" data-k="go" onClick={() => pick('go')}>
          {APK_TEXTS.install}
        </button>
      </div>
    </div>
  );
}
