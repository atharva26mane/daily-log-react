// Thin wrappers over Capacitor so the web build works without it.
import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export async function openBrowser(url: string): Promise<void> {
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}

export async function closeBrowser(): Promise<void> {
  const { Browser } = await import('@capacitor/browser');
  await Browser.close();
}

/** Listen for deep links (com.atharva.dailylog.next://...). Returns an unsubscribe function. */
export async function onAppUrl(fn: (url: string) => void): Promise<() => void> {
  if (!isNative()) return () => {};
  const { App } = await import('@capacitor/app');
  const h = await App.addListener('appUrlOpen', (ev) => fn(ev.url));
  return () => h.remove();
}

export async function getLaunchUrl(): Promise<string | null> {
  if (!isNative()) return null;
  const { App } = await import('@capacitor/app');
  const r = await App.getLaunchUrl();
  return (r && r.url) || null;
}

/** Old share shim: navigator.share via the Capacitor Share plugin inside the app. */
export async function share(o: { title?: string; text?: string; url?: string }): Promise<void> {
  if (isNative()) {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title: o.title, text: o.text, url: o.url, dialogTitle: 'Share' });
    return;
  }
  if (navigator.share) await navigator.share(o);
}
