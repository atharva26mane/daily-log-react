// Snippets (Polaroids for your group): every rule of the old block that does not need the DOM.
// Ports from old index.html "Snippets" block (~8661-8998): KINDS, counts, dueSoon, left, age, tilt, dayStamp,
// the bell badge count, strip sub text, titleOf, visible, the polaroid state/texts (polHtml), the eject pick
// (drawTray `pend`), the group list texts (drawGroups), the "who saw it" rows (drawMine), photo prep numbers,
// send/open/react/delete toasts, the shake-to-develop maths (onMotion, tick), endView hints, watermark text (wmSet),
// the updates panel (ago, drawUp) and the group create/join checks.
// Water and to-do numbers for the stamp come from other areas, so they are passed in.
import type { CustomReminder } from '../storage/types';
import { getTodayKey, keyToDate } from '../time/day';
import type { SnItem, SnWho, LbGroup, RpcError } from './rpc';

export const SN_KINDS = { proud: 'Proud of you', same: 'Same here', join: 'Join me', drink: 'Drink up' } as const;
export type SnKind = keyof typeof SN_KINDS;
export const SN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

export const SN_FEED_RELOAD_MS = 60000;
export const SN_BADGE_MS = 30000;
export const SN_BOOT_TRIES = 40;
export const SN_BOOT_EVERY_MS = 1500;
export const SN_NOTE_MAX = 24;
export const SN_DELETE_SURE_MS = 3000;

/** The feed error looks like "the SQL was never run". */
export function snSqlMissing(message: string | null | undefined): boolean {
  return /sn_feed|schema cache|does not exist|Could not find/i.test(String(message || ''));
}

/** After a feed load: new ids (only when the feed had loaded before) get the eject animation. */
export function freshIds(oldFeed: readonly SnItem[], newFeed: readonly SnItem[], wasLoaded: boolean): string[] {
  if (!wasLoaded) return [];
  const old: Record<string, 1> = {};
  oldFeed.forEach((x) => (old[x.id] = 1));
  return newFeed.filter((x) => !old[x.id]).map((x) => x.id);
}

export interface DueSoon {
  label: string;
  time: string;
  mins: number;
  soon: boolean;
}

/** Custom reminders still to come today (by the clock), nearest first. The weekday is the 4 AM day's. */
export function dueSoon(reminders: readonly CustomReminder[] | undefined, now: Date): DueSoon[] {
  const out: DueSoon[] = [];
  (reminders || []).forEach((x) => {
    if (x.on === false) return;
    const p = String(x.time || '0:0').split(':');
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), +p[0] || 0, +p[1] || 0, 0);
    if (d <= now) return;
    if (x.days && x.days.length && x.days.indexOf(keyToDate(getTodayKey(d)).getDay()) < 0) return;
    const mins = Math.round((d.getTime() - now.getTime()) / 60000);
    out.push({ label: x.label || 'Reminder', time: x.time, mins, soon: mins <= 60 });
  });
  out.sort((a, b) => a.mins - b.mins);
  return out;
}

export interface SnCounts {
  /** Unseen snippets from friends. */
  un: number;
  /** My snippets with a stamp newer than when I last opened the updates panel. */
  re: number;
  /** Reminders still to come today. */
  rem: number;
}

export function snCounts(feed: readonly SnItem[], seenAt: number, rem: readonly DueSoon[]): SnCounts {
  const un = feed.filter((x) => !x.mine && !x.seen).length;
  const re = feed.filter((x) => x.mine && x.last_react && new Date(x.last_react).getTime() > seenAt).length;
  return { un, re, rem: rem.length };
}

/** Stored "seen at" value (`daily_log_sn_seen_v1`): a number, else 0. */
export function snSeenAt(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

/**
 * Bell badge number: unseen + new stamps + reminders within the hour.
 * OLD-BUG: the old `badge()` first computed `un + re + min(rem, 1)` and then overwrote it with this; only the
 * second value was ever used, which is what this returns.
 */
export function bellCount(c: SnCounts, rem: readonly DueSoon[]): number {
  return c.un + c.re + rem.filter((x) => x.soon).length;
}

/** "gone" / "N min left" / "N h left". */
export function snLeft(x: Pick<SnItem, 'expires_at'>, nowMs: number): string {
  const ms = new Date(x.expires_at).getTime() - nowMs;
  if (ms <= 0) return 'gone';
  const m = Math.round(ms / 60000);
  return m < 60 ? m + ' min left' : Math.round(m / 60) + ' h left';
}

/** 0..1, how far the snippet is through its 24 hours (fades the Polaroid). */
export function snAge(x: Pick<SnItem, 'created_at' | 'expires_at'>, nowMs: number): number {
  const a = new Date(x.created_at).getTime();
  const b = new Date(x.expires_at).getTime();
  return Math.max(0, Math.min(1, (nowMs - a) / (b - a)));
}

/** A stable tilt in degrees (-2.8 .. 2.8) from the id. */
export function snTilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return ((h % 9) - 4) * 0.7;
}

/** The "print my day on the border" stamp: "12 DEC · 1.5 L · 2/5". */
export function dayStamp(now: Date, waterMl: number, todo: { done: number; total: number } | null): string {
  let s = now.getDate() + ' ' + SN_MON[now.getMonth()];
  if (waterMl > 0) s += ' · ' + (Math.round(waterMl / 100) / 10).toString().replace(/\.0$/, '') + ' L';
  if (todo && todo.total) s += ' · ' + todo.done + '/' + todo.total;
  return s;
}

export interface StripState {
  viewingPastDay: boolean;
  ready: boolean;
  sqlMissing: boolean;
  groups: number;
  loaded: boolean;
  unseen: number;
}

/** The home "Snippets" row: hidden on past days, else its sub line and dot. */
export function stripView(s: StripState): { hidden: true } | { hidden: false; sub: string; dot: number } {
  if (s.viewingPastDay) return { hidden: true };
  const un = s.unseen;
  let sub: string;
  if (!s.ready) sub = 'Sign in to share moments';
  else if (s.sqlMissing) sub = 'One setup step is needed';
  else if (!s.groups && s.loaded) sub = 'Make a group, then share a moment';
  else if (un) sub = un === 1 ? '1 new from your friends' : un + ' new from your friends';
  else sub = 'Share a moment with your group';
  return { hidden: false, sub, dot: un };
}

export type SnView = 'tray' | 'add' | 'groups' | 'mine';
export const SN_TITLES: Record<SnView, string> = {
  tray: 'Snippets',
  add: 'New snippet',
  groups: 'Groups',
  mine: 'Your snippet',
};
export function snTitle(v: string): string {
  return (SN_TITLES as Record<string, string>)[v] || 'Snippets';
}

export const SN_SIGN_IN = {
  title: 'Sign in first',
  text: 'Snippets are shared with friends in your group, so you need to be signed in.',
} as const;
export const SN_SETUP = {
  title: 'One setup step left',
  text: 'The admin needs to run snippets.sql once in Supabase. After that Snippets work for everyone.',
} as const;
export const SN_NO_GROUP = {
  title: 'Snippets go to a group',
  text: 'Make a small group with your friends. Everyone in it sees what you share, one time, for 24 hours.',
  button: 'Pick a group',
} as const;
export const SN_EMPTY_TABLE = {
  title: 'Nothing on the table',
  text: 'Be the first. Take a photo of your day and send it.',
} as const;
export const SN_TRAY_NOTE =
  'Tap a Polaroid, then shake your phone to develop it. Once you close it, it is gone for you.';
export const SN_ADD_NOTE = 'Friends in the group see it one time. It disappears after 24 hours.';
export const SN_GROUPS_NOTE = 'These are the same groups as your leaderboard.';
export const SN_PICK_NICK = {
  title: 'Pick a nickname first',
  text: 'Friends see it on your Polaroids. It is the same nickname as the leaderboard.',
  button: 'Choose nickname',
} as const;
export const SN_UP_EMPTY = {
  title: 'All caught up',
  text: "New snippets, stamps from friends and today's reminders show up here.",
} as const;

/** Snippets in the chosen group chip ('all' = every group). */
export function snVisible(feed: readonly SnItem[], gid: string): SnItem[] {
  return feed.filter((x) => gid === 'all' || x.group_id === gid);
}

export interface Polaroid {
  state: 'st-mine' | 'st-seen' | 'st-new';
  icon: 'cam' | 'eye' | 'drop';
  label: string;
  tape: boolean;
  who: string;
  sub: string;
  tilt: number;
  age: string;
  stamp: string | null;
}

/** What one Polaroid on the table shows. */
export function polaroid(x: SnItem, nowMs: number): Polaroid {
  const state = x.mine ? 'st-mine' : x.seen ? 'st-seen' : 'st-new';
  const label = x.mine ? (x.views ? 'Seen by ' + x.views : 'Not seen yet') : x.seen ? 'Opened' : 'Shake to develop';
  return {
    state,
    icon: x.mine ? 'cam' : x.seen ? 'eye' : 'drop',
    label,
    tape: !x.mine && !x.seen,
    who: x.mine ? 'You' : x.sender_name,
    sub: x.group_name + ' · ' + snLeft(x, nowMs),
    tilt: snTilt(x.id),
    age: snAge(x, nowMs).toFixed(2),
    stamp: x.stamp ? x.stamp : null,
  };
}

/** Which Polaroids pop out of the camera: first 3 not yet ejected that are unseen or newly arrived. */
export function ejectPick(
  list: readonly SnItem[],
  ejected: Record<string, unknown>,
  fresh: Record<string, unknown>,
): string[] {
  return list
    .filter((x) => !ejected[x.id] && ((!x.mine && !x.seen) || fresh[x.id]))
    .slice(0, 3)
    .map((x) => x.id);
}
export const EJECT_START_MS = 480;
export const EJECT_EVERY_MS = 440;
export const EJECT_ANIM_MS = 950;
export const EJECT_SAFETY_MS = 5000;

/** Group row: "3 people · code ABC123". */
export function groupLine(g: Pick<LbGroup, 'members' | 'code'>): string {
  return g.members + (g.members === 1 ? ' person' : ' people') + ' · code ' + g.code;
}

/** The send screen keeps the last group used, else the first group. */
export function pickSendGroup(lastGroup: unknown, groups: readonly Pick<LbGroup, 'id'>[]): string {
  const last = typeof lastGroup === 'string' ? lastGroup : '';
  if (groups.some((g) => g.id === last)) return last;
  return groups[0] ? groups[0].id : '';
}

/** "Who saw it" rows under my own snippet. */
export function whoRows(
  rows: readonly SnWho[] | null,
): { name: string; kind: string | null; note: string | null; status: string | null }[] | string {
  const list = (rows || []).map((r) => ({
    name: r.name,
    kind: r.kind && (SN_KINDS as Record<string, string>)[r.kind] ? (SN_KINDS as Record<string, string>)[r.kind] : null,
    note: r.note ? r.note : null,
    status: !r.kind && !r.note ? (r.viewed ? 'Saw it' : 'Not yet') : null,
  }));
  return list.length ? list : 'Nobody else is in this group yet.';
}

// ---------- photo prep (numbers only; the canvas work is UI) ----------

export const PHOTO_MAX = 720;
export const PHOTO_Q0 = 0.72;
export const PHOTO_Q_STEP = 0.08;
export const PHOTO_Q_MIN = 0.35;
export const PHOTO_MAX_CHARS = 200000;

/** Centre square crop and output size. */
export function photoCrop(w: number, h: number): { s: number; sx: number; sy: number; size: number } {
  const s = Math.min(w, h);
  return { s, sx: (w - s) / 2, sy: (h - s) / 2, size: Math.min(PHOTO_MAX, s) };
}

/** Lower the JPEG quality until the data URL fits (encode is injected). */
export function fitJpeg(encode: (q: number) => string): string {
  let q = PHOTO_Q0;
  let out = encode(q);
  while (out.length > PHOTO_MAX_CHARS && q > PHOTO_Q_MIN) {
    q -= PHOTO_Q_STEP;
    out = encode(q);
  }
  return out;
}
export const PHOTO_READ_FAILED = 'Could not read that photo';

// ---------- toasts ----------

/** Toast after `sn_send`. */
export function sendToast(r: { error: RpcError | null } | 'offline'): string {
  if (r === 'offline') return 'Could not send. Check your connection';
  if (r.error)
    return String(r.error.message || 'Could not send')
      .replace(/^.*?:\s*/, '')
      .slice(0, 80);
  return 'Sent. It disappears in 24 hours';
}
export const SN_SEND_BUZZ = 20;
export const SN_SENDING = 'Sending...';
export const SN_SEND = 'Send to group';

export type OpenCheck = { ok: true } | { ok: false; toast: string; reload: boolean };

/** Before opening a friend's snippet. */
export function canOpen(x: Pick<SnItem, 'seen' | 'expires_at'>, nowMs: number): OpenCheck {
  if (x.seen) return { ok: false, toast: 'You already opened this one. Snippets open once', reload: false };
  if (new Date(x.expires_at).getTime() <= nowMs) return { ok: false, toast: 'That snippet is gone', reload: true };
  return { ok: true };
}

/** After `sn_open`: null = it opened. */
export function openFailToast(r: { data: unknown; error: unknown }): string | null {
  if (r.error) return 'Could not open. Check your connection';
  if (!r.data) return 'That one was already opened or is gone';
  return null;
}

export const REACT_FAILED = 'Could not send that';
export const REACT_BUZZ = 12;
export function noteToast(note: string): string {
  return note ? 'Stuck on the border' : 'Cleared';
}
export const SN_DELETE_SURE = 'Tap again to delete';
export const SN_DELETE = 'Delete snippet';
export const SN_DELETED = 'Snippet deleted';

/** New group / join by code checks (Snippets groups screen). null = ok. */
export function checkNewGroup(name: string): string | null {
  return name.trim().length < 2 ? 'Give the group a name' : null;
}
export function checkJoinCode(code: string): string | null {
  return code.trim().length < 4 ? 'Type the 6 letter code' : null;
}
export const GROUP_CREATED = 'Group created. Tap Invite to share it';
export const GROUP_JOINED = 'Joined the group';
export function rpcErrorToast(e: RpcError): string {
  return String(e.message).slice(0, 80);
}

// ---------- the viewer: shake to develop ----------

export const VIEW_TOTAL_MS = 60000;
export const NO_SENSOR_AFTER_MS = 2200;
export const DEVELOPED_BUZZ: readonly number[] = [15, 30, 15];

export interface DevState {
  /** Developed 0..1. */
  p: number;
  /** Shake energy. */
  e: number;
  lx: number | null;
  ly: number | null;
  lz: number | null;
}

/** One devicemotion reading (accelerationIncludingGravity). */
export function onMotion(v: DevState, a: { x: number; y: number; z: number }): DevState {
  let e = v.e;
  if (v.lx !== null && v.ly !== null && v.lz !== null) {
    const d = Math.abs(a.x - v.lx) + Math.abs(a.y - v.ly) + Math.abs(a.z - v.lz);
    e = e * 0.6 + d * 0.4;
  }
  return { p: v.p, e, lx: a.x, ly: a.y, lz: a.z };
}

/** One animation frame. `dtMs` = time since the last frame; `hold` = the hold button is pressed. */
export function devTick(v: DevState, dtMs: number, hold: boolean): DevState {
  const dt = Math.min(0.1, dtMs / 1000 || 0.016);
  const e = v.e * Math.max(0, 1 - dt * 2.5);
  let push = Math.max(0, e - 2.5) / 7;
  if (hold) push = Math.max(push, 0.85);
  const p = push > 0.05 ? Math.min(1, v.p + push * dt * 1.7) : v.p;
  return { p, e, lx: v.lx, ly: v.ly, lz: v.lz };
}

export const isDeveloped = (p: number) => p >= 0.98;

/** Look of the photo while it develops. */
export function devLook(
  p: number,
  sinceOpenMs: number,
): { opacity: string; filter: string; haze: string; mark: string; sep: string } {
  return {
    opacity: String(p),
    filter: 'blur(' + ((1 - p) * 14).toFixed(1) + 'px) saturate(' + (0.5 + p * 0.5).toFixed(2) + ')',
    haze: String(Math.max(0, 1 - p * 1.1)),
    mark: String(Math.min(1, p * 1.2)),
    sep: Math.min(0.55, (sinceOpenMs / VIEW_TOTAL_MS) * 0.55).toFixed(3),
  };
}

export const VIEW_HINTS = {
  opening: 'Opening...',
  developing: 'Developing...',
  shake: 'Shake your phone to develop it. Then it stays until you close it.',
  developed: 'Developed. It stays here until you close it.',
  noSensor: 'No shake sensor found. Press and hold the button below.',
  gone: 'This snippet is gone for you',
} as const;

/** Hint after the viewer closes. */
export function endHint(why: 'hidden' | 'time' | 'x'): string {
  return why === 'hidden'
    ? 'You left the app, so it closed. You can still stick a note on it.'
    : why === 'time'
      ? 'Time is up. You can still stick a note on it.'
      : 'Closed. You can still stick a note on it.';
}

/** Watermark text over the photo: first word of nickname / name / email + HH:MM. */
export function watermark(nickname: string | null, name: string | null, email: string | null, now: Date): string {
  const nm =
    String(nickname || name || email || 'viewer')
      .split(' ')[0]
      .replace(/[^\wऀ-ॿ.-]/g, '')
      .slice(0, 14) || 'viewer';
  const hh = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
  return nm + ' ' + hh;
}

// ---------- updates panel ----------

export function snAgo(t: string, nowMs: number): string {
  const m = Math.max(1, Math.round((nowMs - new Date(t).getTime()) / 60000));
  return m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
}

/** "in 40 min" / "in 2 h" / "in 2 h 5 m". */
export function inMins(mins: number): string {
  return mins < 60
    ? 'in ' + mins + ' min'
    : 'in ' + Math.floor(mins / 60) + ' h' + (mins % 60 ? ' ' + (mins % 60) + ' m' : '');
}

export interface UpRow {
  kind: 'open' | 'mine' | 'rem';
  id: string | null;
  isNew: boolean;
  text: string;
  small: string;
}
export interface UpSection {
  head: string;
  rows: UpRow[];
}

/** The updates (bell) panel. Empty list = "All caught up". */
export function updatesPanel(
  feed: readonly SnItem[],
  seenAt: number,
  rem: readonly DueSoon[],
  nowMs: number,
): UpSection[] {
  const out: UpSection[] = [];
  const news = feed.filter((x) => !x.mine && !x.seen);
  const reacts = feed.filter((x) => x.mine && x.reacts > 0);
  const r5 = rem.slice(0, 5);
  if (news.length)
    out.push({
      head: 'New snippets',
      rows: news.map((x) => ({
        kind: 'open',
        id: x.id,
        isNew: true,
        text: x.sender_name + ' shared a snippet',
        small: x.group_name + ' · ' + snLeft(x, nowMs),
      })),
    });
  if (reacts.length)
    out.push({
      head: 'On your snippets',
      rows: reacts.map((x) => ({
        kind: 'mine',
        id: x.id,
        isNew: !!(x.last_react && new Date(x.last_react).getTime() > seenAt),
        text: x.reacts + (x.reacts === 1 ? ' friend stamped' : ' friends stamped') + ' your snippet',
        small: (x.last_react ? snAgo(x.last_react, nowMs) : '') + ' · tap to see',
      })),
    });
  if (r5.length)
    out.push({
      head: 'Reminders today',
      rows: r5.map((x) => ({
        kind: 'rem',
        id: null,
        isNew: x.soon,
        text: x.label,
        small: x.time + ' · ' + inMins(x.mins),
      })),
    });
  return out;
}
