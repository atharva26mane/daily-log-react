// Daily Log as "the phone" of the watch link: what is sent comes from the app's own data, and a tap on the watch runs
// the same rules as a tap on the phone. A log is confirmed only after it is saved. Nothing here talks to a server.
import { addQuickWater } from '../../app/quickWater';
import { currentSchedule } from '../../app/native';
import { removeEntry } from '../../lib/entries/entries';
import { reminderStyle } from '../../lib/reminders/alerts';
import { worldOf } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsJson } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { CustomReminder } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import type { TodoItem } from '../../lib/todos/todos';
import { getWaterTotal, dayEntries } from '../../lib/water/amount';
import { addSignals, freshSig, ROWS } from '../../lib/waterPlan/v2/ui';
import { toggleTodo } from '../../lib/todos/todos';
import { readTodos, writeTodos } from '../todos/model';
import { Phone } from '../../lib/watch/engine';
import { T, type LogBody, type Msg, type Rem, type Todo } from '../../lib/watch/link';

/** What the phone must remember between app starts. */
export interface WatchState {
  /** highest watch log applied and saved */
  applied: number;
  /** watch water log number -> the diary entry it made (for undo) */
  water: Record<string, { key: string; id: string }>;
  /** to-do / reminder text ids -> the small numbers the watch knows them by */
  nums: Record<string, number>;
  /** when each value last changed (Unix seconds), by "t<n>" / "r<n>" */
  seen: Record<string, { v: number; at: number }>;
  /** what was said about a reminder today: state 2 done, 3 snoozed, 4 rejected */
  rems: Record<string, { day: string; state: number }>;
}
const fresh = (): WatchState => ({ applied: 0, water: {}, nums: {}, seen: {}, rems: {} });
export const readWatch = (): WatchState => ({ ...fresh(), ...lsJson<Partial<WatchState>>(KEYS.watch, {}) });
const saveWatch = (s: WatchState): boolean => store.setLocal(KEYS.watch, JSON.stringify(s), { quiet: true });

const sec = (ms: number) => Math.floor(ms / 1000);
const minutes = (hhmm: unknown): number => {
  const m = /^(\d{1,2}):(\d\d)/.exec(String(hhmm || ''));
  return m ? (+m[1] % 24) * 60 + +m[2] : -1;
};
const THEME: Record<string, number> = { forest: 0, volcano: 1, himalaya: 2, ocean: 2, monsoon: 0 };
const WAIT_FOR_OLDEST_MS = 6000;

export class DailyPhone extends Phone {
  private state = readWatch();
  private sent = '';
  private lookAt = 0;
  private waitingSince = -1;

  constructor(mtu: number, session: number) {
    super(mtu, session);
    this.applied = this.state.applied;
  }

  private num(id: string): number {
    let n = this.state.nums[id];
    if (!n) {
      n = Math.max(0, ...Object.values(this.state.nums)) + 1;
      this.state.nums[id] = n;
    }
    return n;
  }
  private idOfNum(n: number, prefix: string): string | null {
    const hit = Object.entries(this.state.nums).find(([k, v]) => v === n && k.startsWith(prefix));
    return hit ? hit[0].slice(prefix.length) : null;
  }
  /** When this value was first seen (the newer change wins between phone and watch). */
  private changedAt(key: string, v: number): number {
    const s = this.state.seen[key];
    if (s && s.v === v) return s.at;
    const at = this.epoch();
    this.state.seen[key] = { v, at };
    return at;
  }
  override epoch(): number {
    return sec(Date.now());
  }

  private todoList(): Todo[] {
    const today = getTodayKey(new Date());
    return (readTodos().todos as TodoItem[])
      .filter((t) => t.due <= today && (!t.done || (!!t.doneAt && getTodayKey(new Date(t.doneAt)) === today)))
      .slice(0, 64)
      .map((t) => {
        const id = this.num('t:' + t.id);
        const done = t.done ? 1 : 0;
        return { id, due: minutes(t.time), done, mtime: this.changedAt('t' + id, done), name: t.text };
      })
      .sort((a, b) => a.id - b.id);
  }

  private remList(): Rem[] {
    const now = new Date();
    const today = getTodayKey(now);
    const weekday = new Date(today + 'T12:00:00').getDay();
    return ((store.settings.reminders || []) as CustomReminder[])
      .filter((r) => r.on && (!r.days?.length || r.days.includes(weekday)))
      .slice(0, 32)
      .map((r) => {
        const id = this.num('r:' + r.id);
        const said = this.state.rems[id];
        const state = said && said.day === today ? said.state : 0;
        return {
          id,
          due: minutes(r.time),
          mode: reminderStyle(store.settings, r) === 'call' ? 0 : 1,
          snooze: 10,
          state,
          mtime: this.changedAt('r' + id, state * 10000 + minutes(r.time)),
          name: r.label,
        };
      })
      .sort((a, b) => a.id - b.id);
  }

  private nextSip(): { min: number; ml: number } {
    const now = Date.now();
    for (const x of currentSchedule(new Date(now))) {
      const ml = /(\d+)\s*ml/i.exec(x.title + ' ' + x.body);
      if (!ml || x.at <= now || getTodayKey(new Date(x.at)) !== getTodayKey(new Date(now))) continue;
      const d = new Date(x.at);
      return { min: d.getHours() * 60 + d.getMinutes(), ml: +ml[1] };
    }
    return { min: -1, ml: 0 };
  }

  protected override snapshot(kind: number): Msg {
    const ver = this.ver[kind];
    const now = new Date();
    if (kind === T.WATER) {
      const next = this.nextSip();
      const total = Math.round(getWaterTotal(dayEntries(store.data, getTodayKey(now))));
      return {
        t: 'WATER',
        ver,
        upto: this.applied,
        total,
        goal: store.waterTarget,
        nextMin: next.min,
        nextMl: next.ml,
      };
    }
    if (kind === T.TODOS) return { t: 'TODOS', ver, items: this.todoList() };
    if (kind === T.REMS) return { t: 'REMS', ver, items: this.remList() };
    if (kind === T.BODY) {
      const f = freshSig(store.settings, now.getTime());
      return {
        t: 'BODY',
        ver,
        sigs: ROWS.map(([k]) => {
          const s = f[k];
          return s ? { level: s.v, at: sec(s.at) } : { level: 255, at: 0 };
        }),
      };
    }
    return {
      t: 'CLOCK',
      ver,
      now: this.epoch(),
      tz: -now.getTimezoneOffset(),
      theme: THEME[worldOf(lsGet(KEYS.theme))] ?? 0,
    };
  }

  /** Something may have changed in the app: send again only what really differs. */
  refresh(): void {
    const parts = [T.WATER, T.TODOS, T.REMS, T.BODY, T.CLOCK].map((k) => {
      const m = this.snapshot(k) as unknown as Record<string, unknown>;
      return JSON.stringify({ ...m, ver: 0, now: 0 });
    });
    const before: string[] = this.sent ? (JSON.parse(this.sent) as string[]) : [];
    [T.WATER, T.TODOS, T.REMS, T.BODY, T.CLOCK].forEach((k, i) => {
      if (before[i] !== parts[i]) this.bump(k);
    });
    this.sent = JSON.stringify(parts);
    saveWatch(this.state);
  }

  override tick(nowMs: number): void {
    // a new install: take the oldest log the watch still holds as the next one
    if (!this.applied && this.buffer.size) {
      if (this.waitingSince < 0) this.waitingSince = nowMs;
      else if (nowMs - this.waitingSince >= WAIT_FOR_OLDEST_MS) {
        this.applied = Math.min(...this.buffer.keys()) - 1;
        this.drain();
        this.bump(T.WATER);
      }
    }
    if (nowMs - this.lookAt >= 1000) {
      this.lookAt = nowMs;
      this.refresh();
    }
    super.tick(nowMs);
  }

  override handle(m: Msg): void {
    if (m.t === 'LOG' && !this.state.applied && m.id > 1 && this.applied === 0) {
      this.buffer.set(m.id, m);
      return;
    }
    super.handle(m);
  }

  /** One watch log into Daily Log. True = saved (or nothing to do); false = not saved, so it is not confirmed. */
  protected override applyLog(m: { id: number; at: number; log: LogBody }): boolean {
    try {
      if (!this.put(m.id, m.at * 1000, m.log)) return false;
    } catch {
      return false;
    }
    this.state.applied = m.id;
    return saveWatch(this.state);
  }

  private put(logId: number, atMs: number, l: LogBody): boolean {
    const saved = (key: string, text: string) => !!lsGet(key)?.includes(text);
    if (l.k === 'WATER') {
      const at = new Date(atMs);
      const key = getTodayKey(at);
      const id = 'watch-' + sec(atMs) + '-' + logId;
      // already there (saved, then the app closed before the mark): never twice
      if (!dayEntries(store.data, key).some((e) => e.id === id)) addQuickWater(l.ml, { at, id });
      this.state.water[logId] = { key, id };
      return saved(KEYS.data, id);
    }
    if (l.k === 'UNDO') {
      const w = this.state.water[l.target];
      const r = w && removeEntry(store.data, w.key, w.id);
      if (!r) return true;
      store.commit({ data: r.data });
      return !saved(KEYS.data, w.id);
    }
    if (l.k === 'TODO') {
      const id = this.idOfNum(l.item, 't:');
      const t = id && (readTodos().todos as TodoItem[]).find((x) => x.id === id);
      // set, never flip; and an older tap does not undo a newer change on the phone
      if (!id || !t || (t.done ? 1 : 0) === l.done || sec(atMs) < (this.state.seen['t' + l.item]?.at ?? 0)) return true;
      writeTodos(toggleTodo(readTodos(), id, new Date(atMs)).state);
      this.state.seen['t' + l.item] = { v: l.done, at: sec(atMs) };
      return (readTodos().todos as TodoItem[]).some((x) => x.id === id && (x.done ? 1 : 0) === l.done);
    }
    if (l.k === 'REM') {
      this.state.rems[l.rem] = { day: getTodayKey(new Date(atMs)), state: [0, 2, 3, 4][l.action] };
      return true;
    }
    const kind = ROWS[l.signal]?.[0];
    if (!kind) return true;
    const r = addSignals(store.settings, [[atMs, kind, l.level]], Math.max(Date.now(), atMs));
    if (!r.n) return true;
    store.commit({ settings: r.settings });
    return saved(KEYS.settings, String(atMs));
  }
}

export function setWatch(on: boolean): void {
  store.setLocal(KEYS.watchOn, on ? '1' : null);
}
