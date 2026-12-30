// Leaderboard state shared by the Friends sheet, the group invite sheet and Snippets (old `window.__lbApi`:
// S, open, loadMe, loadGroups, loadBoard, submitNow, draw). Ports the state and data parts of the old
// leaderboard block (index.html ~7816-7855, ~7935-7938, ~7995-8001). Rules come from src/lib/social.
import { cloud } from '../../app/cloud';
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import {
  boardCacheKey,
  boardError,
  cachedRows,
  LB_SUBMIT_DEBOUNCE_MS,
  LB_SUBMIT_EVERY_MS,
  LB_FIRST_LOAD_MS,
  lbWeekKey,
  MOVED_UP_BUZZ,
  movedUpToast,
  myRank,
  SIGN_IN_TO_SEE_BOARD,
  submitSig,
  weekScore,
  type LbCache,
  type WeekScore,
} from '../../lib/social/leaderboard';
import {
  lbGlobal,
  lbGroupBoard,
  lbMe,
  lbMyGroups,
  lbSubmit,
  type LbGroup,
  type LbMe,
  type LbRow,
  type RpcClient,
} from '../../lib/social/rpc';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { getWaterTotal } from '../../lib/water/amount';
import { setPrefJson } from '../../app/actions';

/** The Supabase client as the rpc wrappers want it (null before sign-in). */
export function sb(): RpcClient | null {
  return cloud.client() as unknown as RpcClient | null;
}
/** Old `ready()`: a client and an approved user. */
export function ready(): boolean {
  const u = cloud.me;
  return !!(sb() && u && u.status === 'approved');
}

export function jget<T>(k: string): T | null {
  try {
    return JSON.parse(lsGet(k) || 'null') as T | null;
  } catch {
    return null;
  }
}
export const jset = (k: string, v: unknown) => setPrefJson(k, v);

export function buzz(p: number | readonly number[]): void {
  try {
    if (navigator.vibrate) navigator.vibrate(p as number | number[]);
  } catch {
    /* ignore */
  }
}

/** Monday of this week. */
export const weekKey = () => lbWeekKey(getTodayKey());
/** Old `weekScore()` with the app's data. */
export function myWeekScore(): WeekScore {
  return weekScore(getTodayKey(), {
    data: store.data,
    todos: store.settings.todos,
    goal: store.waterTarget,
    waterTotal: (es) => getWaterTotal(es, store.settings),
  });
}

export interface LbState {
  me: LbMe;
  groups: LbGroup[];
  tab: 'global' | 'groups';
  gid: string | null;
  rows: LbRow[] | null;
  loading: boolean;
  err: string;
  form: '' | 'new' | 'join';
  edit: boolean;
  /** #lb-seg hidden (old code only set it in two branches, so it keeps its last value otherwise). */
  segHidden: boolean;
  /** Button id armed for a second tap ("Tap again"); cleared on every draw, like the old innerHTML redraw. */
  sure: string;
  /** Button id disabled while its call runs. */
  busy: string;
  /** My groups are being fetched / why that failed (empty = fine). */
  groupsLoading?: boolean;
  groupsErr?: string;
  /** lb_me for someone not known as a member: still asking, or it failed (so no join form yet). */
  meState?: '' | 'loading' | 'failed';
  /** Bumped on every draw (count-up and podium animation run again, like the old innerHTML redraw). */
  drawn: number;
}

export const S: LbState = {
  me: jget<LbMe>(KEYS.lbMe) || { member: false },
  groups: [],
  tab: 'global',
  gid: null,
  rows: null,
  loading: false,
  err: '',
  form: '',
  edit: false,
  segHidden: false,
  sure: '',
  busy: '',
  drawn: 0,
};

type L = () => void;
const subs = new Set<L>();
let version = 0;
export const lbSubscribe = (f: L) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const lbVersion = () => version;
/** Re-render without counting it as a redraw (a button changing its own label). */
export function lbEmit(): void {
  version++;
  subs.forEach((f) => f());
}
/** Old `draw()`: only while the sheet is open. */
export function draw(): void {
  if (!ui.isOpen('friends')) return;
  if (ready()) {
    if (!S.me.member) S.segHidden = true;
    else if (!S.edit) S.segHidden = false;
  }
  S.sure = '';
  S.busy = '';
  S.drawn++;
  lbEmit();
}

// ---------- data ----------
let subT: ReturnType<typeof setTimeout> | undefined;
let lastSub = '';
export function resetLastSub(): void {
  lastSub = '';
}

export function submitNow(): Promise<void> {
  const c = sb();
  if (!c || !ready() || !S.me.member) return Promise.resolve();
  const w = myWeekScore();
  const sig = submitSig(w);
  if (sig === lastSub) return Promise.resolve();
  return lbSubmit(c, w.week, w.points, w.daily, w.perfect).then(
    (r) => {
      if (!r.error) lastSub = sig;
    },
    () => {},
  );
}
/** Old `window.__lbTouch`: upload 6 s after the last change. */
export function touch(): void {
  if (!S.me.member) return;
  clearTimeout(subT);
  subT = setTimeout(submitNow, LB_SUBMIT_DEBOUNCE_MS);
}

export async function loadMe(): Promise<void> {
  const c = sb();
  if (!c || !ready()) return;
  try {
    const r = await lbMe(c);
    if (r.error) S.meState = 'failed';
    else {
      S.meState = '';
      if (r.data) {
        S.me = r.data;
        jset(KEYS.lbMe, S.me);
      }
    }
  } catch {
    S.meState = 'failed';
  }
}

export async function loadGroups(): Promise<void> {
  const c = sb();
  if (!c || !ready() || !S.me.member) {
    S.groups = [];
    return;
  }
  S.groupsErr = '';
  S.groupsLoading = true;
  lbEmit();
  try {
    const r = await lbMyGroups(c);
    if (r.error) S.groupsErr = r.error.message || 'error';
    else S.groups = r.data || [];
  } catch (e) {
    S.groupsErr = (e as Error)?.message || 'error';
  }
  S.groupsLoading = false;
  lbEmit();
  if (S.groups.length && !S.groups.some((g) => g.id === S.gid)) S.gid = S.groups[0].id;
  if (!S.groups.length) S.gid = null;
}

let boardSeq = 0;
export async function loadBoard(): Promise<void> {
  // only the newest call may show its reply
  const seq = ++boardSeq;
  const tab = S.tab;
  const gid = S.gid;
  if (!S.me.member) {
    draw();
    return;
  }
  S.err = '';
  const key = boardCacheKey(tab, gid);
  const cache = jget<LbCache>(KEYS.lbCache) || {};
  if (tab === 'groups' && !gid) {
    S.rows = null;
    S.loading = false;
    draw();
    return;
  }
  S.rows = cachedRows(cache, key, weekKey());
  S.loading = !S.rows;
  draw();
  const c = sb();
  if (!c || !ready()) {
    S.loading = false;
    S.err = SIGN_IN_TO_SEE_BOARD;
    draw();
    return;
  }
  const prev = myRank(S.rows);
  try {
    await submitNow();
    const r = tab === 'global' ? await lbGlobal(c, weekKey()) : await lbGroupBoard(c, gid as string, weekKey());
    if (seq !== boardSeq) return;
    if (r.error) throw r.error;
    S.rows = r.data || [];
    // read again: another call may have saved its board while this one waited
    jset(KEYS.lbCache, { ...(jget<LbCache>(KEYS.lbCache) || {}), [key]: { week: weekKey(), rows: S.rows } });
    const up = movedUpToast(prev, myRank(S.rows));
    if (up) {
      toast(up);
      buzz(MOVED_UP_BUZZ);
    }
  } catch (e) {
    if (seq !== boardSeq) return;
    S.err = boardError(!!S.rows, (e as { message?: string } | null)?.message);
  }
  S.loading = false;
  draw();
}

/** What the sheet is asked to show when it opens (the invite sheet opens it on a group). */
export interface FriendsArg {
  tab?: 'groups';
  gid?: string | null;
}

/** Old `open()` (and the invite's "open on this group" calls around it). Runs when the sheet opens. */
export async function onOpen(arg: FriendsArg | null): Promise<void> {
  S.tab = 'global';
  S.form = '';
  S.edit = false;
  if (arg && arg.tab === 'groups') {
    S.tab = 'groups';
    if (arg.gid) S.gid = arg.gid;
  }
  if (!S.me.member && ready()) S.meState = 'loading';
  draw();
  await loadMe();
  await loadGroups();
  if (arg && arg.tab === 'groups') {
    S.tab = 'groups';
    S.form = '';
    if (arg.gid) S.gid = arg.gid;
  }
  draw();
  if (S.me.member) loadBoard();
}

/** Open the Friends sheet (old `__lbApi.open()`). */
export function openFriends(arg?: FriendsArg): void {
  ui.open('friends', arg || true);
}

// ---------- keep my score fresh (old: renderMain wrap, visibilitychange, 2 min interval, first load at 4 s) ----------
let started = false;
export function startScoreSync(): () => void {
  if (started) return () => {};
  started = true;
  const offStore = store.subscribe(() => touch());
  const vis = () => {
    if (document.hidden) submitNow();
  };
  document.addEventListener('visibilitychange', vis);
  const every = setInterval(() => {
    if (S.me.member) submitNow();
  }, LB_SUBMIT_EVERY_MS);
  const first = setTimeout(() => {
    loadMe().then(() => {
      if (S.me.member) touch();
    });
  }, LB_FIRST_LOAD_MS);
  return () => {
    started = false;
    offStore();
    document.removeEventListener('visibilitychange', vis);
    clearInterval(every);
    clearTimeout(first);
    clearTimeout(subT);
  };
}
