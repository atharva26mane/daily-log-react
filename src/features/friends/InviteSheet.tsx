// The group invite sheet ('invite'), opened by a `?join=CODE` link. Ports #inv-modal (old index.html
// ~2130-2134) and the invite part of the deep-link block (~8031-8099): fromUrl, showInvite, the join click
// rules and resumeInvite. The sheet's states come from src/lib/social/invite.ts.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { GO_AFTER_LOAD_MS, readUrlLinks } from '../../lib/home/router';
import {
  INVITE_ANON_LABEL,
  INVITE_ANON_SUB,
  INVITE_JOIN,
  INVITE_JOINED_BUZZ,
  INVITE_JOINED_TOAST,
  INVITE_NICK_SHORT,
  INVITE_NOT_NOW,
  INVITE_ONLY_GROUP,
  INVITE_OPEN,
  INVITE_WAIT_MS,
  inviteJoinError,
  inviteSheet,
  type InviteSheet as Sheet,
} from '../../lib/social/invite';
import { lbGroupPeek, lbJoin, lbJoinGroup } from '../../lib/social/rpc';
import { KEYS } from '../../lib/storage/keys';
import { lsDel, lsGet, lsSet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { Trophy } from './icons';
import { buzz, lbSubscribe, lbVersion, loadGroups, loadMe, openFriends, S, sb, submitNow } from './lbStore';

// Old `fromUrl()` ran when the page loaded, before sign-in, so a `?join=` code survives the sign-in trip.
// This module loads with the app, so the code is kept here the same way; the address is cleaned on mount.
const START = typeof location !== 'undefined' ? readUrlLinks(location.search) : null;
if (START && START.join) lsSet(KEYS.pendingJoin, START.join);
/** `?go=` the app was opened with (old `goAfter`), read before the address is cleaned. */
export const startGo: string | null = START ? START.go : null;

const pending = () => lsGet(KEYS.pendingJoin) || '';
const clearPending = () => lsDel(KEYS.pendingJoin);

/** Old `wait(test, ms, cb)`: poll every 250 ms until test() or the time is up. */
function wait(test: () => boolean, ms: number, cb: (ok: boolean) => void): () => void {
  const t0 = Date.now();
  let t: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    if (test()) return cb(true);
    if (Date.now() - t0 > ms) return cb(false);
    t = setTimeout(tick, 250);
  };
  tick();
  return () => clearTimeout(t);
}

// ---------- the sheet's content ----------
type Shown = { sheet: Sheet; code: string } | null;
let shown: Shown = null;
const subs = new Set<() => void>();
let ver = 0;
const emit = () => {
  ver++;
  subs.forEach((f) => f());
};
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

let busy = false;
/** Old `showInvite(code)`. */
export async function showInvite(code: string): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const c = sb();
    const u = cloud.me;
    const signedIn = !!(c && u);
    const approved = !!(u && u.status === 'approved');
    let peek = null;
    if (signedIn && approved && c) {
      try {
        peek = await lbGroupPeek(c, code);
      } catch (e) {
        peek = { data: null, error: { message: (e as Error)?.message } };
      }
      if (!peek.error && peek.data && peek.data[0]) await loadMe();
    }
    const sheet = inviteSheet({ code, signedIn, approved, peek, me: S.me, name: store.settings.name });
    if ('clearPending' in sheet) clearPending();
    shown = { sheet, code };
    emit();
    ui.open('invite', code);
  } finally {
    busy = false;
  }
}

function close() {
  ui.close('invite');
}

function NoBtn({ decline }: { decline?: boolean }) {
  return (
    <button
      className="lb-btn ghost"
      id="inv-no"
      data-decline={decline ? '1' : undefined}
      type="button"
      onClick={() => {
        if (decline) clearPending();
        close();
      }}
    >
      {decline ? INVITE_NOT_NOW : 'Close'}
    </button>
  );
}

function Ic() {
  return (
    <div className="lb-ic">
      <Trophy />
    </div>
  );
}

function AskCard({ sheet }: { sheet: Extract<Sheet, { kind: 'ask' }> }) {
  const nickRef = useRef<HTMLInputElement>(null);
  const anonRef = useRef<HTMLInputElement>(null);
  const [dis, setDis] = useState(false);
  const yes = async () => {
    const lb2 = sb();
    setDis(true);
    try {
      if (!lb2) throw new Error('no client');
      const nk = nickRef.current;
      if (nk) {
        const nick = nk.value.trim();
        if (nick.length < 2) {
          toast(INVITE_NICK_SHORT);
          setDis(false);
          return;
        }
        const j = await lbJoin(lb2, nick, !!anonRef.current?.checked, false);
        if (j.error) {
          toast(inviteJoinError(j.error));
          setDis(false);
          return;
        }
      }
      const r = await lbJoinGroup(lb2, sheet.code);
      if (r.error) {
        toast(inviteJoinError(r.error));
        setDis(false);
        return;
      }
      clearPending();
      close();
      buzz(INVITE_JOINED_BUZZ);
      toast(INVITE_JOINED_TOAST);
      await loadMe();
      await loadGroups();
      submitNow();
      const gid2 = r.data && r.data[0] ? r.data[0].id : null;
      openFriends({ tab: 'groups', gid: gid2 });
    } catch {
      setDis(false);
      toast(inviteJoinError('offline'));
    }
  };
  return (
    <div className="inv-card" data-code={sheet.code}>
      <Ic />
      <h3>{sheet.title}</h3>
      <span className="inv-meta">{sheet.meta}</span>
      {sheet.nickPrefill === null ? (
        <p className="lb-note-sm">
          You will join as <b>{sheet.joinAs}</b>.
        </p>
      ) : (
        <>
          <label className="field-label" htmlFor="inv-nick">
            Your nickname
          </label>
          <input
            id="inv-nick"
            className="lb-field"
            maxLength={20}
            autoComplete="off"
            placeholder="2 to 20 letters"
            defaultValue={sheet.nickPrefill}
            ref={nickRef}
          />
          <div className="lb-opt">
            <span>
              <b>{INVITE_ANON_LABEL}</b>
              <small>{INVITE_ANON_SUB}</small>
            </span>
            <label className="switch">
              <input type="checkbox" id="inv-anon" ref={anonRef} />
              <span></span>
            </label>
          </div>
          <p className="lb-note-sm">{INVITE_ONLY_GROUP}</p>
        </>
      )}
      <button className="lb-btn" id="inv-yes" type="button" disabled={dis} onClick={yes}>
        {INVITE_JOIN}
      </button>
      <NoBtn decline />
    </div>
  );
}

function Card({ s }: { s: Sheet }) {
  switch (s.kind) {
    case 'signIn':
    case 'waiting':
      return (
        <div className="inv-card">
          <Ic />
          <h3>{s.title}</h3>
          <p>{s.text}</p>
          <NoBtn />
        </div>
      );
    case 'error':
    case 'invalid':
    case 'full':
      return (
        <div className="inv-card">
          <h3>{s.title}</h3>
          <p>{s.text}</p>
          <NoBtn />
        </div>
      );
    case 'joined':
      return (
        <div className="inv-card">
          <Ic />
          <h3>{s.title}</h3>
          <span className="inv-meta">{s.meta}</span>
          <button
            className="lb-btn"
            id="inv-open"
            data-g={s.groupId}
            type="button"
            onClick={() => {
              close();
              openFriends({ tab: 'groups', gid: s.groupId });
            }}
          >
            {INVITE_OPEN}
          </button>
        </div>
      );
    case 'ask':
      return <AskCard sheet={s} />;
  }
}

export function InviteSheet() {
  useSyncExternalStore(sub, () => ver);
  useSyncExternalStore(lbSubscribe, lbVersion);
  // Someone else may open the sheet with a code (ui.open('invite', code)): look it up.
  const { open, arg } = useSheet<string>('invite');
  useEffect(() => {
    if (open && typeof arg === 'string' && (!shown || shown.code !== arg)) showInvite(arg);
  }, [open, arg]);

  // On start: clean the address (old fromUrl replaceState) and show a pending invite 400 ms later, once signed in.
  useEffect(() => {
    if (START && START.clean) {
      try {
        history.replaceState(null, '', location.pathname + location.hash);
      } catch {
        /* ignore */
      }
    }
    let stop: (() => void) | undefined;
    const t = setTimeout(() => {
      const c = pending();
      if (!c) return;
      stop = wait(
        () => !!(sb() && cloud.me),
        INVITE_WAIT_MS,
        (ok) => {
          if (ok) showInvite(c);
          else if (pending()) showInvite(c);
        },
      );
    }, GO_AFTER_LOAD_MS);
    return () => {
      clearTimeout(t);
      stop?.();
    };
  }, []);

  return (
    <Overlay name="invite" id="inv-modal" label="Group invite" sheetClass="lb-sheet">
      <div id="inv-body">{shown ? <Card s={shown.sheet} key={ver} /> : null}</div>
    </Overlay>
  );
}
