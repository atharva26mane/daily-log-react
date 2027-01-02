// The leaderboard sheet ('friends'). Ports #lb-modal (old index.html ~2060-2067) and the drawing + click
// handlers of the leaderboard block (~7856-7994): sign-in card, join / edit form, board (hero, podium, list,
// skeleton, error), footer (edit name, leave / join global), groups (chips, new, join, code + Invite, leave),
// "How points work". The body is rebuilt on every draw (keyed), like the old innerHTML.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ui, useSheet } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import {
  avatarOf,
  checkGroupCode,
  checkGroupName,
  checkNick,
  DAY_LETTERS,
  defaultNick,
  EMPTY_GLOBAL,
  EMPTY_GROUP,
  heroGap,
  HOW_POINTS,
  joinErrorToast,
  LB_SURE_RESET_MS,
  LB_TOASTS,
  leaveGlobalErrorToast,
  listRows,
  ord,
  podium,
  weekBars,
  weekLine,
} from '../../lib/social/leaderboard';
import {
  errMsg,
  lbCreateGroup,
  lbJoin,
  lbJoinGroup,
  lbLeave,
  lbLeaveGroup,
  lbSetGlobal,
  type LbRow,
} from '../../lib/social/rpc';
import { KEYS } from '../../lib/storage/keys';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { Ghost, Trophy } from './icons';
import {
  buzz,
  draw,
  jset,
  lbEmit,
  lbSubscribe,
  lbVersion,
  loadBoard,
  loadGroups,
  loadMe,
  myWeekScore,
  onOpen,
  ready,
  resetLastSub,
  S,
  sb,
  submitNow,
  type FriendsArg,
} from './lbStore';
import { shareGroup } from './share';
import { Button } from '../../components/kit';
import { SheetHead } from '../../components/kit';
import './friends.css';
import { StateView } from '../states/StateView';
import { useStore } from '../../app/useStore';
import { useApproved, useWorldId } from '../more/look';
import { PlaceNote, SheetScene } from '../more/SheetScene';
import { boardTrouble, liveRows } from './live';
import './friends.worlds.css';

function Avatar({ r }: { r: Pick<LbRow, 'anon' | 'name'> }) {
  const a = avatarOf(r);
  if (a.anon)
    return (
      <div className="lb-av anon">
        <Ghost />
      </div>
    );
  return (
    <div className="lb-av" style={{ background: a.color }}>
      {a.letter}
    </div>
  );
}

function Bars({ daily, cls }: { daily: readonly (number | undefined)[] | null; cls: string }) {
  return (
    <div className={cls} aria-hidden="true">
      {weekBars(daily).map((b, i) => (
        <i key={i} className={b.off ? 'off' : ''} style={{ height: b.height + '%' }}></i>
      ))}
    </div>
  );
}

function How() {
  return (
    <details className="lb-how">
      <summary>How points work</summary>
      <div>
        Each day is scored out of 100 by how much you completed. A full week is up to 700.
        <table>
          <tbody>
            {HOW_POINTS.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        Parts you do not use do not count against you. To-dos only count on days you had some. Scores are based on your
        own goals, so everyone competes fairly.
      </div>
    </details>
  );
}

function Hero({ rows }: { rows: LbRow[] }) {
  const me = rows.filter((r) => r.is_me)[0];
  if (!me) return null;
  const gap = heroGap(rows);
  const w = myWeekScore();
  return (
    <div className="lb-hero">
      <div className="lb-hero-top">
        <div className="lb-rank" aria-label={'Rank ' + me.rank}>
          {me.rank}
          <small>{ord(me.rank)}</small>
        </div>
        <div className="lb-hero-pts">
          <b data-count={me.points}>{me.points}</b>
          <span>points this week</span>
        </div>
      </div>
      <div className="lb-gap">{gap}</div>
      <div className="lb-spark" aria-hidden="true">
        {weekBars(w.daily).map((b, i) => (
          <i key={i} className={b.off ? 'off' : ''} style={{ height: b.height + '%' }}></i>
        ))}
      </div>
      <div className="lb-days" aria-hidden="true">
        {DAY_LETTERS.map((x, i) => (
          <span key={i}>{x}</span>
        ))}
      </div>
    </div>
  );
}

function Podium({ rows }: { rows: LbRow[] }) {
  const p = podium(rows);
  if (!p) return null;
  return (
    <div className="lb-podium" id="lb-podium">
      {p.map(({ row: r, place, height }) => (
        <div className={'lb-pod p' + place} key={place}>
          <Avatar r={r} />
          <div className="lb-pn">
            {r.name}
            {r.is_me ? ' (you)' : ''}
          </div>
          <div className="lb-pp">{r.points} pts</div>
          <div className="lb-pb" style={{ '--h': height + 'px' } as React.CSSProperties}>
            <b>{r.rank}</b>
          </div>
        </div>
      ))}
    </div>
  );
}

function List({ rows }: { rows: LbRow[] }) {
  const rest = listRows(rows);
  if (!rest.length) return null;
  return (
    <ul className="lb-list">
      {rest.map((r, i) => (
        <li
          className={'lb-row' + (r.is_me ? ' me' : '')}
          key={i}
          style={{ '--i': Math.min(i, 8) } as React.CSSProperties}
        >
          <span className="lb-rn">{r.rank}</span>
          <Avatar r={r} />
          <span className="lb-nm">
            {r.name}
            {r.is_me ? <em>You</em> : null}
          </span>
          <Bars daily={r.daily} cls="lb-mini" />
          <span className="lb-pt">{r.points}</span>
        </li>
      ))}
    </ul>
  );
}

function BoardWait() {
  return (
    <ul className="lb-list" aria-label="Loading the board">
      {[0, 1, 2, 3, 4].map((i) => (
        <li className="lb-skel" key={i}></li>
      ))}
    </ul>
  );
}

/** The new look's board: my row follows what I log at once, and no internet has its own quiet page. */
function WorldBoard({ empty }: { empty: string }) {
  useStore();
  if (S.loading) return <BoardWait />;
  const rows = liveRows(S.rows || [], myWeekScore());
  const t = S.err ? boardTrouble(S.err, navigator.onLine) : null;
  const again = (
    <Button variant="secondary" id="lb-retry" onClick={() => void loadBoard()}>
      Try again
    </Button>
  );
  if (!rows.length)
    return t ? (
      <PlaceNote place="friends" id="lb-offline" title={t.title} text={t.text}>
        {again}
      </PlaceNote>
    ) : (
      <PlaceNote place="friends" id="lb-empty" title="An empty board" text={empty} />
    );
  return (
    <>
      {t && (
        <div className="lb-err lw-err" id="lb-offline">
          <span>
            {t.offline ? 'No internet. This is the last board you saw, with your own points up to date.' : t.title}
          </span>
          {again}
        </div>
      )}
      <Hero rows={rows} />
      <Podium rows={rows} />
      <List rows={rows} />
    </>
  );
}

function Board({ empty }: { empty: string }) {
  const world = useWorldId();
  if (world) return <WorldBoard empty={empty} />;
  if (S.loading)
    return (
      <ul className="lb-list">
        <li className="lb-skel"></li>
        <li className="lb-skel"></li>
        <li className="lb-skel"></li>
        <li className="lb-skel"></li>
      </ul>
    );
  const rows = S.rows || [];
  const t = S.err ? boardTrouble(S.err, navigator.onLine) : null;
  const again = { label: 'Try again', onClick: () => void loadBoard() };
  if (!rows.length && t)
    return <StateView kind={t.offline ? 'offline' : 'error'} text={t.offline ? undefined : t.text} action={again} />;
  const err = t ? (
    <div className="lb-err">
      <span>{S.err}</span>
      <Button variant="secondary" id="lb-retry" onClick={again.onClick}>
        {again.label}
      </Button>
    </div>
  ) : null;
  if (!rows.length)
    return (
      <>
        <div className="ds-card r5-card">
          <p>{empty}</p>
        </div>
      </>
    );
  return (
    <>
      {err}
      <Hero rows={rows} />
      <Podium rows={rows} />
      <List rows={rows} />
    </>
  );
}

const shownName = () => (S.me.member ? (S.me.anonymous ? 'Anonymous' : S.me.nickname) : '');

// ---------- actions (old click handler, ~7943-7980) ----------
function arm(id: string, reset: boolean) {
  S.sure = id;
  lbEmit();
  if (reset)
    setTimeout(() => {
      if (S.sure === id) {
        S.sure = '';
        lbEmit();
      }
    }, LB_SURE_RESET_MS);
}
const setBusy = (id: string) => {
  S.busy = id;
  lbEmit();
};

const running = new Set<string>();
/** A second tap while the first call is still running does nothing. */
async function once(id: string, job: () => Promise<void>) {
  if (running.has(id)) return;
  running.add(id);
  try {
    await job();
  } catch {
    setBusy('');
    toast(NO_NET);
  } finally {
    running.delete(id);
  }
}
const NO_NET = 'No internet. Try again.';
const plain = (msg: string) => (boardTrouble(msg, navigator.onLine).offline ? NO_NET : msg);

async function leaveGlobal() {
  if (S.sure !== 'lb-gl-off') return arm('lb-gl-off', true);
  const c = sb();
  if (!c) return;
  const ro = await lbSetGlobal(c, false);
  if (ro.error) {
    toast(leaveGlobalErrorToast(errMsg(ro.error)));
    return;
  }
  if (S.me.member) S.me = { ...S.me, in_global: false };
  jset(KEYS.lbMe, S.me);
  S.rows = null;
  toast(LB_TOASTS.leftGlobal);
  draw();
}
async function joinGlobal() {
  const c = sb();
  if (!c) return;
  const rn = await lbSetGlobal(c, true);
  if (rn.error) {
    toast(errMsg(rn.error));
    return;
  }
  if (S.me.member) S.me = { ...S.me, in_global: true };
  jset(KEYS.lbMe, S.me);
  toast(LB_TOASTS.onGlobal);
  draw();
  loadBoard();
}
async function save(nick: string, anon: boolean, glob: boolean) {
  if (checkNick(nick)) {
    toast(checkNick(nick) as string);
    return;
  }
  const c = sb();
  if (!c) return;
  setBusy('lb-save');
  const r = await lbJoin(c, nick.trim(), anon, glob);
  if (r.error) {
    setBusy('');
    toast(joinErrorToast(errMsg(r.error)));
    return;
  }
  S.edit = false;
  await loadMe();
  await submitNow();
  await loadGroups();
  toast(LB_TOASTS.joined);
  buzz(15);
  loadBoard();
}
async function leave() {
  if (S.sure !== 'lb-leave') return arm('lb-leave', false);
  const c = sb();
  if (!c) return;
  const r = await lbLeave(c);
  if (r.error) {
    toast(plain(errMsg(r.error)));
    return;
  }
  S.me = { member: false };
  jset(KEYS.lbMe, S.me);
  jset(KEYS.lbCache, {});
  S.groups = [];
  S.gid = null;
  S.edit = false;
  resetLastSub();
  toast(LB_TOASTS.left);
  draw();
}
async function createGroup(name: string) {
  const bad = checkGroupName(name);
  if (bad) {
    toast(bad);
    return;
  }
  const c = sb();
  if (!c) return;
  setBusy('lb-gcreate');
  const r2 = await lbCreateGroup(c, name.trim());
  setBusy('');
  if (r2.error) {
    toast(errMsg(r2.error));
    return;
  }
  await loadGroups();
  S.gid = r2.data && r2.data[0] ? r2.data[0].id : S.gid;
  S.form = '';
  toast(LB_TOASTS.groupCreated);
  loadBoard();
}
async function joinGroup(code: string, wrong: (why: string) => void) {
  wrong('');
  const bad = checkGroupCode(code);
  if (bad) {
    wrong(bad);
    return;
  }
  const c = sb();
  if (!c) return;
  setBusy('lb-gjoin');
  const r3 = await lbJoinGroup(c, code.trim());
  setBusy('');
  if (r3.error) {
    wrong(plain(errMsg(r3.error)));
    return;
  }
  await loadGroups();
  S.gid = r3.data && r3.data[0] ? r3.data[0].id : S.gid;
  S.form = '';
  toast(LB_TOASTS.joinedGroup);
  loadBoard();
}
async function leaveGroup() {
  if (S.sure !== 'lb-gleave') return arm('lb-gleave', false);
  const c = sb();
  if (!c) return;
  const r = await lbLeaveGroup(c, S.gid as string);
  if (r.error) {
    toast(plain(errMsg(r.error)));
    return;
  }
  await loadGroups();
  S.rows = null;
  toast(LB_TOASTS.leftGroup);
  loadBoard();
}

function JoinForm({ editing }: { editing: boolean }) {
  const m = S.me;
  const nick = editing && m.member ? m.nickname : defaultNick(store.settings.name);
  const nickRef = useRef<HTMLInputElement>(null);
  const anonRef = useRef<HTMLInputElement>(null);
  const globRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="ds-card r5-card">
        {editing ? null : (
          <>
            <div className="lb-ic">
              <Trophy />
            </div>
            <h3>Compete with friends</h3>
            <p>
              Your score is how much of your day you complete: water, to-dos, food, sleep and medicines. Only your
              nickname and weekly points are shared. Your entries stay private.
            </p>
          </>
        )}
        <label className="field-label" htmlFor="lb-nick">
          Nickname
        </label>
        <input
          id="lb-nick"
          className="ds-input"
          maxLength={20}
          autoComplete="off"
          placeholder="2 to 20 letters"
          defaultValue={nick || ''}
          ref={nickRef}
        />
        <div className="lb-opt">
          <span>
            <b>Show me as Anonymous</b>
            <small>Others see a random animal name, not your nickname.</small>
          </span>
          <span className="ds-switch">
            <input
              type="checkbox"
              role="switch"
              id="lb-anon"
              defaultChecked={!!(editing && m.member && m.anonymous)}
              ref={anonRef}
            />
            <span className="ds-switch-track"></span>
          </span>
        </div>
        <div className="lb-opt">
          <span>
            <b>Appear on the global board</b>
            <small>Turn off to compete only inside your groups.</small>
          </span>
          <span className="ds-switch">
            <input
              type="checkbox"
              role="switch"
              id="lb-glob"
              defaultChecked={!editing || !!(m.member && m.in_global)}
              ref={globRef}
            />
            <span className="ds-switch-track"></span>
          </span>
        </div>
        <Button
          variant="primary"
          block
          id="lb-save"
          type="button"
          disabled={S.busy === 'lb-save'}
          onClick={() =>
            once('save', () =>
              save(nickRef.current?.value || '', !!anonRef.current?.checked, !!globRef.current?.checked),
            )
          }
        >
          {editing ? 'Save' : 'Join the leaderboard'}
        </Button>
        {editing ? (
          <>
            <div className="lb-pair">
              <Button
                variant="outline"
                id="lb-cancel"
                type="button"
                onClick={() => {
                  S.edit = false;
                  draw();
                }}
              >
                Cancel
              </Button>
              <Button variant="danger" id="lb-leave" type="button" onClick={() => once('leave', leave)}>
                {S.sure === 'lb-leave' ? LB_TOASTS.tapAgain : 'Delete my profile'}
              </Button>
            </div>
            <p className="lb-note-sm">Delete my profile removes you from the global board and from all your groups.</p>
          </>
        ) : null}
      </div>
      <How />
    </>
  );
}

function Footer() {
  const inGlobal = S.me.member && S.me.in_global;
  return (
    <>
      <div className="lb-pair">
        <Button
          variant="outline"
          id="lb-edit"
          type="button"
          onClick={() => {
            S.edit = true;
            draw();
          }}
        >
          Edit my name
        </Button>
        {inGlobal ? (
          <Button variant="danger" id="lb-gl-off" type="button" onClick={() => once('global', leaveGlobal)}>
            {S.sure === 'lb-gl-off' ? LB_TOASTS.tapAgain : 'Leave global board'}
          </Button>
        ) : (
          <Button variant="primary" id="lb-gl-on" type="button" onClick={() => once('global', joinGlobal)}>
            Join global board
          </Button>
        )}
      </div>
      <p className="lb-note">
        Shown as <b>{shownName()}</b>
        {inGlobal ? ' on the global board.' : '. Hidden from the global board.'}
      </p>
      <How />
    </>
  );
}

const pickGroup = (gid: string) => {
  S.gid = gid;
  S.form = '';
  loadBoard();
};
const pickForm = (f: 'new' | 'join') => {
  S.form = f;
  draw();
};

function GroupsView() {
  const nameRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const [codeErr, setCodeErr] = useState('');
  const chips = (
    <div className="lb-chips">
      {S.groups.map((g) => (
        <button
          type="button"
          data-g={g.id}
          key={g.id}
          className={'ds-chip' + (g.id === S.gid && !S.form ? ' on' : '')}
          aria-pressed={g.id === S.gid && !S.form}
          onClick={() => pickGroup(g.id)}
        >
          {g.name}
        </button>
      ))}
      <button
        type="button"
        data-form="new"
        className={'ds-chip' + (S.form === 'new' ? ' on' : '')}
        aria-pressed={S.form === 'new'}
        onClick={() => pickForm('new')}
      >
        New
      </button>
      <button
        type="button"
        data-form="join"
        className={'ds-chip' + (S.form === 'join' ? ' on' : '')}
        aria-pressed={S.form === 'join'}
        onClick={() => pickForm('join')}
      >
        Join with code
      </button>
    </div>
  );
  if (S.form === 'new')
    return (
      <>
        {chips}
        <div className="ds-card r5-card">
          <h3>New group</h3>
          <p>Make a group for your friends. You get a code to share.</p>
          <input
            id="lb-gname"
            className="ds-input"
            maxLength={24}
            placeholder="Group name"
            aria-label="Group name"
            ref={nameRef}
          />
          <Button
            variant="primary"
            block
            id="lb-gcreate"
            type="button"
            disabled={S.busy === 'lb-gcreate'}
            onClick={() => once('create', () => createGroup(nameRef.current?.value || ''))}
          >
            Create group
          </Button>
        </div>
      </>
    );
  if (S.form === 'join')
    return (
      <>
        {chips}
        <div className="ds-card r5-card">
          <h3>Join a group</h3>
          <p>Type the 6 letter code your friend shared.</p>
          <input
            id="lb-gcode"
            className="ds-input"
            maxLength={6}
            autoCapitalize="characters"
            spellCheck={false}
            aria-label="Group code"
            autoComplete="off"
            placeholder="ABC123"
            aria-invalid={!!codeErr}
            aria-describedby={codeErr ? 'lb-gcode-err' : undefined}
            onChange={() => setCodeErr('')}
            ref={codeRef}
          />
          {codeErr && (
            <p className="lb-note-sm" id="lb-gcode-err" role="alert">
              {codeErr}
            </p>
          )}
          <Button
            variant="primary"
            block
            id="lb-gjoin"
            type="button"
            disabled={S.busy === 'lb-gjoin'}
            onClick={() => once('join', () => joinGroup(codeRef.current?.value || '', setCodeErr))}
          >
            Join group
          </Button>
        </div>
      </>
    );
  const g = S.groups.filter((x) => x.id === S.gid)[0];
  if (!g && S.groupsLoading)
    return (
      <>
        {chips}
        <BoardWait />
      </>
    );
  if (!g)
    return (
      <>
        {chips}
        {S.groupsErr && (
          <div className="lb-err">
            <span>{boardTrouble(S.groupsErr, navigator.onLine).offline ? NO_NET : "Couldn't load your groups."}</span>
            <Button
              variant="secondary"
              id="lb-groups-retry"
              onClick={() => void once('groups', () => loadGroups().then(loadBoard))}
            >
              Try again
            </Button>
          </div>
        )}
        <div className="ds-card r5-card">
          <div className="lb-ic">
            <Trophy />
          </div>
          <h3>Your own league</h3>
          <p>
            Create a group for your friends or family, or join one with a code. Only people in the group see the group
            board.
          </p>
          <Button variant="primary" block data-form="new" type="button" onClick={() => pickForm('new')}>
            Create a group
          </Button>
          <Button variant="outline" block data-form="join" type="button" onClick={() => pickForm('join')}>
            I have a code
          </Button>
        </div>
      </>
    );
  return (
    <>
      {chips}
      <div className="lb-code">
        <span>
          Code <b>{g.code}</b>
          <br />
          {g.members}
          {g.members === 1 ? ' member' : ' members'}
        </span>
        <Button variant="secondary" icon="share" id="lb-gshare" onClick={() => shareGroup(g)}>
          Invite
        </Button>
      </div>
      <Board empty={EMPTY_GROUP} />
      <div className="lb-pair">
        <Button variant="danger" id="lb-gleave" type="button" onClick={() => once('gleave', leaveGroup)}>
          {S.sure === 'lb-gleave' ? LB_TOASTS.tapAgain : 'Leave this group'}
        </Button>
      </div>
    </>
  );
}

/** Old countUp(): points count up over 700 ms, the podium rises (class `go` after two frames). */
function useCountUp(host: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const raf: number[] = [];
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
      const to = +(el.dataset.count || 0);
      const t0 = performance.now();
      if (reduce) return;
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 700);
        const e = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(to * e));
        if (p < 1) raf.push(requestAnimationFrame(step));
      };
      step(t0);
    });
    const pod = root.querySelector('#lb-podium');
    if (pod) raf.push(requestAnimationFrame(() => raf.push(requestAnimationFrame(() => pod.classList.add('go')))));
    return () => raf.forEach((id) => cancelAnimationFrame(id));
  }, [host]);
}

/** lb_me failed: I may already be a member, and joining again would overwrite my nickname. */
function MeRetry() {
  return (
    <div className="ds-card r5-card">
      <p>Could not check your leaderboard profile.</p>
      <Button
        variant="secondary"
        block
        id="lb-me-retry"
        type="button"
        onClick={() => void once('me', () => onOpen(S.tab === 'groups' ? { tab: 'groups', gid: S.gid } : null))}
      >
        Try again
      </Button>
    </div>
  );
}

/** A form keeps one key, so a redraw does not remount it and erase what is typed. */
function bodyKey(): string | number {
  if (!S.me.member) return 'join';
  if (S.edit) return 'edit';
  if (S.tab === 'groups' && S.form) return 'form-' + S.form;
  return S.drawn;
}

function Body() {
  const host = useRef<HTMLDivElement>(null);
  useCountUp(host);
  const approved = useApproved();
  const waiting = !!useWorldId() && approved;
  let html: React.ReactNode;
  if (!ready() && waiting && S.me.member && S.tab === 'global') html = <WorldBoard empty={EMPTY_GLOBAL} />;
  else if (!ready())
    html = (
      <div className="ds-card r5-card">
        <div className="lb-ic">
          <Trophy />
        </div>
        <h3>Sign in first</h3>
        <p>The leaderboard works with your Daily Log account. Sign in and get approved to join.</p>
      </div>
    );
  else if (!S.me.member && S.meState === 'loading') html = <BoardWait />;
  else if (!S.me.member && S.meState === 'failed') html = <MeRetry />;
  else if (!S.me.member) html = <JoinForm editing={false} />;
  else if (S.edit) html = <JoinForm editing={true} />;
  else if (S.tab === 'global')
    html = (
      <>
        {S.me.in_global ? (
          <Board empty={EMPTY_GLOBAL} />
        ) : (
          <div className="ds-card r5-card">
            <p>
              You are not on the global board. Your groups are not affected. Tap Join global board below to appear here.
            </p>
          </div>
        )}
        <Footer />
      </>
    );
  else html = <GroupsView />;
  const groupsNote = S.me.member && !S.edit && S.tab === 'groups';
  return (
    <div id="lb-body" className="lb-body" aria-live="polite" ref={host}>
      {html}
      {groupsNote ? (
        <p className="lb-note">
          Shown as <b>{shownName()}</b> in your groups.
        </p>
      ) : null}
    </div>
  );
}

export function FriendsSheet() {
  useSyncExternalStore(lbSubscribe, lbVersion);
  const { open, arg } = useSheet<FriendsArg | true>('friends');
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) onOpen(arg && arg !== true ? arg : null);
    if (!open && wasOpen.current) {
      // Old Home card redrew when the leaderboard closed (MutationObserver on #lb-modal).
      try {
        window.dispatchEvent(new StorageEvent('storage', { key: KEYS.lbMe }));
      } catch {
        /* ignore */
      }
    }
    wasOpen.current = open;
  }, [open, arg]);
  // the new look: friends' points are fetched again when the phone is back online or the app is back in front
  const world = useWorldId();
  useEffect(() => {
    if (!open || !world) return;
    const again = () => {
      if (!document.hidden && S.me.member && !S.edit && !S.form && !S.loading) void loadBoard();
    };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    const t = setInterval(again, 60000);
    return () => {
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
      clearInterval(t);
    };
  }, [open, world]);
  const tabTo = (t: 'global' | 'groups') => {
    S.tab = t;
    S.form = '';
    draw();
    loadBoard();
  };
  return (
    <Overlay name="friends" id="lb-modal" label="Leaderboard" sheetClass="lb-sheet r5-sheet">
      <SheetScene place="friends" />
      <SheetHead title="Leaderboard" closeId="lb-close" closeLabel="Done" onClose={() => ui.close('friends')} />
      <div className="lb-week" id="lb-week">
        {S.drawn ? weekLine(getTodayKey()) : ''}
      </div>
      <div className="lb-seg" id="lb-seg" data-active={S.tab} role="tablist" hidden={S.segHidden}>
        <button
          type="button"
          role="tab"
          data-tab="global"
          aria-selected={S.tab === 'global'}
          onClick={() => tabTo('global')}
        >
          Global
        </button>
        <button
          type="button"
          role="tab"
          data-tab="groups"
          aria-selected={S.tab === 'groups'}
          onClick={() => tabTo('groups')}
        >
          Groups
        </button>
      </div>
      <Body key={bodyKey()} />
    </Overlay>
  );
}
