// Snippets state and data (old index.html Snippets block ~8684-8818, ~8932-8944): loadFeed, counts, badge + strip
// (fed to the Home bell and strip through homeBus), the modal's draw with the camera eject animation, the
// updates panel. Rules come from src/lib/social/snippets.ts; the RPCs from src/lib/social/rpc.ts.
import { ui } from '../../app/ui';
import {
  bellCount,
  dayStamp,
  dueSoon,
  EJECT_ANIM_MS,
  EJECT_EVERY_MS,
  EJECT_SAFETY_MS,
  EJECT_START_MS,
  ejectPick,
  freshIds,
  snCounts,
  snSeenAt,
  snSqlMissing,
  snVisible,
  updatesPanel,
  type SnView,
  type UpSection,
} from '../../lib/social/snippets';
import { lbMyGroups, snFeed, type LbGroup, type SnItem } from '../../lib/social/rpc';
import { KEYS } from '../../lib/storage/keys';
import { store } from '../../lib/storage/store';
import { getTodayKey, keyToDate } from '../../lib/time/day';
import { todoStat, type TodoItem } from '../../lib/todos';
import { getWaterTotal } from '../../lib/water/amount';
import { homeBus } from '../today';
import { buzz, jget, loadMe, ready, sb } from '../friends/lbStore';

export interface AddState {
  img: string;
  gid: string;
  stamp: boolean;
}

export interface SnState {
  view: SnView;
  feed: SnItem[];
  groups: LbGroup[];
  gid: string;
  loaded: boolean;
  sqlMissing: boolean;
  err: string;
  add: AddState | null;
  mine: SnItem | null;
  fresh: Record<string, 1>;
  busy: boolean;
  ejected: Record<string, 1>;
  pend: Record<string, 1>;
  anim: number;
  dirty: boolean;
  sig: string;
  /** Delete armed ("Tap again to delete"). */
  delSure: boolean;
}

export const S: SnState = {
  view: 'tray',
  feed: [],
  groups: [],
  gid: 'all',
  loaded: false,
  sqlMissing: false,
  err: '',
  add: null,
  mine: null,
  fresh: {},
  busy: false,
  ejected: {},
  pend: {},
  anim: 0,
  dirty: false,
  sig: '',
  delSure: false,
};

/** What the modal shows: a copy of S taken at the last draw (the old innerHTML only changed on draw). */
export interface Snap extends SnState {
  drawn: number;
  ready: boolean;
}
export let R: Snap = { ...S, drawn: 0, ready: false };

type L = () => void;
const subs = new Set<L>();
let ver = 0;
export const snSubscribe = (f: L) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const snVersion = () => ver;
export function snEmit(): void {
  ver++;
  subs.forEach((f) => f());
}

export const isOpen = () => ui.isOpen('snippets');
export const isUpOpen = () => ui.isOpen('snippets-up');

// ---------- data ----------
export const seenAt = () => snSeenAt(jget(KEYS.snSeen));
const due = () => dueSoon(store.settings.reminders && store.settings.reminders.custom, new Date());
export function counts() {
  return snCounts(S.feed, seenAt(), due());
}

export async function loadFeed(): Promise<void> {
  const c = sb();
  if (!c || !ready()) return;
  try {
    const r = await snFeed(c);
    if (r.error) {
      const m = String(r.error.message || '');
      S.sqlMissing = snSqlMissing(m);
      S.err = S.sqlMissing ? '' : m;
    } else {
      S.sqlMissing = false;
      S.err = '';
      const nf = Array.isArray(r.data) ? r.data : [];
      freshIds(S.feed, nf, S.loaded).forEach((id) => (S.fresh[id] = 1));
      S.feed = nf;
      S.loaded = true;
    }
  } catch {
    /* ignore */
  }
  try {
    const g = await lbMyGroups(c);
    if (!g.error && Array.isArray(g.data)) S.groups = g.data;
  } catch {
    /* ignore */
  }
  paintAll();
}

/** The day printed on the border: date, litres today, to-dos done/total. */
export function stampNow(): string {
  const now = new Date();
  const today = getTodayKey(now);
  let w = 0;
  try {
    w = getWaterTotal(store.data[today] || [], store.settings);
  } catch {
    w = 0;
  }
  let t: { done: number; total: number } | null = null;
  try {
    t = todoStat((store.settings.todos || []) as TodoItem[], now);
  } catch {
    t = null;
  }
  // before 4 AM the litres and to-dos are still yesterday's, so the date is too
  return dayStamp(keyToDate(today), w, t);
}

// ---------- badges, strip ----------
function sigOf(): string {
  return (
    S.feed.map((x) => '' + x.id + x.seen + x.views + x.reacts + x.my_kind + x.my_note).join('|') +
    '#' +
    S.groups.map((g) => g.id + g.members).join(',') +
    '#' +
    S.err +
    S.sqlMissing
  );
}
export function paintAll(): void {
  badge();
  strip();
  const sg = sigOf();
  const same = sg === S.sig;
  S.sig = sg;
  if (isOpen() && !(same && S.view === 'tray')) draw();
  if (isUpOpen()) drawUp();
}
/** Bell count for the Home header (old `badge()`). */
export function badge(): void {
  homeBus.setBell(bellCount(counts(), due()));
}
/** Home strip state (old `strip()`; the strip itself is drawn by Home). */
export function strip(): void {
  homeBus.setSnippets({
    ready: ready(),
    sqlMissing: S.sqlMissing,
    groups: S.groups.length,
    loaded: S.loaded,
    unseen: counts().un,
  });
}

// ---------- the modal ----------
/** Old `draw()`. Held back while Polaroids come out of the camera. */
export function draw(): void {
  if (S.anim && S.view === 'tray') {
    S.dirty = true;
    return;
  }
  S.delSure = false;
  const r = ready();
  const tray = r && !S.sqlMissing && S.view === 'tray' && S.groups.length > 0;
  if (tray) S.pend = {};
  if (tray)
    ejectPick(snVisible(S.feed, S.gid), S.ejected, S.fresh).forEach((id) => {
      S.pend[id] = 1;
    });
  R = { ...S, pend: { ...S.pend }, drawn: R.drawn + 1, ready: r };
  if (tray) {
    S.fresh = {};
    scheduleEject();
  }
  snEmit();
}

let ejT: ReturnType<typeof setTimeout> | undefined;
let safeT: ReturnType<typeof setTimeout> | undefined;
function scheduleEject() {
  const ids = Object.keys(S.pend || {});
  S.pend = {};
  if (!ids.length) return;
  S.anim = ids.length;
  clearTimeout(ejT);
  clearTimeout(safeT);
  ejT = setTimeout(() => runEject(ids, 0), EJECT_START_MS);
  safeT = setTimeout(() => {
    S.anim = 0;
    if (S.dirty) {
      S.dirty = false;
      draw();
    }
  }, EJECT_SAFETY_MS);
}
function runEject(ids: string[], i: number) {
  if (i >= ids.length || !isOpen() || S.view !== 'tray') {
    endEject();
    return;
  }
  const card = document.querySelector<HTMLElement>('.sn-pol[data-sid="' + ids[i] + '"]');
  S.ejected[ids[i]] = 1;
  if (card)
    eject(card, () => {
      if (i === ids.length - 1) endEject();
    });
  else if (i === ids.length - 1) endEject();
  setTimeout(() => runEject(ids, i + 1), EJECT_EVERY_MS);
}
function endEject() {
  S.anim = 0;
  clearTimeout(safeT);
  if (S.dirty) {
    S.dirty = false;
    draw();
  }
}
/** The camera spits the Polaroid out: slides from the slot, pauses, then drops onto the pile. */
function eject(card: HTMLElement, done: () => void) {
  const cam = document.getElementById('sn-camera');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!cam || reduce || !card.animate) {
    card.style.opacity = '';
    done();
    return;
  }
  const cr = cam.getBoundingClientRect();
  const r = card.getBoundingClientRect();
  const sc = 0.5;
  const h = r.height;
  const slotY = cr.top + cr.height * (112 / 130);
  const cx = cr.left + cr.width / 2;
  const fx = r.left + r.width / 2;
  const fy = r.top + r.height / 2;
  const x0 = cx - fx;
  const yIn = slotY - (h * sc) / 2 - 4 - fy;
  const yOut = slotY + h * sc * 0.12 - fy;
  const tl = parseFloat(card.style.getPropertyValue('--tilt')) || 0;
  const T = (x: number, y: number, rot: number, k: number) =>
    'translate(' + x + 'px,' + y + 'px) rotate(' + rot + 'deg) scale(' + k + ')';
  card.style.opacity = '';
  const a = card.animate(
    [
      { transform: T(x0, yIn, 0, sc), offset: 0, easing: 'cubic-bezier(0.4,0,0.2,1)' },
      { transform: T(x0, yOut, 0, sc), offset: 0.4, easing: 'linear' },
      { transform: T(x0, yOut, 0, sc), offset: 0.48, easing: 'cubic-bezier(0.22,1,0.36,1)' },
      { transform: T(0, 5, tl * 1.4, 1.03), offset: 0.8, easing: 'cubic-bezier(0.3,0,0.2,1)' },
      { transform: T(0, 0, tl, 1), offset: 1 },
    ],
    { duration: EJECT_ANIM_MS, fill: 'backwards' },
  );
  cam.animate(
    [{ transform: 'translateY(0)' }, { transform: 'translateY(2px) rotate(-0.6deg)' }, { transform: 'translateY(0)' }],
    { duration: 240, easing: 'ease-out' },
  );
  const fl = document.getElementById('sn-flash');
  if (fl && fl.animate)
    fl.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.25 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
  buzz(10);
  a.onfinish = a.oncancel = () => done();
}

/** Old `openModal(view)`. */
export function openModal(view: SnView): void {
  S.view = view || 'tray';
  S.add = null;
  draw();
  loadFeed();
  loadMe().then(() => {
    if (S.view === 'groups') draw();
  });
}

// ---------- updates panel ----------
export let UP: UpSection[] = [];
/** Old `drawUp()`: what the panel shows, computed now. */
export function drawUp(): void {
  UP = updatesPanel(S.feed, seenAt(), due(), Date.now());
  snEmit();
}
