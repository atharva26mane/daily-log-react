// Supabase RPC wrappers for the leaderboard (lb_*) and snippets (sn_*). The client is passed in, so this file
// never reads globals. Argument names and shapes match the old calls exactly (index.html leaderboard block
// ~7778-8003, deep links ~8005-8103, snippets ~8661-8998) and DATA.md 2.3 / 2.4.

export interface RpcError {
  message?: string;
  code?: string;
}

export interface RpcResult<T> {
  data: T | null;
  error: RpcError | null;
}

/** The one method we need from a SupabaseClient. */
export interface RpcClient {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcError | null }>;
}

async function call<T>(c: RpcClient, fn: string, args?: Record<string, unknown>): Promise<RpcResult<T>> {
  const r = args === undefined ? await c.rpc(fn) : await c.rpc(fn, args);
  return { data: (r.data ?? null) as T | null, error: r.error ?? null };
}

// ---------- shapes ----------

export type LbMe = { member: false } | { member: true; nickname: string; anonymous: boolean; in_global: boolean };

export interface LbRow {
  rank: number;
  name: string;
  anon: boolean;
  points: number;
  daily: number[] | null;
  perfect: number;
  is_me: boolean;
}

export interface LbGroup {
  id: string;
  name: string;
  code: string;
  members: number;
}

export interface LbPeek extends LbGroup {
  inviter: string;
  joined: boolean;
  is_full: boolean;
}

export interface SnItem {
  id: string;
  group_id: string;
  group_name: string;
  sender_name: string;
  stamp: string | null;
  created_at: string;
  expires_at: string;
  mine: boolean;
  seen: boolean;
  views: number;
  reacts: number;
  last_react: string | null;
  my_kind: string | null;
  my_note: string | null;
}

export interface SnWho {
  name: string;
  viewed: boolean;
  viewed_at: string | null;
  kind: string | null;
  note: string | null;
}

// ---------- leaderboard ----------

export const lbMe = (c: RpcClient) => call<LbMe>(c, 'lb_me');
export const lbJoin = (c: RpcClient, nick: string, anon: boolean, global: boolean) =>
  call<null>(c, 'lb_join', { p_nick: nick, p_anon: anon, p_global: global });
export const lbLeave = (c: RpcClient) => call<null>(c, 'lb_leave');
export const lbSubmit = (c: RpcClient, week: string, points: number, daily: number[], perfect: number) =>
  call<null>(c, 'lb_submit', { p_week: week, p_points: points, p_daily: daily, p_perfect: perfect });
export const lbGlobal = (c: RpcClient, week: string) => call<LbRow[]>(c, 'lb_global', { p_week: week });
export const lbGroupBoard = (c: RpcClient, group: string, week: string) =>
  call<LbRow[]>(c, 'lb_group_board', { p_group: group, p_week: week });
export const lbMyGroups = (c: RpcClient) => call<LbGroup[]>(c, 'lb_my_groups');
export const lbCreateGroup = (c: RpcClient, name: string) => call<LbGroup[]>(c, 'lb_create_group', { p_name: name });
export const lbJoinGroup = (c: RpcClient, code: string) => call<LbGroup[]>(c, 'lb_join_group', { p_code: code });
export const lbLeaveGroup = (c: RpcClient, group: string) => call<null>(c, 'lb_leave_group', { p_group: group });
export const lbSetGlobal = (c: RpcClient, on: boolean) => call<null>(c, 'lb_set_global', { p_global: on });
export const lbGroupPeek = (c: RpcClient, code: string) => call<LbPeek[]>(c, 'lb_group_peek', { p_code: code });

// ---------- snippets ----------

export const snFeed = (c: RpcClient) => call<SnItem[]>(c, 'sn_feed');
export const snSend = (c: RpcClient, group: string, img: string, stamp: string) =>
  call<string>(c, 'sn_send', { p_group: group, p_img: img, p_stamp: stamp });
/** Image data URL, or null when it was already opened or is gone. */
export const snOpen = (c: RpcClient, id: string) => call<string>(c, 'sn_open', { p_id: id });
export const snReact = (c: RpcClient, id: string, kind: string, note: string) =>
  call<null>(c, 'sn_react', { p_id: id, p_kind: kind || 'none', p_note: note || '' });
export const snWho = (c: RpcClient, id: string) => call<SnWho[]>(c, 'sn_who', { p_id: id });
export const snDelete = (c: RpcClient, id: string) => call<null>(c, 'sn_delete', { p_id: id });

/** The old `msg(e)`: the error text or "Something went wrong". */
export function errMsg(e: RpcError | null | undefined): string {
  return e && e.message ? e.message : 'Something went wrong';
}

/** True when the error says the SQL function is missing ("function ... does not exist"). */
export function isMissingFn(message: string | undefined): boolean {
  return /function|does not exist/i.test(message || '');
}
