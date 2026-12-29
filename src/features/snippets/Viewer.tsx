// The full-screen viewer of a friend's snippet (#sn-view, old index.html ~2099-2116) and its logic (~8881-8931):
// opens once, shake (or press and hold) to develop, watermark with your name, closes after 60 s or when you
// leave the app, stickers and a note on the border. Driven imperatively by id like the old code, because it
// paints every animation frame. The maths is in src/lib/social/snippets.ts (onMotion, devTick, devLook).
import { memo } from 'react';
import { toast } from '../../components/toast';
import { snOpen, snReact, type SnItem } from '../../lib/social/rpc';
import {
  canOpen,
  DEVELOPED_BUZZ,
  devLook,
  devTick,
  endHint,
  isDeveloped,
  NO_SENSOR_AFTER_MS,
  noteToast,
  onMotion as motionStep,
  openFailToast,
  REACT_BUZZ,
  REACT_FAILED,
  SN_NOTE_MAX,
  VIEW_HINTS,
  VIEW_TOTAL_MS,
  watermark,
  type DevState,
} from '../../lib/social/snippets';
import { cloud } from '../../app/cloud';
import { buzz, S as LB, sb } from '../friends/lbStore';
import { Arrow, Drop, Same, Star } from './icons';
import { badge, loadFeed, strip } from './snStore';

const $ = (id: string) => document.getElementById(id) as HTMLElement | null;

interface Viewer extends DevState {
  on: boolean;
  item: SnItem | null;
  motion: boolean;
  hold: boolean;
  t0: number;
  last: number;
  raf: number;
  kind: string;
  done: boolean;
  hint2: boolean;
}
export const V: Viewer = {
  on: false,
  item: null,
  p: 0,
  e: 0,
  lx: null,
  ly: null,
  lz: null,
  motion: false,
  hold: false,
  t0: 0,
  last: 0,
  raf: 0,
  kind: '',
  done: false,
  hint2: false,
};

function onMotionEv(ev: DeviceMotionEvent) {
  const a = ev.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  V.motion = true;
  const n = motionStep(V, { x: a.x || 0, y: a.y || 0, z: a.z || 0 });
  V.e = n.e;
  V.lx = n.lx;
  V.ly = n.ly;
  V.lz = n.lz;
}

function wmSet() {
  const me = LB.me;
  const u = cloud.me;
  const text = watermark(
    me && me.member ? me.nickname : null,
    (u && u.name) || null,
    (u && u.email) || null,
    new Date(),
  );
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='190' height='100'><text x='95' y='54' text-anchor='middle' transform='rotate(-26 95 50)' font-family='sans-serif' font-size='15' font-weight='700' fill='white' fill-opacity='.4' stroke='black' stroke-opacity='.2' stroke-width='.6'>" +
    text +
    '</text></svg>';
  const wm = $('sn-v-wm');
  if (wm) wm.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}

function paintView() {
  const img = $('sn-v-img');
  const hz = $('sn-v-haze');
  const wm = $('sn-v-wm');
  const pol = $('sn-v-pol');
  if (!img || !hz || !wm || !pol) return;
  const k = devLook(V.p, performance.now() - V.t0);
  img.style.opacity = k.opacity;
  img.style.filter = k.filter;
  hz.style.opacity = k.haze;
  wm.style.opacity = k.mark;
  pol.style.setProperty('--sep', k.sep);
}

function setHint(t: string) {
  const h = $('sn-v-hint');
  if (h) h.textContent = t;
}
function setHold(hidden: boolean) {
  const b = $('sn-v-hold');
  if (b) b.hidden = hidden;
}

function tick(ts: number) {
  if (!V.on) return;
  const n = devTick(V, ts - V.last, V.hold);
  V.last = ts;
  V.e = n.e;
  V.p = n.p;
  if (isDeveloped(V.p) && !V.done) {
    V.done = true;
    setHint(VIEW_HINTS.developed);
    setHold(true);
    buzz(DEVELOPED_BUZZ);
  }
  paintView();
  if (ts - V.t0 > VIEW_TOTAL_MS) {
    endView('time');
    return;
  }
  if (!V.motion && ts - V.t0 > NO_SENSOR_AFTER_MS && !V.hint2) {
    V.hint2 = true;
    setHint(VIEW_HINTS.noSensor);
  }
  V.raf = requestAnimationFrame(tick);
}

function syncStickers() {
  document.querySelectorAll<HTMLElement>('#sn-v-react .sn-sticker').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.k === V.kind ? 'true' : 'false');
  });
}

/** One number per open; closing moves it on, so a reply that arrives afterwards is dropped. */
let openSeq = 0;
let opening = false;

/** Old `openView(item)`. */
export async function openView(item: SnItem): Promise<void> {
  if (V.on || opening) return;
  const ok = canOpen(item, Date.now());
  if (!ok.ok) {
    toast(ok.toast);
    if (ok.reload) loadFeed();
    return;
  }
  try {
    const DME = (globalThis as { DeviceMotionEvent?: { requestPermission?: () => Promise<unknown> } })
      .DeviceMotionEvent;
    if (DME && typeof DME.requestPermission === 'function') DME.requestPermission().catch(() => {});
  } catch {
    /* ignore */
  }
  const v = $('sn-view');
  const im = $('sn-v-img') as HTMLImageElement | null;
  const hz = $('sn-v-haze');
  const inp = $('sn-v-in') as HTMLInputElement | null;
  if (!v || !im || !hz || !inp) return;
  ($('sn-v-from') as HTMLElement).textContent = item.sender_name;
  ($('sn-v-stamp') as HTMLElement).textContent = item.stamp || '';
  ($('sn-v-note') as HTMLElement).textContent = item.my_note || '';
  inp.value = item.my_note || '';
  setHint(VIEW_HINTS.opening);
  setHold(true);
  im.removeAttribute('src');
  im.style.opacity = '0';
  hz.style.opacity = '1';
  hz.textContent = VIEW_HINTS.developing;
  V.kind = item.my_kind || '';
  syncStickers();
  v.hidden = false;
  opening = true;
  const seq = ++openSeq;
  const c = sb();
  let r: { data: unknown; error: unknown };
  try {
    if (!c) throw new Error('no client');
    r = await snOpen(c, item.id);
  } catch (e) {
    r = { data: null, error: e };
  }
  if (seq !== openSeq) {
    // closed while it was opening: sn_open already counted the view, so only refresh the table
    loadFeed();
    return;
  }
  opening = false;
  const fail = openFailToast(r);
  if (fail) {
    v.hidden = true;
    toast(fail);
    loadFeed();
    return;
  }
  item.seen = true;
  im.src = r.data as string;
  V.item = item;
  V.p = 0;
  V.e = 0;
  V.lx = V.ly = V.lz = null;
  V.motion = false;
  V.hold = false;
  V.hint2 = false;
  V.done = false;
  wmSet();
  V.t0 = performance.now();
  V.last = V.t0;
  V.on = true;
  setHint(VIEW_HINTS.shake);
  setHold(false);
  hz.textContent = '';
  window.addEventListener('devicemotion', onMotionEv);
  V.raf = requestAnimationFrame(tick);
  badge();
  strip();
}

/** Old `endView(why)`. */
export function endView(why: 'hidden' | 'time' | 'x'): void {
  if (!V.on) return;
  V.on = false;
  cancelAnimationFrame(V.raf);
  window.removeEventListener('devicemotion', onMotionEv);
  const im = $('sn-v-img');
  if (im) {
    im.removeAttribute('src');
    im.style.opacity = '0';
  }
  const hz = $('sn-v-haze');
  if (hz) {
    hz.style.opacity = '1';
    hz.textContent = VIEW_HINTS.gone;
  }
  setHint(endHint(why));
  setHold(true);
  V.p = 0;
}

function closeView() {
  openSeq++;
  opening = false;
  endView('x');
  const v = $('sn-view');
  if (v) v.hidden = true;
  V.item = null;
  loadFeed();
}

async function react(kind: string, note: string): Promise<boolean> {
  const it = V.item;
  const c = sb();
  if (!it || !c) return false;
  try {
    const r = await snReact(c, it.id, kind, note);
    if (r.error) {
      toast(REACT_FAILED);
      return false;
    }
    it.my_kind = kind || '';
    it.my_note = note || '';
    buzz(REACT_BUZZ);
    return true;
  } catch {
    toast(REACT_FAILED);
    return false;
  }
}

async function sticker(k: string) {
  const nk = V.kind === k ? '' : k;
  V.kind = nk;
  syncStickers();
  const inp = $('sn-v-in') as HTMLInputElement | null;
  await react(nk, inp ? inp.value.trim() : '');
}

async function submitNote(e: React.FormEvent<HTMLFormElement>) {
  e.preventDefault();
  const inp = $('sn-v-in') as HTMLInputElement | null;
  const v = inp ? inp.value.trim() : '';
  if (!V.item) return;
  const note = $('sn-v-note');
  if (note) note.textContent = v;
  const ok = await react(V.kind, v);
  if (ok) toast(noteToast(v));
  inp?.blur();
}

const STICKERS: { k: string; label: string; icon: React.ReactNode }[] = [
  { k: 'proud', label: 'Proud', icon: <Star /> },
  { k: 'same', label: 'Same', icon: <Same /> },
  { k: 'join', label: 'Join me', icon: <Arrow /> },
  { k: 'drink', label: 'Drink up', icon: <Drop /> },
];

/** The markup is static; everything that changes is set by id above. */
export const Viewer = memo(function Viewer() {
  const holdOn = (e: React.PointerEvent<HTMLButtonElement>) => {
    V.hold = true;
    e.currentTarget.classList.add('hot');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const holdOff = (e: React.PointerEvent<HTMLButtonElement>) => {
    V.hold = false;
    e.currentTarget.classList.remove('hot');
  };
  return (
    <div
      id="sn-view"
      className="sn-full"
      hidden
      role="dialog"
      aria-modal="true"
      aria-label="Snippet"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="sn-v-top">
        <span className="from" id="sn-v-from"></span>
        <span className="sn-once">Opens once</span>
        <button className="sn-v-x" id="sn-v-x" type="button" aria-label="Close" onClick={closeView}>
          ×
        </button>
      </div>
      <div className="sn-v-stage">
        <div className="sn-v-pol" id="sn-v-pol">
          <div className="sn-v-ph">
            <img id="sn-v-img" alt="" draggable="false" />
            <div className="sn-v-haze" id="sn-v-haze">
              Developing...
            </div>
            <i className="sn-wm" id="sn-v-wm"></i>
          </div>
          <div className="sn-v-cap">
            <span className="sn-stamp" id="sn-v-stamp"></span>
            <span className="sn-hand" id="sn-v-note"></span>
          </div>
        </div>
        <p className="sn-v-hint" id="sn-v-hint">
          Shake your phone to develop it. Then it stays until you close it.
        </p>
        <button
          className="sn-hold"
          id="sn-v-hold"
          type="button"
          onPointerDown={holdOn}
          onPointerUp={holdOff}
          onPointerCancel={holdOff}
          onLostPointerCapture={holdOff}
        >
          No shake? Press and hold here
        </button>
      </div>
      <div className="sn-v-react" id="sn-v-react">
        <div className="sn-stickers">
          {STICKERS.map((s) => (
            <button
              className="sn-sticker"
              type="button"
              data-k={s.k}
              aria-pressed="false"
              key={s.k}
              onClick={() => sticker(s.k)}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
        <form className="sn-write" id="sn-v-form" autoComplete="off" onSubmit={submitNote}>
          <input
            id="sn-v-in"
            maxLength={SN_NOTE_MAX}
            placeholder="Write on the border"
            enterKeyHint="send"
            aria-label="Write on the border"
            onInput={(e) => {
              const n = $('sn-v-note');
              if (n) n.textContent = e.currentTarget.value.slice(0, SN_NOTE_MAX);
            }}
          />
          <button type="submit">Stick it</button>
        </form>
      </div>
    </div>
  );
});
