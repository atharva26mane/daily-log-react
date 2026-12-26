// Daily Log phone<->watch link: codec, chunking, reassembly. See ../../SPEC.md.
// Only erasable TypeScript syntax is used so Node can run it directly.

export const VERSION = 1;
export const MAX_MSG = 4096;
export const NAME_MAX = 48;
export const MAX_TODOS = 64;
export const MAX_REMS = 32;
export const CHUNK_HDR = 3;

export const T = {
  HELLO: 0x01, LOGACK: 0x02, SNAPACK: 0x03,
  WATER: 0x10, TODOS: 0x11, REMS: 0x12, BODY: 0x13, CLOCK: 0x14,
  LOG: 0x20,
} as const;

export const ERR = {
  OK: 0, TRUNCATED: 1, BAD_VERSION: 2, BAD_CRC: 3, BAD_TYPE: 4,
  BAD_LEN: 5, BAD_FIELD: 6, BAD_UTF8: 7, TOO_BIG: 8,
} as const;
export const ERR_NAMES = ['OK', 'TRUNCATED', 'BAD_VERSION', 'BAD_CRC', 'BAD_TYPE',
  'BAD_LEN', 'BAD_FIELD', 'BAD_UTF8', 'TOO_BIG'];

export type Todo = { id: number; due: number; done: number; mtime: number; name: string };
export type Rem = { id: number; due: number; mode: number; snooze: number; state: number; mtime: number; name: string };
export type Sig = { level: number; at: number }; // level 255 = none
export type LogBody =
  | { k: 'WATER'; ml: number; planned: number; ref: number }
  | { k: 'UNDO'; target: number; ml: number }
  | { k: 'TODO'; item: number; done: number }
  | { k: 'REM'; rem: number; action: number }
  | { k: 'BODY'; signal: number; level: number };
export type Msg =
  | { t: 'HELLO'; role: number; session: number; peer: number }
  | { t: 'LOGACK'; upto: number }
  | { t: 'SNAPACK'; kind: number; ver: number }
  | { t: 'WATER'; ver: number; upto: number; total: number; goal: number; nextMin: number; nextMl: number }
  | { t: 'TODOS'; ver: number; items: Todo[] }
  | { t: 'REMS'; ver: number; items: Rem[] }
  | { t: 'BODY'; ver: number; sigs: Sig[] }
  | { t: 'CLOCK'; ver: number; now: number; tz: number; theme: number }
  | { t: 'LOG'; id: number; at: number; log: LogBody };

export class LinkError extends Error {
  code: number;
  constructor(code: number) { super(ERR_NAMES[code]); this.code = code; }
}

// ---- CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) ----
export function crc16(b: Uint8Array, len = b.length): number {
  let crc = 0xffff;
  for (let i = 0; i < len; i++) {
    crc ^= b[i] << 8;
    for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// ---- UTF-8 ----
// Returns [codepoint, byteLength] or null when invalid (strict: no overlong, no surrogates).
export function decodeCp(b: Uint8Array, i: number, n: number): [number, number] | null {
  const c = b[i];
  if (c < 0x80) return [c, 1];
  if (c >= 0xc2 && c <= 0xdf) {
    if (i + 1 >= n || (b[i + 1] & 0xc0) !== 0x80) return null;
    return [((c & 0x1f) << 6) | (b[i + 1] & 0x3f), 2];
  }
  if (c >= 0xe0 && c <= 0xef) {
    if (i + 2 >= n || (b[i + 1] & 0xc0) !== 0x80 || (b[i + 2] & 0xc0) !== 0x80) return null;
    const cp = ((c & 0x0f) << 12) | ((b[i + 1] & 0x3f) << 6) | (b[i + 2] & 0x3f);
    if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
    return [cp, 3];
  }
  if (c >= 0xf0 && c <= 0xf4) {
    if (i + 3 >= n || (b[i + 1] & 0xc0) !== 0x80 || (b[i + 2] & 0xc0) !== 0x80 || (b[i + 3] & 0xc0) !== 0x80) return null;
    const cp = ((c & 0x07) << 18) | ((b[i + 1] & 0x3f) << 12) | ((b[i + 2] & 0x3f) << 6) | (b[i + 3] & 0x3f);
    if (cp < 0x10000 || cp > 0x10ffff) return null;
    return [cp, 4];
  }
  return null;
}
export function utf8Valid(b: Uint8Array, n = b.length): boolean {
  for (let i = 0; i < n;) {
    const r = decodeCp(b, i, n);
    if (!r) return false;
    i += r[1];
  }
  return true;
}
// Characters that must stay attached to the one before them.
export function isExtend(cp: number): boolean {
  return (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x0900 && cp <= 0x0903) || (cp >= 0x093a && cp <= 0x093c) ||
    (cp >= 0x093e && cp <= 0x094f) || (cp >= 0x0951 && cp <= 0x0957) ||
    (cp >= 0x0962 && cp <= 0x0963) || cp === 0x200c || cp === 0x200d ||
    (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0x1f3fb && cp <= 0x1f3ff);
}
// Largest cut position <= max that does not split a letter. b must be valid UTF-8.
export function safeCut(b: Uint8Array, n: number, max: number): number {
  let p = Math.min(n, max);
  if (p === n) return n;
  for (; p > 0; p--) {
    if ((b[p] & 0xc0) === 0x80) continue; // inside a code point
    const nx = decodeCp(b, p, n);
    if (!nx || isExtend(nx[0])) continue;
    let q = p - 1;
    while (q > 0 && (b[q] & 0xc0) === 0x80) q--;
    const pv = decodeCp(b, q, n);
    if (pv && (pv[0] === 0x094d || pv[0] === 0x200d)) continue;
    return p;
  }
  return 0;
}

// ---- writer / reader ----
class W {
  b: number[] = [];
  u8(v: number) { this.b.push(v & 0xff); }
  u16(v: number) { this.u8(v); this.u8(v >> 8); }
  i16(v: number) { this.u16(v & 0xffff); }
  u32(v: number) { this.u16(v & 0xffff); this.u16((v >>> 16) & 0xffff); }
  i32(v: number) { this.u32(v >>> 0); }
  name(s: string) {
    const raw = new TextEncoder().encode(s);
    const n = safeCut(raw, raw.length, NAME_MAX);
    this.u8(n);
    for (let i = 0; i < n; i++) this.b.push(raw[i]);
  }
}
class R {
  p = 0;
  b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  left() { return this.b.length - this.p; }
  need(n: number) { if (this.left() < n) throw new LinkError(ERR.BAD_LEN); }
  u8() { this.need(1); return this.b[this.p++]; }
  u16() { const a = this.u8(); return a | (this.u8() << 8); }
  i16() { const v = this.u16(); return v & 0x8000 ? v - 0x10000 : v; }
  u32() { const a = this.u16(); return (a | (this.u16() << 16)) >>> 0; }
  i32() { return this.u32() | 0; }
  name() {
    const n = this.u8();
    if (n > NAME_MAX) throw new LinkError(ERR.BAD_FIELD);
    this.need(n);
    const s = this.b.subarray(this.p, this.p + n);
    this.p += n;
    if (!utf8Valid(s)) throw new LinkError(ERR.BAD_UTF8);
    return new TextDecoder().decode(s);
  }
}
function check(c: boolean) { if (!c) throw new LinkError(ERR.BAD_FIELD); }
const dueOk = (d: number) => d >= -1 && d <= 1439;

const LOGK = { WATER: 1, UNDO: 2, TODO: 3, REM: 4, BODY: 5 } as const;

export function encode(m: Msg): Uint8Array {
  const w = new W();
  let type: number;
  switch (m.t) {
    case 'HELLO': type = T.HELLO; w.u8(m.role); w.u32(m.session); w.u32(m.peer); break;
    case 'LOGACK': type = T.LOGACK; w.u32(m.upto); break;
    case 'SNAPACK': type = T.SNAPACK; w.u8(m.kind); w.u32(m.ver); break;
    case 'WATER': type = T.WATER; w.u32(m.ver); w.u32(m.upto); w.i32(m.total); w.u16(m.goal); w.i16(m.nextMin); w.u16(m.nextMl); break;
    case 'TODOS':
      type = T.TODOS; check(m.items.length <= MAX_TODOS);
      w.u32(m.ver); w.u8(m.items.length);
      for (const i of m.items) { w.u16(i.id); w.i16(i.due); w.u8(i.done); w.u32(i.mtime); w.name(i.name); }
      break;
    case 'REMS':
      type = T.REMS; check(m.items.length <= MAX_REMS);
      w.u32(m.ver); w.u8(m.items.length);
      for (const i of m.items) { w.u16(i.id); w.i16(i.due); w.u8(i.mode); w.u8(i.snooze); w.u8(i.state); w.u32(i.mtime); w.name(i.name); }
      break;
    case 'BODY':
      type = T.BODY; check(m.sigs.length === 6);
      w.u32(m.ver);
      for (const s of m.sigs) { w.u8(s.level); w.u32(s.at); }
      break;
    case 'CLOCK': type = T.CLOCK; w.u32(m.ver); w.u32(m.now); w.i16(m.tz); w.u8(m.theme); break;
    case 'LOG': {
      type = T.LOG; w.u32(m.id); w.u32(m.at);
      const l = m.log;
      w.u8(LOGK[l.k]);
      if (l.k === 'WATER') { w.u16(l.ml); w.u8(l.planned); w.u16(l.ref); }
      else if (l.k === 'UNDO') { w.u32(l.target); w.u16(l.ml); }
      else if (l.k === 'TODO') { w.u16(l.item); w.u8(l.done); }
      else if (l.k === 'REM') { w.u16(l.rem); w.u8(l.action); }
      else { w.u8(l.signal); w.u8(l.level); }
      break;
    }
  }
  if (w.b.length > MAX_MSG - 6) throw new LinkError(ERR.TOO_BIG);
  const out = new Uint8Array(w.b.length + 6);
  out[0] = VERSION; out[1] = type; out[2] = w.b.length & 0xff; out[3] = w.b.length >> 8;
  out.set(w.b, 4);
  const c = crc16(out, w.b.length + 4);
  out[w.b.length + 4] = c & 0xff; out[w.b.length + 5] = c >> 8;
  return out;
}

export function decode(buf: Uint8Array): Msg {
  const n = buf.length;
  if (n < 6) throw new LinkError(ERR.TRUNCATED);
  if (buf[0] !== VERSION) throw new LinkError(ERR.BAD_VERSION);
  const plen = buf[2] | (buf[3] << 8);
  if (plen + 6 > MAX_MSG) throw new LinkError(ERR.TOO_BIG);
  if (plen + 6 > n) throw new LinkError(ERR.TRUNCATED);
  if (plen + 6 < n) throw new LinkError(ERR.BAD_LEN);
  if (crc16(buf, n - 2) !== (buf[n - 2] | (buf[n - 1] << 8))) throw new LinkError(ERR.BAD_CRC);
  const r = new R(buf.subarray(4, 4 + plen));
  let m: Msg;
  switch (buf[1]) {
    case T.HELLO: { const role = r.u8(); check(role <= 1); m = { t: 'HELLO', role, session: r.u32(), peer: r.u32() }; break; }
    case T.LOGACK: m = { t: 'LOGACK', upto: r.u32() }; break;
    case T.SNAPACK: { const kind = r.u8(); check(kind >= T.WATER && kind <= T.CLOCK); m = { t: 'SNAPACK', kind, ver: r.u32() }; break; }
    case T.WATER: {
      const ver = r.u32(), upto = r.u32(), total = r.i32(), goal = r.u16(), nextMin = r.i16(), nextMl = r.u16();
      check(dueOk(nextMin));
      m = { t: 'WATER', ver, upto, total, goal, nextMin, nextMl }; break;
    }
    case T.TODOS: {
      const ver = r.u32(), cnt = r.u8(); check(cnt <= MAX_TODOS);
      const items: Todo[] = [];
      for (let i = 0; i < cnt; i++) {
        const id = r.u16(), due = r.i16(), done = r.u8(), mtime = r.u32();
        check(dueOk(due) && done <= 1);
        items.push({ id, due, done, mtime, name: r.name() });
      }
      m = { t: 'TODOS', ver, items }; break;
    }
    case T.REMS: {
      const ver = r.u32(), cnt = r.u8(); check(cnt <= MAX_REMS);
      const items: Rem[] = [];
      for (let i = 0; i < cnt; i++) {
        const id = r.u16(), due = r.i16(), mode = r.u8(), snooze = r.u8(), state = r.u8(), mtime = r.u32();
        check(dueOk(due) && mode <= 1 && state <= 4);
        items.push({ id, due, mode, snooze, state, mtime, name: r.name() });
      }
      m = { t: 'REMS', ver, items }; break;
    }
    case T.BODY: {
      const ver = r.u32(); const sigs: Sig[] = [];
      for (let i = 0; i < 6; i++) { const level = r.u8(), at = r.u32(); check(level <= 3 || level === 255); sigs.push({ level, at }); }
      m = { t: 'BODY', ver, sigs }; break;
    }
    case T.CLOCK: {
      const ver = r.u32(), now = r.u32(), tz = r.i16(), theme = r.u8();
      check(theme <= 2 && tz >= -840 && tz <= 840);
      m = { t: 'CLOCK', ver, now, tz, theme }; break;
    }
    case T.LOG: {
      const id = r.u32(), at = r.u32(), k = r.u8();
      check(id >= 1);
      let log: LogBody;
      if (k === 1) {
        const ml = r.u16(), planned = r.u8(), ref = r.u16();
        check(ml >= 1 && ml <= 10000 && planned <= 1);
        log = { k: 'WATER', ml, planned, ref };
      } else if (k === 2) {
        const target = r.u32(), ml = r.u16(); check(target >= 1 && ml >= 1 && ml <= 10000);
        log = { k: 'UNDO', target, ml };
      } else if (k === 3) {
        const item = r.u16(), done = r.u8(); check(done <= 1);
        log = { k: 'TODO', item, done };
      } else if (k === 4) {
        const rem = r.u16(), action = r.u8(); check(action >= 1 && action <= 3);
        log = { k: 'REM', rem, action };
      } else if (k === 5) {
        const signal = r.u8(), level = r.u8(); check(signal <= 5 && level <= 3);
        log = { k: 'BODY', signal, level };
      } else throw new LinkError(ERR.BAD_FIELD);
      m = { t: 'LOG', id, at, log }; break;
    }
    default: throw new LinkError(ERR.BAD_TYPE);
  }
  if (r.left() !== 0) throw new LinkError(ERR.BAD_LEN);
  return m;
}

// ---- chunking ----
export function chunkCount(len: number, mtu: number): number {
  const d = mtu - CHUNK_HDR;
  return Math.ceil(len / d);
}
export function chunkAt(msg: Uint8Array, msgno: number, mtu: number, idx: number): Uint8Array {
  const d = mtu - CHUNK_HDR;
  const off = idx * d;
  const n = Math.min(d, msg.length - off);
  const out = new Uint8Array(CHUNK_HDR + n);
  out[0] = msgno & 0xff; out[1] = off & 0xff; out[2] = off >> 8;
  out.set(msg.subarray(off, off + n), CHUNK_HDR);
  return out;
}
export function splitMessage(msg: Uint8Array, msgno: number, mtu: number): Uint8Array[] {
  if (mtu < 8 || mtu > 512) throw new RangeError('mtu');
  const out: Uint8Array[] = [];
  for (let i = 0; i < chunkCount(msg.length, mtu); i++) out.push(chunkAt(msg, msgno, mtu, i));
  return out;
}

// ---- reassembly: 8 slots, least recently used one is replaced, byte bitmap, tolerant of loss, repeat, reorder ----
const SLOTS = 8;
class Slot {
  active = false; msgno = 0; age = 0; got = 0; total = 0;
  buf = new Uint8Array(MAX_MSG); have = new Uint8Array(MAX_MSG);
}
export class Reassembler {
  slots: Slot[] = Array.from({ length: SLOTS }, () => new Slot());
  clock = 0;
  stats = { chunks: 0, messages: 0, dropped: 0, errors: 0 };
  reset() { for (const s of this.slots) s.active = false; }
  // Returns the complete raw message bytes, or null.
  feed(chunk: Uint8Array): Uint8Array | null {
    this.stats.chunks++;
    if (chunk.length < CHUNK_HDR + 1) { this.stats.dropped++; return null; }
    const msgno = chunk[0], off = chunk[1] | (chunk[2] << 8), n = chunk.length - CHUNK_HDR;
    if (off + n > MAX_MSG) { this.stats.dropped++; return null; }
    let s = this.slots.find(x => x.active && x.msgno === msgno);
    if (!s) {
      s = this.slots.find(x => !x.active);
      if (!s) s = this.slots.reduce((a, b) => (b.age < a.age ? b : a));
      s.active = true; s.msgno = msgno; s.age = ++this.clock; s.got = 0; s.total = 0;
      s.have.fill(0);
    }
    s.age = ++this.clock;
    for (let i = 0; i < n; i++) {
      const v = chunk[CHUNK_HDR + i];
      if (s.have[off + i]) {
        if (s.buf[off + i] !== v) { s.active = false; this.stats.dropped++; return null; }
      } else { s.have[off + i] = 1; s.buf[off + i] = v; s.got++; }
    }
    if (s.total === 0 && s.have[0] && s.have[1] && s.have[2] && s.have[3]) {
      const t = 6 + (s.buf[2] | (s.buf[3] << 8));
      if (t > MAX_MSG) { s.active = false; this.stats.dropped++; return null; }
      s.total = t;
    }
    if (s.total) {
      // any byte at or past total means the slot is corrupt
      for (let i = s.total; i < off + n; i++) if (s.have[i]) { s.active = false; this.stats.dropped++; return null; }
      if (s.got === s.total) {
        s.active = false;
        this.stats.messages++;
        return s.buf.slice(0, s.total);
      }
    }
    return null;
  }
}

// ---- helpers ----
export const toHex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map(x => parseInt(x, 16)));

// Canonical one-line text of a message, shared by both implementations' tests.
export function dump(m: Msg): string {
  const f: string[] = [m.t];
  switch (m.t) {
    case 'HELLO': f.push(`role=${m.role}`, `session=${m.session}`, `peer=${m.peer}`); break;
    case 'LOGACK': f.push(`upto=${m.upto}`); break;
    case 'SNAPACK': f.push(`kind=${m.kind}`, `ver=${m.ver}`); break;
    case 'WATER': f.push(`ver=${m.ver}`, `upto=${m.upto}`, `total=${m.total}`, `goal=${m.goal}`, `next_min=${m.nextMin}`, `next_ml=${m.nextMl}`); break;
    case 'TODOS': f.push(`ver=${m.ver}`, `count=${m.items.length}`);
      for (const i of m.items) f.push(`todo=${i.id},${i.due},${i.done},${i.mtime},${i.name}`); break;
    case 'REMS': f.push(`ver=${m.ver}`, `count=${m.items.length}`);
      for (const i of m.items) f.push(`rem=${i.id},${i.due},${i.mode},${i.snooze},${i.state},${i.mtime},${i.name}`); break;
    case 'BODY': f.push(`ver=${m.ver}`);
      m.sigs.forEach((s, i) => f.push(`sig${i}=${s.level},${s.at}`)); break;
    case 'CLOCK': f.push(`ver=${m.ver}`, `now=${m.now}`, `tz=${m.tz}`, `theme=${m.theme}`); break;
    case 'LOG': {
      f.push(`id=${m.id}`, `at=${m.at}`);
      const l = m.log;
      if (l.k === 'WATER') f.push('kind=water', `ml=${l.ml}`, `planned=${l.planned}`, `ref=${l.ref}`);
      else if (l.k === 'UNDO') f.push('kind=undo', `target=${l.target}`, `ml=${l.ml}`);
      else if (l.k === 'TODO') f.push('kind=todo', `item=${l.item}`, `done=${l.done}`);
      else if (l.k === 'REM') f.push('kind=rem', `rem=${l.rem}`, `action=${l.action}`);
      else f.push('kind=body', `signal=${l.signal}`, `level=${l.level}`);
    }
  }
  return f.join('\t');
}
