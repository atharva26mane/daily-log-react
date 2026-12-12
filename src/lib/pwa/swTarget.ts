// Where a tapped web-push alert opens. Ports `targetFor` from the old sw.js.
// public/sw.js keeps its own copy (a service worker cannot import app code);
// tests/unit/pwa.test.ts checks both copies give the same answers.
//
// Unlike goFor() in src/lib/reminders/schedule.ts (the Android path), this one also knows `lb...` -> leaderboard
// and lets the payload's own `go` win, exactly like the old sw.js.

export interface PushPayload {
  title?: unknown;
  body?: unknown;
  tag?: unknown;
  go?: unknown;
}

/** The screen a push alert opens: the payload's `go`, else a guess from its tag, else '' (Home). */
export function targetFor(d: PushPayload): string {
  if (d.go) return d.go as string;
  const tag = String(d.tag || '');
  if (tag === 'water' || tag === 'bottle') return 'water';
  if (tag.startsWith('todo') || /^t\d/.test(tag)) return 'todo';
  if (/^c\d/.test(tag)) return 'reminders';
  if (tag.startsWith('lb')) return 'leaderboard';
  return '';
}

/** Cache name of public/sw.js. A new version of the worker's file list needs a new name. */
export const SW_CACHE = 'daily-log-next-v1';
