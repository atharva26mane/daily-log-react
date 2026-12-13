// Browser-automation hooks for the live-updates checks (tests/e2e/live-*.spec.ts). Only under navigator.webdriver,
// so people never get them. They read what the phone widgets and alarms would get, open sheets, and apply a
// cloud row the way a sync pull does.
import { cloud } from './cloud';
import { currentSchedule, currentWidgetSummary, phoneSummary } from './native';
import { WIDGET_PUSH_DEBOUNCE_MS } from '../lib/nativeBridge/widget';
import { store } from '../lib/storage/store';
import { ui } from './ui';
import type { CloudRow } from '../lib/sync/merge';

export function installTestHooks(): void {
  if (typeof navigator === 'undefined' || !navigator.webdriver) return;
  const summary = () => JSON.stringify({ w: currentWidgetSummary(0), p: phoneSummary(new Date()) });
  // what the phone widgets were last sent: like the app, after each change (same short wait), never by itself
  let sent = summary();
  let t: ReturnType<typeof setTimeout> | undefined;
  store.subscribe(() => {
    clearTimeout(t);
    t = setTimeout(() => (sent = summary()), WIDGET_PUSH_DEBOUNCE_MS);
  });
  (window as unknown as { __dl: unknown }).__dl = {
    open: (name: string, arg?: unknown) => ui.open(name, arg === undefined ? true : arg),
    close: (name: string) => ui.close(name),
    openNames: () => ui.openNames(),
    widget: summary,
    widgetSent: () => sent,
    schedule: () =>
      JSON.stringify(
        currentSchedule().map((x) => {
          const o = x as unknown as Record<string, unknown>;
          return [o.at, o.title, o.body];
        }),
      ),
    pull: (row: CloudRow) => cloud.applyRemote(row),
  };
}
