// Clock strings typed by the user or the AI, ported from the old index.html AI v2 part 2 block
// (~3807-3826): `BARE_PM`, `clock`, `timeNear`, `isHHMM`, `padT`, `hmMin`.
import type { HHMM } from '../time/day';

/** Fields where a bare hour (no am/pm) is pushed to the afternoon/evening. */
export type ClockField = 'bed' | 'dinner' | 'lunch' | 'wake' | 'breakfast' | string;

const BARE_PM: Record<string, (h: number) => number> = {
  bed: (h) => (h >= 1 && h <= 11 ? h + 12 : h === 12 ? 0 : h),
  dinner: (h) => (h >= 1 && h <= 11 ? h + 12 : h),
  lunch: (h) => (h >= 1 && h <= 4 ? h + 12 : h),
};

/**
 * "6:45 am", "6.45pm", "06:45", "18:30", "6h45" or a bare "6:45" (the field decides: sleep and dinner are
 * evening, lunch 1-4 is afternoon). Returns HH:MM or null.
 */
export function clock(v: unknown, field?: ClockField): HHMM | null {
  const m = /^(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?$/i.exec(String(v == null ? '' : v).trim());
  if (!m) return null;
  let h = +m[1];
  const mi = m[2] == null ? 0 : +m[2];
  const ap = m[3] ? m[3].toLowerCase() : '';
  if (mi > 59) return null;
  if (ap) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (ap === 'p' ? 12 : 0);
  } else {
    if (h > 23) return null;
    const fn = field ? BARE_PM[field] : undefined;
    if (!(/^0\d/.test(m[1]) || h >= 13 || h === 0) && fn) h = fn(h);
  }
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}

export const isHHMM = (v: unknown): v is string => typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v.trim());
export const padT = (v: unknown): string => String(v).trim().padStart(5, '0');
export const hmMin = (v: unknown): number => {
  const p = String(v).split(':');
  return +p[0] * 60 + +p[1];
};

/** A bare "8:15" for an existing entry: take the reading (am or pm) closest to the time it has now. */
export function timeNear(raw: unknown, old: unknown): HHMM | null {
  const s = String(raw).trim();
  if (/[ap]\.?\s*m/i.test(s) || /^0\d/.test(s)) return clock(s);
  const c = clock(s);
  if (!c) return null;
  const h = +c.slice(0, 2);
  if (h === 0 || h >= 13) return c;
  const a = String(h % 12).padStart(2, '0') + c.slice(2);
  const b = String((h % 12) + 12).padStart(2, '0') + c.slice(2);
  return isHHMM(old) ? (Math.abs(hmMin(a) - hmMin(old)) <= Math.abs(hmMin(b) - hmMin(old)) ? a : b) : c;
}
