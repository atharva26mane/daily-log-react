// Admin panel: list of people, approve / block / AI access. Ports `ago`, `CHIP`, `loadPeople` (sort, badge, which
// buttons), `refreshPending`, the patch rules of the click/change handlers and the admin check
// (old index.html ~6141, ~6225, ~6457-6505). The client is passed in.
import { ADMIN_EMAIL } from '../config';
import type { DbClient, DbError } from './db';

export type PersonStatus = 'pending' | 'approved' | 'blocked';

export interface Person {
  id: string;
  email: string | null;
  name: string | null;
  status: PersonStatus;
  ai_access: boolean;
  created_at: string | null;
  last_seen: string | null;
}

export const PEOPLE_COLUMNS = 'id,email,name,status,ai_access,created_at,last_seen';

/** The admin is the one fixed email (lower case compare). */
export function isAdmin(email: string | null | undefined): boolean {
  return (email || '').toLowerCase() === ADMIN_EMAIL;
}

/** "never" / "just now" / "N min ago" / "N h ago" / "N days ago". */
export function adminAgo(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return 'never';
  const s = Math.max(0, (nowMs - Date.parse(iso)) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' days ago';
}

export const STATUS_CHIP: Record<PersonStatus, string> = {
  pending: 'Waiting',
  approved: 'Approved',
  blocked: 'Blocked',
};
const RANK: Record<PersonStatus, number> = { pending: 0, approved: 1, blocked: 2 };

/** Waiting first, then approved, then blocked; inside each, most recently seen first. */
export function sortPeople(rows: readonly Person[]): Person[] {
  return rows
    .slice()
    .sort((a, b) => RANK[a.status] - RANK[b.status] || Date.parse(b.last_seen || '0') - Date.parse(a.last_seen || '0'));
}

/** Header badge: "N waiting" or "People". */
export function peopleBadge(waiting: number | null | undefined): string {
  return waiting ? waiting + ' waiting' : 'People';
}

export type AdminAction = 'approve' | 'approve-ai' | 'block' | 'ai';

export interface PersonCard {
  title: string;
  mail: string;
  chip: string;
  meta: string;
  /** Buttons for this person (none for yourself). `ai` = the AI access switch. */
  actions: AdminAction[];
  aiOn: boolean;
}

export function personCard(p: Person, myId: string, nowMs: number): PersonCard {
  const you = p.id === myId;
  let actions: AdminAction[] = [];
  if (!you) {
    if (p.status === 'pending') actions = ['approve', 'approve-ai', 'block'];
    else if (p.status === 'approved') actions = ['block', 'ai'];
    else actions = ['approve'];
  }
  return {
    title: (p.name || 'No name') + (you ? ' (you)' : ''),
    mail: p.email || '',
    chip: STATUS_CHIP[p.status],
    meta: 'Last active ' + adminAgo(p.last_seen, nowMs) + '. Joined ' + adminAgo(p.created_at, nowMs) + '.',
    actions,
    aiOn: !!p.ai_access,
  };
}

export const ACTION_LABELS: Record<Exclude<AdminAction, 'ai'>, string> = {
  approve: 'Approve',
  'approve-ai': 'Approve with AI',
  block: 'Block',
};
export const AI_SWITCH_LABEL = 'AI access';
export const PEOPLE_EMPTY = 'Nobody yet.';
export const PEOPLE_LOAD_FAILED = 'Could not load people. Try again.';

/** The profile change for a button. */
export function actionPatch(a: string): Record<string, unknown> | null {
  if (a === 'approve') return { status: 'approved' };
  if (a === 'approve-ai') return { status: 'approved', ai_access: true };
  if (a === 'block') return { status: 'blocked', ai_access: false };
  return null;
}

export function saveToast(err: DbError | null): string {
  return err ? 'Could not save' : 'Saved';
}
export function aiToggleToast(err: DbError | null, on: boolean): string {
  return err ? 'Could not save' : on ? 'AI access on' : 'AI access off';
}

// ---------- calls ----------

/** All people, sorted, plus how many wait. null = could not load. */
export async function loadPeople(db: DbClient): Promise<{ rows: Person[]; waiting: number } | null> {
  const r = await db.from('profiles').select(PEOPLE_COLUMNS);
  if (r.error) return null;
  const rows = sortPeople(Array.isArray(r.data) ? (r.data as Person[]) : []);
  return { rows, waiting: rows.filter((p) => p.status === 'pending').length };
}

/** Count of people waiting (head request). null on error. */
export async function pendingCount(db: DbClient): Promise<number | null> {
  try {
    const r = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending');
    return r.error ? null : r.count || 0;
  } catch {
    return null;
  }
}

export async function patchPerson(db: DbClient, id: string, patch: Record<string, unknown>): Promise<DbError | null> {
  const r = await db.from('profiles').update(patch).eq('id', id);
  return r.error;
}
