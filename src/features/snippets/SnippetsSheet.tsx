// The Snippets sheet ('snippets', #sn-modal, old index.html ~2086-2093) and the Updates panel (#sn-up, ~2094-2098).
// Ports drawTray / polHtml / drawGroups / drawAdd / drawMine / onFile / send (~8752-8879), drawUp (~8934-8942)
// and the click handlers (~8946-8986). The body is rebuilt on every draw (keyed), like the old innerHTML.
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ui } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { lbCreateGroup, lbJoinGroup, snDelete, snOpen, snSend, snWho, type SnItem } from '../../lib/social/rpc';
import {
  checkJoinCode,
  checkNewGroup,
  GROUP_CREATED,
  GROUP_JOINED,
  PHOTO_READ_FAILED,
  pickSendGroup,
  polaroid,
  rpcErrorToast,
  SN_ADD_NOTE,
  SN_DELETE,
  SN_DELETE_SURE,
  SN_DELETE_SURE_MS,
  SN_DELETED,
  SN_EMPTY_TABLE,
  SN_GROUPS_NOTE,
  SN_NO_GROUP,
  SN_PICK_NICK,
  SN_SEND,
  SN_SEND_BUZZ,
  SN_SENDING,
  SN_SETUP,
  SN_SIGN_IN,
  SN_TRAY_NOTE,
  SN_UP_EMPTY,
  sendToast,
  snLeft,
  snTitle,
  snVisible,
  whoRows,
  type SnView,
  type UpRow,
} from '../../lib/social/snippets';
import { KEYS } from '../../lib/storage/keys';
import { buzz, jget, jset, loadGroups, openFriends, S as LB, sb } from '../friends/lbStore';
import { shareGroup } from '../friends/share';
import { Bell, Cam, Camera, Drop, Eye, GroupsIcon, Img, Star } from './icons';
import { prep } from './photo';
import { draw, loadFeed, R, S, snEmit, snSubscribe, snVersion, stampNow, UP } from './snStore';
import { openView } from './Viewer';
import './snippets.css';
import { boardTrouble } from '../friends/live';
import { useApproved, useWorldId } from '../more/look';
import { PlaceNote, SheetScene } from '../more/SheetScene';
import './snippets.worlds.css';
import { Button, haptic } from '../../components/kit';
import { SheetHead, showToast } from '../../components/kit';
import { clearDraft, useDraft } from '../states/draft';

function Mini() {
  return (
    <span className="sn-mini">
      <i></i>
      <i></i>
    </span>
  );
}

const setView = (v: SnView) => {
  S.view = v;
  draw();
};

function Pol({ x }: { x: SnItem }) {
  const p = polaroid(x, Date.now());
  const style = { '--tilt': p.tilt + 'deg', '--age': p.age } as React.CSSProperties & Record<string, string>;
  if (R.pend && R.pend[x.id]) style.opacity = '0';
  return (
    <button
      type="button"
      className={'sn-pol ' + p.state}
      data-sid={x.id}
      style={style}
      onClick={() => {
        const it = S.feed.filter((y) => y.id === x.id)[0];
        if (!it) return;
        if (it.mine) {
          S.mine = it;
          setView('mine');
        } else openView(it);
      }}
    >
      {p.tape ? <span className="sn-tape">NEW</span> : null}
      <span className="sn-ph">
        <span>
          {p.icon === 'cam' ? <Cam /> : p.icon === 'eye' ? <Eye /> : <Drop />}
          <span>{p.label}</span>
        </span>
      </span>
      <span className="sn-cap">
        <b>{p.who}</b>
        <small>{p.sub}</small>
      </span>
      {p.stamp ? <span className="sn-stamp">{p.stamp}</span> : null}
    </button>
  );
}

function TrayWait() {
  return (
    <div className="sn-wait" role="status" aria-label="Loading your snippets">
      {[0, 1].map((i) => (
        <span key={i} />
      ))}
    </div>
  );
}

function Tray() {
  const world = useWorldId();
  // the new look tells "still loading" and "no internet" apart from "you have no group"
  if (world && !R.loaded && !R.feed.length) {
    if (!R.err && navigator.onLine) return <TrayWait />;
    return (
      <PlaceNote
        place="snippets"
        id="sn-offline"
        title={boardTrouble(R.err, navigator.onLine).offline ? 'No internet right now' : 'Snippets did not load'}
        text="Your friends' photos show up here when you are online."
      >
        <Button variant="secondary" id="sn-retry" onClick={() => void loadFeed()}>
          Try again
        </Button>
      </PlaceNote>
    );
  }
  if (!R.groups.length)
    return (
      <div className="sn-empty">
        <Mini />
        <h3>{SN_NO_GROUP.title}</h3>
        <p>{SN_NO_GROUP.text}</p>
        <Button variant="primary" block data-act="groups" onClick={() => setView('groups')}>
          {SN_NO_GROUP.button}
        </Button>
      </div>
    );
  const list = snVisible(R.feed, R.gid);
  const pick = (g: string) => {
    S.gid = g;
    draw();
  };
  return (
    <>
      {R.groups.length > 1 ? (
        <div className="lb-chips">
          <button
            type="button"
            data-g="all"
            className={'ds-chip' + (R.gid === 'all' ? ' on' : '')}
            aria-pressed={R.gid === 'all'}
            onClick={() => pick('all')}
          >
            All
          </button>
          {R.groups.map((g) => (
            <button
              type="button"
              data-g={g.id}
              key={g.id}
              className={'ds-chip' + (R.gid === g.id ? ' on' : '')}
              aria-pressed={R.gid === g.id}
              onClick={() => pick(g.id)}
            >
              {g.name}
            </button>
          ))}
        </div>
      ) : null}
      <Button
        variant="primary"
        block
        data-act="add"

        onClick={() => {
          if (!S.groups.length) return setView('groups');
          S.add = null;
          setView('add');
        }}
      >
        Add a snippet
      </Button>
      <div className="sn-stage">
        <div className="sn-camera" id="sn-camera">
          <Camera />
        </div>
      </div>
      {list.length ? (
        <>
          <div className="sn-pile">
            {list.map((x) => (
              <Pol x={x} key={x.id} />
            ))}
          </div>
          <p className="sn-note">{SN_TRAY_NOTE}</p>
        </>
      ) : (
        <div className="sn-empty">
          <h3>{SN_EMPTY_TABLE.title}</h3>
          <p>{SN_EMPTY_TABLE.text}</p>
        </div>
      )}
    </>
  );
}

let joining = false;
/** One group request at a time; a dropped connection says so and keeps the typed text. */
async function once(run: () => Promise<unknown>) {
  if (joining) return;
  if (!navigator.onLine) return toast('No internet. Try again later.');
  joining = true;
  draw();
  try {
    await run();
  } catch {
    toast('Did not work. Try again.');
  }
  joining = false;
  draw();
}
async function gnew(name: string) {
  const bad = checkNewGroup(name);
  if (bad) return toast(bad);
  const c = sb();
  if (!c) return;
  await once(async () => {
    const r = await lbCreateGroup(c, name.trim());
    if (r.error) return toast(rpcErrorToast(r.error));
    clearDraft('sn-gname');
    toast(GROUP_CREATED);
    await loadFeed();
    loadGroups();
  });
}
async function gjoin(code: string) {
  const bad = checkJoinCode(code);
  if (bad) return toast(bad);
  const c = sb();
  if (!c) return;
  await once(async () => {
    const r2 = await lbJoinGroup(c, code.trim());
    if (r2.error) return toast(rpcErrorToast(r2.error));
    clearDraft('sn-gcode');
    toast(GROUP_JOINED);
    await loadFeed();
    loadGroups();
    S.view = 'tray';
  });
}

function Groups() {
  const mem = !!(LB.me && LB.me.member);
  const [name, setName] = useDraft('sn-gname');
  const [code, setCode] = useDraft('sn-gcode');
  return (
    <>
      {!mem ? (
        <>
          <div className="sn-cam">
            <div>
              <b>{SN_PICK_NICK.title}</b>
              <small>{SN_PICK_NICK.text}</small>
            </div>
          </div>
          <Button
            variant="primary"
            block
            data-act="nick"

            onClick={() => {
              ui.close('snippets');
              openFriends();
            }}
          >
            {SN_PICK_NICK.button}
          </Button>
        </>
      ) : null}
      {R.groups.map((g) => (
        <div className="sn-gcard" key={g.id}>
          <div>
            <b>{g.name}</b>
            <small>
              {g.members}
              {g.members === 1 ? ' person' : ' people'} · code {g.code}
            </small>
          </div>
          <Button
            variant="secondary"
            icon="share"
            data-share={g.id}
            onClick={() => {
              const gr = S.groups.filter((y) => y.id === g.id)[0];
              if (gr) shareGroup(gr);
            }}
          >
            Invite
          </Button>
        </div>
      ))}
      {mem ? (
        <>
          <div className="ds-card r5-card">
            <label className="field-label" htmlFor="sn-gname">
              New group
            </label>
            <input
              id="sn-gname"
              className="ds-input"
              maxLength={24}
              placeholder="For example: Hub Boys"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button variant="primary" block data-act="gnew" disabled={joining} onClick={() => gnew(name)}>
              Create group
            </Button>
          </div>
          <div className="ds-card r5-card">
            <label className="field-label" htmlFor="sn-gcode">
              Have a code?
            </label>
            <input
              id="sn-gcode"
              className="ds-input"
              maxLength={6}
              placeholder="6 letters"
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button
              variant="outline"
              block
              data-act="gjoin"

              disabled={joining}
              onClick={() => gjoin(code)}
            >
              Join group
            </Button>
          </div>
          <p className="sn-note">{SN_GROUPS_NOTE}</p>
        </>
      ) : null}
    </>
  );
}

async function send() {
  const a = S.add;
  const c = sb();
  if (!a || !a.img || !a.gid || S.busy || !c) return;
  S.busy = true;
  draw();
  try {
    const r = await snSend(c, a.gid, a.img, a.stamp ? stampNow() : '');
    if (r.error) toast(sendToast(r));
    else {
      jset(KEYS.snGroup, a.gid);
      S.add = null;
      S.view = 'tray';
      S.gid = 'all';
      buzz(SN_SEND_BUZZ);
      toast(sendToast(r));
      await loadFeed();
    }
  } catch {
    toast(sendToast('offline'));
  }
  S.busy = false;
  if (S.view === 'add') draw();
}

function Add() {
  // Old drawAdd made S.add on first draw and fixed its group.
  const a = S.add || (S.add = { img: '', gid: String(jget(KEYS.snGroup) || ''), stamp: true });
  a.gid = pickSendGroup(a.gid, S.groups);
  const gs =
    R.groups.length > 1 ? (
      <div className="lb-chips">
        {R.groups.map((g) => (
          <button
            type="button"
            data-ag={g.id}
            key={g.id}
            className={'ds-chip' + (a.gid === g.id ? ' on' : '')}
            aria-pressed={a.gid === g.id}
            onClick={() => {
              if (S.add) S.add.gid = g.id;
              draw();
            }}
          >
            {g.name}
          </button>
        ))}
      </div>
    ) : (
      <p className="sn-note">
        Sending to <b>{(R.groups[0] || { name: '' }).name || ''}</b>
      </p>
    );
  if (!a.img)
    return (
      <>
        {gs}
        <div className="sn-pick">
          <button
            type="button"
            data-act="cam"
            onClick={() => {
              haptic('tap');
              document.getElementById('sn-file-cam')?.click();
            }}
          >
            <Cam />
            Take a photo
          </button>
          <button
            type="button"
            data-act="gal"
            onClick={() => {
              haptic('tap');
              document.getElementById('sn-file-gal')?.click();
            }}
          >
            <Img />
            From gallery
          </button>
        </div>
        <p className="sn-note">{SN_ADD_NOTE}</p>
      </>
    );
  const st = a.stamp ? stampNow() : '';
  return (
    <>
      {gs}
      <div className="sn-pol sn-prev" style={{ '--tilt': '-1.2deg' } as React.CSSProperties}>
        <span className="sn-ph">
          <img alt="Your photo" src={a.img} />
        </span>
        <span className="sn-cap">
          <b>You</b>
          <small>Gone in 24 h</small>
        </span>
        {st ? <span className="sn-stamp">{st}</span> : null}
      </div>
      <button
        type="button"
        className="sn-toggle"
        data-act="stamp"
        aria-pressed={a.stamp ? 'true' : 'false'}
        onClick={() => {
          haptic('tick');
          if (S.add) S.add.stamp = !S.add.stamp;
          draw();
        }}
      >
        <span>Print my day on the border</span>
        <i></i>
      </button>
      <Button variant="primary" block data-act="send" disabled={R.busy} onClick={send}>
        {R.busy ? SN_SENDING : SN_SEND}
      </Button>
      <Button
        variant="ghost"
        block
        data-act="retake"
        onClick={() => {
          if (S.add) S.add.img = '';
          draw();
        }}
      >
        Choose another photo
      </Button>
    </>
  );
}

function Mine() {
  const x = R.mine;
  const [img, setImg] = useState<string | null>(null);
  const [who, setWho] = useState<ReturnType<typeof whoRows> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const deleting = useRef(false);
  useSyncExternalStore(snSubscribe, snVersion);
  useEffect(() => {
    if (!x) return;
    let live = true;
    (async () => {
      const c = sb();
      if (!c) return;
      try {
        const im = await snOpen(c, x.id);
        if (live && im.data) setImg(im.data);
        if (live && im.error) setFailed(true);
      } catch {
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [x?.id, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  // the small "who saw it" list is asked again on every redraw
  useEffect(() => {
    if (!x) return;
    let live = true;
    (async () => {
      const c = sb();
      if (!c) return;
      try {
        const w = await snWho(c, x.id);
        if (live && w.data) setWho(whoRows(w.data));
      } catch {
        /* the next redraw asks again */
      }
    })();
    return () => {
      live = false;
    };
  }, [x?.id, R.drawn, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!x) setView('tray');
  }, [x]);
  if (!x) return null;
  const del = async () => {
    if (!S.delSure) {
      S.delSure = true;
      snEmit();
      setTimeout(() => {
        S.delSure = false;
        snEmit();
      }, SN_DELETE_SURE_MS);
      return;
    }
    const x2 = S.mine;
    const c = sb();
    if (x2 && c && !deleting.current) {
      deleting.current = true;
      let ok = false;
      try {
        ok = !(await snDelete(c, x2.id)).error;
      } catch {
        ok = false;
      }
      deleting.current = false;
      if (!ok) return void showToast('Could not delete. Try again.');
      toast(SN_DELETED);
      S.mine = null;
      S.view = 'tray';
      await loadFeed();
    }
  };
  return (
    <>
      <div className="sn-prev sn-pol" style={{ '--tilt': '-1deg' } as React.CSSProperties}>
        <span className="sn-ph" id="sn-mine-ph">
          {img ? <img alt="Your photo" src={img} /> : <span>Developing...</span>}
        </span>
        <span className="sn-cap">
          <b>You</b>
          <small>
            {x.group_name} · {snLeft(x, Date.now())}
          </small>
        </span>
        {x.stamp ? <span className="sn-stamp">{x.stamp}</span> : null}
      </div>
      {failed && !img ? (
        <Button
          variant="secondary"
          block
          data-act="reload"
          onClick={() => {
            setFailed(false);
            setTries((n) => n + 1);
          }}
        >
          Photo did not load. Try again
        </Button>
      ) : null}
      <ul className="sn-who" id="sn-who">
        {who === null ? null : typeof who === 'string' ? (
          <li>
            <span>{who}</span>
          </li>
        ) : (
          who.map((r, i) => (
            <li key={i}>
              <b>{r.name}</b>
              {r.kind ? <span>{r.kind}</span> : null}
              {r.note ? <em>{r.note}</em> : null}
              {r.status ? <span>{r.status}</span> : null}
            </li>
          ))
        )}
      </ul>
      <Button variant="danger" block data-act="del" onClick={del}>
        {S.delSure ? SN_DELETE_SURE : SN_DELETE}
      </Button>
    </>
  );
}

function Body() {
  const approved = useApproved();
  const waiting = !!useWorldId() && approved;
  let inner: React.ReactNode;
  if (!R.ready && waiting) inner = <Tray />;
  else if (!R.ready)
    inner = (
      <div className="sn-empty">
        <Mini />
        <h3>{SN_SIGN_IN.title}</h3>
        <p>{SN_SIGN_IN.text}</p>
      </div>
    );
  else if (R.sqlMissing)
    inner = (
      <div className="sn-empty">
        <Mini />
        <h3>{SN_SETUP.title}</h3>
        <p>
          The admin needs to run <b>snippets.sql</b> once in Supabase. After that Snippets work for everyone.
        </p>
      </div>
    );
  else if (R.view === 'groups') inner = <Groups />;
  else if (R.view === 'add') inner = <Add />;
  else if (R.view === 'mine') inner = <Mine />;
  else inner = <Tray />;
  return (
    <div id="sn-body" className="lb-body">
      {inner}
    </div>
  );
}

async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const out = await prep(f);
    S.add = S.add || { img: '', gid: String(jget(KEYS.snGroup) || ''), stamp: true };
    S.add.img = out;
    draw();
  } catch {
    toast(PHOTO_READ_FAILED);
  }
}

export function SnippetsSheet() {
  useSyncExternalStore(snSubscribe, snVersion);
  const v = R.view;
  return (
    <Overlay name="snippets" id="sn-modal" label="Snippets" sheetClass="lb-sheet r5-sheet">
      <SheetScene place="snippets" />
      <div className="r5-head">
        <h2 className="ds-h2 sheet-title" id="sn-title">
          {snTitle(v)}
        </h2>
        <div className="r5-head-btns">
          <button
            id="sn-groups-btn"
            className="ds-icon-btn sn-ibtn"
            type="button"
            aria-label="Groups"
            hidden={v !== 'tray'}
            onClick={() => {
              haptic('tap');
              setView('groups');
            }}
          >
            <GroupsIcon />
          </button>
          <Button
            variant="ghost"
            id="sn-back"
            hidden={v === 'tray'}
            onClick={() => {
              S.view = 'tray';
              S.mine = null;
              draw();
            }}
          >
            Back
          </Button>
          <Button variant="ghost" id="sn-close" onClick={() => ui.close('snippets')}>
            Done
          </Button>
        </div>
      </div>
      {/* "Your snippet" stays mounted across feed redraws, so its photo is not downloaded again */}
      <Body key={v === 'mine' ? 'mine-' + R.mine?.id : R.drawn} />
      <input id="sn-file-cam" type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      <input id="sn-file-gal" type="file" accept="image/*" hidden onChange={onFile} />
    </Overlay>
  );
}

// ---------- updates panel ----------
function UpItem({ row }: { row: UpRow }) {
  const click = () => {
    ui.close('snippets-up');
    if (row.kind === 'open') {
      const it = S.feed.filter((x) => x.id === row.id)[0];
      if (it) openView(it);
    } else if (row.kind === 'mine') {
      const m = S.feed.filter((x) => x.id === row.id)[0];
      if (m) {
        S.mine = m;
        S.view = 'mine';
        draw();
        ui.open('snippets', 'mine');
      }
    } else {
      // Old window.__go('reminders'): close every sheet, then open Reminders.
      ui.openNames().forEach((n) => ui.close(n));
      ui.open('reminders');
    }
  };
  const data =
    row.kind === 'open'
      ? { 'data-open': row.id || '' }
      : row.kind === 'mine'
        ? { 'data-mine': row.id || '' }
        : { 'data-rem': '1' };
  return (
    <button
      type="button"
      className={'sn-up-i' + (row.isNew ? ' new' : '')}
      {...data}
      onClick={() => {
        haptic('tap');
        click();
      }}
    >
      <span className="ic">{row.kind === 'open' ? <Cam /> : row.kind === 'mine' ? <Star /> : <Bell />}</span>
      <span className="tx">
        {row.text}
        <small>{row.small}</small>
      </span>
      {row.kind === 'open' ? <span className="go">Open</span> : null}
    </button>
  );
}

export function UpdatesSheet() {
  useSyncExternalStore(snSubscribe, snVersion);
  return (
    <Overlay name="snippets-up" id="sn-up" label="Updates" sheetClass="lb-sheet r5-sheet">
      <SheetScene place="reminders" />
      <SheetHead title="Updates" closeId="sn-up-close" closeLabel="Done" onClose={() => ui.close('snippets-up')} />
      <div id="sn-up-body" className="lb-body">
        {UP.length ? (
          UP.map((sec) => (
            <Fragment key={sec.head}>
              <div className="sn-up-h">{sec.head}</div>
              {sec.rows.map((r, i) => (
                <UpItem row={r} key={sec.head + i} />
              ))}
            </Fragment>
          ))
        ) : (
          <div className="sn-empty">
            <h3>{SN_UP_EMPTY.title}</h3>
            <p>{SN_UP_EMPTY.text}</p>
          </div>
        )}
      </div>
    </Overlay>
  );
}
