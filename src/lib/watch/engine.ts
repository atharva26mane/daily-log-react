// Reference behaviour for both ends of the link (sync rules from SPEC.md section 6).
// The phone engine is meant to be reused in the phone app; the watch engine is the
// model the C watch app must follow.
import {
  encode, decode, splitMessage, Reassembler, LinkError, dump, toHex, T,
  type Msg, type Todo, type Rem, type Sig, type LogBody,
} from './link';

export const RTO_MS = 2000;      // resend timeout
export const WINDOW = 8;         // logs in flight
export const BASE_EPOCH = 1766700000;

export type Tap = (kind: 'R' | 'C' | 'M', text: string) => void;
export type Stats = { msgsSent: number; chunksSent: number; bad: number; retx: number };

abstract class Endpoint {
  mtu: number;
  msgno = 0;
  reasm = new Reassembler();
  connected = false;
  now = 0;
  out: (chunk: Uint8Array) => void = () => {};
  tap: Tap | null = null;
  stats: Stats = { msgsSent: 0, chunksSent: 0, bad: 0, retx: 0 };
  constructor(mtu: number) { this.mtu = mtu; }
  epoch() { return BASE_EPOCH + Math.floor(this.now / 1000); }
  protected send(m: Msg) { this.sendRaw(encode(m), this.msgno++ & 0xff); }
  // Same bytes and same message number again: the receiver keeps what it already got and fills the holes.
  protected sendRaw(b: Uint8Array, msgno: number) {
    if (!this.connected) return;
    this.stats.msgsSent++;
    for (const c of splitMessage(b, msgno, this.mtu)) { this.stats.chunksSent++; this.out(c); }
  }
  receive(chunk: Uint8Array) {
    if (!this.connected) return;
    this.tap?.('C', toHex(chunk));
    const raw = this.reasm.feed(chunk);
    if (!raw) return;
    try {
      const m = decode(raw);
      this.tap?.('M', dump(m));
      this.handle(m);
    } catch (e) {
      if (!(e instanceof LinkError)) throw e;
      this.tap?.('M', 'ERR\t' + e.message);
      this.stats.bad++;
    }
  }
  connect() { this.connected = true; this.reasm.reset(); this.tap?.('R', ''); this.onConnect(); }
  disconnect() { this.connected = false; this.reasm.reset(); this.tap?.('R', ''); }
  abstract handle(m: Msg): void;
  abstract onConnect(): void;
  abstract tick(nowMs: number): void;
}

const KINDS = [T.WATER, T.TODOS, T.REMS, T.BODY, T.CLOCK];

type OutLog = { id: number; at: number; log: LogBody; sentAt: number };
type TodoRec = Todo;
type RemRec = Rem;
const REM_STATE = [0, 2, 3, 4]; // log action 1..3 -> state done, snoozed, rejected

// ======================= WATCH =======================
export class Watch extends Endpoint {
  session: number;
  nextLogId = 1;
  outbox: OutLog[] = [];
  waterLogs = new Map<number, { ml: number; undone: boolean }>();
  todos = new Map<number, TodoRec>();
  rems = new Map<number, RemRec>();
  body: Sig[] = Array.from({ length: 6 }, () => ({ level: 255, at: 0 }));
  theme = 0; tz = 0; goal = 2500; nextMin = -1; nextMl = 0;
  clockOffset = 0;
  snap = { total: 0, upto: 0 };
  applied: Record<number, number> = {};
  helloOk = false; lastHello = -1e9;
  phoneSession = -1;

  constructor(mtu: number, session: number) { super(mtu); this.session = session; }

  reboot(session: number) { // volatile state lost; saved data and the outbox stay
    this.session = session; this.applied = {}; this.phoneSession = -1; this.last = { todos: [], rems: [], body: [] }; this.helloOk = false; this.lastHello = -1e9;
    this.reasm.reset();
  }
  onConnect() { this.helloOk = false; this.lastHello = -1e9; for (const l of this.outbox) l.sentAt = -1e9; }

  total(): number {
    let t = this.snap.total;
    for (const l of this.outbox) if (l.id > this.snap.upto) {
      if (l.log.k === 'WATER') t += l.log.ml; else if (l.log.k === 'UNDO') t -= l.log.ml;
    }
    return t;
  }
  private push(log: LogBody): number {
    const id = this.nextLogId++;
    this.outbox.push({ id, at: this.epoch(), log, sentAt: -1e9 });
    return id;
  }
  logWater(ml: number, planned: number, ref: number): number {
    const id = this.push({ k: 'WATER', ml, planned, ref });
    this.waterLogs.set(id, { ml, undone: false });
    return id;
  }
  undoWater(target: number): boolean {
    const w = this.waterLogs.get(target);
    if (!w || w.undone) return false;
    w.undone = true;
    this.push({ k: 'UNDO', target, ml: w.ml });
    return true;
  }
  setTodo(item: number, done: number): boolean {
    const t = this.todos.get(item); if (!t) return false;
    t.done = done; t.mtime = this.epoch();
    this.push({ k: 'TODO', item, done });
    return true;
  }
  remAction(rem: number, action: number): boolean {
    const r = this.rems.get(rem); if (!r) return false;
    r.state = REM_STATE[action]; r.mtime = this.epoch();
    this.push({ k: 'REM', rem, action });
    return true;
  }
  logBody(signal: number, level: number) {
    this.body[signal] = { level, at: this.epoch() };
    this.push({ k: 'BODY', signal, level });
  }
  private pending(f: (l: LogBody) => boolean) { return this.outbox.some(o => f(o.log)); }

  tick(nowMs: number) {
    this.now = nowMs;
    if (!this.connected) return;
    if (!this.helloOk && nowMs - this.lastHello >= RTO_MS) {
      this.lastHello = nowMs;
      this.send({ t: 'HELLO', role: 0, session: this.session, peer: 0 });
    }
    for (const l of this.outbox.slice(0, WINDOW)) {
      if (nowMs - l.sentAt >= RTO_MS) {
        if (l.sentAt > -1e8) this.stats.retx++;
        l.sentAt = nowMs;
        this.send({ t: 'LOG', id: l.id, at: l.at, log: l.log });
      }
    }
  }

  handle(m: Msg) {
    switch (m.t) {
      case 'LOGACK': {
        const before = this.outbox.length;
        this.outbox = this.outbox.filter(l => l.id > m.upto);
        if (this.outbox.length !== before) { this.mergeTodos(); this.mergeRems(); this.mergeBody(); }
        break;
      }
      case 'HELLO':
        if (m.role !== 1) break;
        if (m.session !== this.phoneSession) { this.phoneSession = m.session; this.applied = {}; } // phone restarted: its counters start again
        if (m.peer === this.session) this.helloOk = true;
        break;
      case 'WATER': case 'TODOS': case 'REMS': case 'BODY': case 'CLOCK': {
        if (!this.helloOk) return;               // not sure which phone session this is yet: ignore, it will be sent again
        const kind = T[m.t];
        const have = this.applied[kind] ?? 0;
        if (m.ver < have) return;                 // older than what we hold: ignore, do not confirm
        this.send({ t: 'SNAPACK', kind, ver: m.ver });
        if (m.ver === have) return;               // repeat: confirm only
        this.applied[kind] = m.ver;
        this.apply(m);
        break;
      }
      default: break;
    }
  }
  // Last list received from the phone. Merged again when a log is confirmed, because a
  // confirmed log can turn "keep my newer local change" into "take the phone's version".
  last: { todos: Todo[]; rems: Rem[]; body: Sig[] } = { todos: [], rems: [], body: [] };
  private mergeTodos() {
    const nm = new Map<number, TodoRec>();
    for (const r of this.last.todos) {
      const l = this.todos.get(r.id);
      const keep = l && (l.mtime > r.mtime || (l.mtime === r.mtime && this.pending(x => x.k === 'TODO' && x.item === r.id)));
      nm.set(r.id, keep ? l! : { ...r });
    }
    this.todos = nm;
  }
  private mergeRems() {
    const nm = new Map<number, RemRec>();
    for (const r of this.last.rems) {
      const l = this.rems.get(r.id);
      const keep = l && (l.mtime > r.mtime || (l.mtime === r.mtime && this.pending(x => x.k === 'REM' && x.rem === r.id)));
      nm.set(r.id, keep ? l! : { ...r });
    }
    this.rems = nm;
  }
  private mergeBody() {
    this.last.body.forEach((r, i) => {
      const l = this.body[i];
      const keep = l.at > r.at || (l.at === r.at && this.pending(x => x.k === 'BODY' && x.signal === i));
      if (!keep) this.body[i] = { ...r };
    });
  }
  private apply(m: Msg) {
    if (m.t === 'WATER') {
      this.snap = { total: m.total, upto: m.upto };
      this.goal = m.goal; this.nextMin = m.nextMin; this.nextMl = m.nextMl;
    } else if (m.t === 'TODOS') { this.last.todos = m.items; this.mergeTodos(); }
    else if (m.t === 'REMS') { this.last.rems = m.items; this.mergeRems(); }
    else if (m.t === 'BODY') { this.last.body = m.sigs; this.mergeBody(); }
    else if (m.t === 'CLOCK') {
      this.theme = m.theme; this.tz = m.tz; this.clockOffset = m.now - Math.floor(this.now / 1000);
    }
  }
}

// ======================= PHONE =======================
function wire<T extends { origin: number }>(x: T): Omit<T, 'origin'> {
  const r: Partial<T> = { ...x };
  delete r.origin;
  return r as Omit<T, 'origin'>;
}
type PTodo = TodoRec & { origin: number }; // origin 0 watch, 1 phone
type PRem = RemRec & { origin: number };

export class Phone extends Endpoint {
  session: number;
  applied = 0;
  buffer = new Map<number, { id: number; at: number; log: LogBody }>();
  ledger = new Map<number, { ml: number; voided: boolean }>();
  ownWater = 0;
  todos = new Map<number, PTodo>();
  rems = new Map<number, PRem>();
  body: (Sig & { origin: number })[] = Array.from({ length: 6 }, () => ({ level: 255, at: 0, origin: 1 }));
  theme = 0; tz = 0; goal = 2500; nextMin = -1; nextMl = 0;
  ver: Record<number, number> = {};
  acked: Record<number, number> = {};
  sentAt: Record<number, number> = {};
  watchSession = -1;
  ignoredFuture = 0;
  cache: Record<number, { ver: number; bytes: Uint8Array; msgno: number }> = {};

  constructor(mtu: number, session: number) {
    super(mtu); this.session = session;
    for (const k of KINDS) { this.ver[k] = 1; this.acked[k] = -1; this.sentAt[k] = -1e9; }
  }
  restart(session: number) { // app restarted: counters start again, saved data stays
    this.session = session; this.watchSession = -1; this.buffer.clear(); this.cache = {};
    for (const k of KINDS) this.ver[k] = 1;
    this.resetAcks(); this.reasm.reset();
  }
  private resetAcks() { for (const k of KINDS) { this.acked[k] = -1; this.sentAt[k] = -1e9; } }
  onConnect() { this.resetAcks(); this.bump(T.CLOCK); }
  protected bump(kind: number) { this.ver[kind]++; this.sentAt[kind] = -1e9; }

  total(): number {
    let t = this.ownWater;
    for (const e of this.ledger.values()) if (!e.voided) t += e.ml;
    return t;
  }

  // ---- things the phone user does ----
  addWater(ml: number) { this.ownWater += ml; this.bump(T.WATER); }
  setGoal(g: number) { this.goal = g; this.bump(T.WATER); }
  setNext(min: number, ml: number) { this.nextMin = min; this.nextMl = ml; this.bump(T.WATER); }
  addTodo(id: number, name: string, due: number) {
    this.todos.set(id, { id, name, due, done: 0, mtime: this.epoch(), origin: 1 }); this.bump(T.TODOS);
  }
  editTodo(id: number, name: string, due: number) {
    const t = this.todos.get(id); if (!t) return;
    t.name = name; t.due = due; t.mtime = this.epoch(); t.origin = 1; this.bump(T.TODOS);
  }
  setTodo(id: number, done: number) {
    const t = this.todos.get(id); if (!t) return;
    t.done = done; t.mtime = this.epoch(); t.origin = 1; this.bump(T.TODOS);
  }
  addRem(r: Omit<Rem, 'mtime'>) { this.rems.set(r.id, { ...r, mtime: this.epoch(), origin: 1 }); this.bump(T.REMS); }
  setRem(id: number, state: number) {
    const r = this.rems.get(id); if (!r) return;
    r.state = state; r.mtime = this.epoch(); r.origin = 1; this.bump(T.REMS);
  }
  setBody(signal: number, level: number) { this.body[signal] = { level, at: this.epoch(), origin: 1 }; this.bump(T.BODY); }
  setTheme(theme: number, tz: number) { this.theme = theme; this.tz = tz; this.bump(T.CLOCK); }

  protected snapshot(kind: number): Msg {
    const ver = this.ver[kind];
    switch (kind) {
      case T.WATER: return { t: 'WATER', ver, upto: this.applied, total: this.total(), goal: this.goal, nextMin: this.nextMin, nextMl: this.nextMl };
      case T.TODOS: return { t: 'TODOS', ver, items: [...this.todos.values()].sort((a, b) => a.id - b.id).map(wire) };
      case T.REMS: return { t: 'REMS', ver, items: [...this.rems.values()].sort((a, b) => a.id - b.id).map(wire) };
      case T.BODY: return { t: 'BODY', ver, sigs: this.body.map(s => ({ level: s.level, at: s.at })) };
      default: return { t: 'CLOCK', ver, now: this.epoch(), tz: this.tz, theme: this.theme };
    }
  }

  tick(nowMs: number) {
    this.now = nowMs;
    if (!this.connected) return;
    for (const k of KINDS) {
      if (this.acked[k] < this.ver[k] && nowMs - this.sentAt[k] >= RTO_MS) {
        if (this.sentAt[k] > -1e8) this.stats.retx++;
        this.sentAt[k] = nowMs;
        const c = this.cache[k];
        if (k !== T.CLOCK && c && c.ver === this.ver[k]) this.sendRaw(c.bytes, c.msgno);
        else {
          const bytes = encode(this.snapshot(k)), msgno = this.msgno++ & 0xff;
          this.cache[k] = { ver: this.ver[k], bytes, msgno };
          this.sendRaw(bytes, msgno);
        }
      }
    }
  }

  handle(m: Msg) {
    switch (m.t) {
      case 'HELLO':
        if (m.role !== 0) break;
        if (m.session !== this.watchSession) { this.watchSession = m.session; this.resetAcks(); }
        this.send({ t: 'HELLO', role: 1, session: this.session, peer: m.session });
        break;
      case 'SNAPACK': if (m.ver > (this.acked[m.kind] ?? -1)) this.acked[m.kind] = m.ver; break;
      case 'LOG': {
        if (m.id > this.applied + 1) {
          if (m.id <= this.applied + 1 + 4 * WINDOW) this.buffer.set(m.id, m); // wait for the gap to fill
          else this.ignoredFuture++;
        } else if (m.id === this.applied + 1 && this.applyLog(m)) {
          // applyLog is true only once the log is saved: nothing is confirmed before that
          this.applied = m.id;
          this.drain();
          this.bump(T.WATER); // carries the new "applied" mark
        }
        for (const id of this.buffer.keys()) if (id <= this.applied) this.buffer.delete(id);
        this.send({ t: 'LOGACK', upto: this.applied });
        break;
      }
      default: break;
    }
  }

  protected drain() {
    for (let n = this.buffer.get(this.applied + 1); n && this.applyLog(n); n = this.buffer.get(this.applied + 1)) {
      this.buffer.delete(n.id); this.applied = n.id;
    }
  }
  protected applyLog(m: { id: number; at: number; log: LogBody }): boolean {
    const l = m.log;
    if (l.k === 'WATER') this.ledger.set(m.id, { ml: l.ml, voided: false });
    else if (l.k === 'UNDO') { const e = this.ledger.get(l.target); if (e) e.voided = true; }
    else if (l.k === 'TODO') {
      const t = this.todos.get(l.item);
      if (t && (m.at > t.mtime || (m.at === t.mtime && t.origin === 0))) { t.done = l.done; t.mtime = m.at; t.origin = 0; }
      this.bump(T.TODOS);
    } else if (l.k === 'REM') {
      const r = this.rems.get(l.rem);
      if (r && (m.at > r.mtime || (m.at === r.mtime && r.origin === 0))) { r.state = REM_STATE[l.action]; r.mtime = m.at; r.origin = 0; }
      this.bump(T.REMS);
    } else if (l.k === 'BODY') {
      const s = this.body[l.signal];
      if (m.at > s.at || (m.at === s.at && s.origin === 0)) this.body[l.signal] = { level: l.level, at: m.at, origin: 0 };
      this.bump(T.BODY);
    }
    return true;
  }
}
