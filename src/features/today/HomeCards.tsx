// Smaller parts of the today page: the proverb aside (old index.html ~5882-5890), the morning card (~10161-10188, Drank it pours ~10187),
// the friends card (home-friends ~2457-2496; kit card since the Home restyle, old PR #15), the Talk to AI / Add buttons (~1912-1915, ~5602, ~5750), the copy bars
// (~1939-1952, moved in-flow by home-tabs ~2344-2347; handlers ~5651-5683) and the offline bar (FEATURES 34).
import { useEffect, useRef, useState } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, haptic, Icon, pop } from '../../components/kit';
import { toast } from '../../components/toast';
import { categoryState } from '../../lib/categories/categories';
import { copyText } from '../../lib/copy/clipboard';
import { formatDayForCopy, last3DaysText, type CopyDeps } from '../../lib/copy/dayCopy';
import { COPY_3DAYS_EMPTY, copy3DaysOk, COPY_DAY_OK, COPY_FAILED, COPY_TODAY_OK } from '../../lib/copy/texts';
import { FRIENDS_REDRAW_MS, friendsCard } from '../../lib/home/friendsCard';
import { crabPlan, planFirstMl, todayWater } from '../../lib/home/inputs';
import { MORNING_FOLD_MS, morningCard } from '../../lib/home/morning';
import { proverbFor } from '../../lib/home/proverb';
import { weekScore, type LbCache } from '../../lib/social/leaderboard';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { todoStat, type TodoItem } from '../../lib/todos';
import { extractWaterMl, getWaterTotal } from '../../lib/water/amount';
import { AiMark } from '../ai/assets.svg';
import { pour } from '../water/fx';
import { addQuickWater, openAdd } from './actions';
import { useNow } from './homeBus';
import { tooSoon } from './tapOnce';
import { setPref } from '../../app/actions';

// ---------- proverb ----------
export function Proverb({ past }: { past: boolean }) {
  const now = useNow(60000);
  return (
    <aside
      className="proverb"
      id="proverb"
      aria-label="Proverb of the day"
      style={past ? { display: 'none' } : undefined}
    >
      <p className="proverb-text" id="proverb-text">
        {proverbFor(now.getTime())}
      </p>
    </aside>
  );
}

// ---------- morning card ----------
const MK = 'daily_log_morning_v1';
export function Morning({ past }: { past: boolean }) {
  useStore();
  const now = useNow(60000);
  const ref = useRef<HTMLElement>(null);
  const [, redraw] = useState(0);
  const fold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const todayKey = getTodayKey(now);
  const card = morningCard({
    now,
    todayKey,
    viewingPastDay: past,
    hiddenFor: lsGet(MK),
    settings: store.settings,
    goal: store.waterTarget,
    waterTotal: todayWater(store.data, now),
    todoStat: (() => {
      try {
        return todoStat((store.settings.todos || []) as TodoItem[], now);
      } catch {
        return null;
      }
    })(),
    planFirstMl: planFirstMl(crabPlan(store.data, store.settings, now)),
  });
  const hide = () => {
    const el = ref.current;
    if (el) el.classList.add('fold');
    setPref(MK, getTodayKey());
    setTimeout(() => {
      if (el) el.hidden = true;
      fold.current = null;
      redraw((n) => n + 1);
    }, 450);
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (card) {
      el.hidden = false;
      el.classList.remove('fold');
    }
    if (card && card.nice && !fold.current)
      fold.current = setTimeout(() => {
        const e2 = ref.current;
        if (e2) e2.classList.add('fold');
        setPref(MK, getTodayKey());
        setTimeout(() => {
          if (e2) e2.hidden = true;
          fold.current = null;
          redraw((n) => n + 1);
        }, 450);
      }, MORNING_FOLD_MS);
  });
  return (
    <section className="morning" id="morning" aria-label="Good morning" hidden={!card} ref={ref}>
      {card && (
        <div className="mc-in">
          <div className="mc-pad">
            <button type="button" className="mc-x" data-mc="x" aria-label="Hide for today" onClick={hide}>
              ×
            </button>
            <b className="mc-t">{card.title}</b>
            <p className="mc-d">{card.text}</p>
            {card.drink ? (
              <div className="mc-row">
                <span>
                  First glass now: <b>{card.drink.ml} ml</b>
                </span>
                <button
                  type="button"
                  className="wp-btn solid"
                  data-mc="drink"
                  data-ml={card.drink.ml}
                  onClick={(e) => {
                    if (!card.drink || tooSoon(e.currentTarget)) return;
                    // old: __fx.pour(b) (the water splash), then addQuickWater
                    try {
                      pour(e.currentTarget);
                    } catch {
                      /* ignore */
                    }
                    addQuickWater(card.drink.ml);
                  }}
                >
                  Drank it
                </button>
              </div>
            ) : (
              <div className="mc-row">
                <span>{card.nice}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- friends card ----------
function jget<T>(k: string): T | null {
  try {
    return JSON.parse(lsGet(k) || 'null') as T | null;
  } catch {
    return null;
  }
}
export function FriendsCard() {
  useStore();
  const now = useNow(FRIENDS_REDRAW_MS);
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  }, []);
  const todayKey = getTodayKey(now);
  let pts = 0;
  try {
    pts = weekScore(todayKey, {
      data: store.data,
      todos: store.settings.todos,
      goal: store.waterTarget,
      waterTotal: (es) => getWaterTotal(es, store.settings),
    }).points;
  } catch {
    pts = 0;
  }
  const c = friendsCard(jget<{ member?: boolean }>(KEYS.lbMe), jget<LbCache>(KEYS.lbCache), pts, todayKey);
  const me = c.people.find((p) => p.me);
  const rank = me && /^\d/.test(me.sub) ? me.sub.split(' · ')[0] : '';
  // one slim line ("451 points this week"); the full board opens on tap (Friends sheet, also in More)
  return (
    <button
      className="ds-card hx-friends"
      id="hx-friends"
      type="button"
      aria-label={'Friends leaderboard: ' + pts + ' points this week' + (rank ? ', ' + rank : '')}
      data-join={c.go === 'Join' ? '1' : undefined}
      onClick={(e) => {
        pop(e.currentTarget);
        haptic('tap');
        ui.open('friends');
      }}
    >
      <span className="hf-ic" aria-hidden="true">
        <Icon name="star" />
      </span>
      <span className="hf-line">
        <b className="hf-pts">{pts}</b> points this week
        {rank ? <span className="hf-rank"> · {rank}</span> : null}
      </span>
      <span className="hf-go" aria-hidden="true">
        <Icon name="caret-right" />
      </span>
    </button>
  );
}

// ---------- Talk to AI / Add, and the copy bars ----------
function copyDeps(): CopyDeps {
  return {
    waterMl: (t) => extractWaterMl(t, store.settings),
    waterTotal: (es) => getWaterTotal(es, store.settings),
    cats: categoryState(store.settings).categories,
    goal: store.waterTarget,
  };
}
function clip(text: string) {
  return copyText(text, {
    writeText:
      typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText
        ? (t) => navigator.clipboard.writeText(t)
        : null,
    execCopy: (t) => {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    },
  });
}

const CopyIc = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
    <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
  </svg>
);

export function HomeActions({ dayKey, past }: { dayKey: string; past: boolean }) {
  const copyToday = async () => {
    const now = new Date();
    const ok = await clip(formatDayForCopy(store.data, getTodayKey(now), now, copyDeps()));
    toast(ok ? COPY_TODAY_OK : COPY_FAILED);
  };
  const copy3 = async () => {
    const r = last3DaysText(store.data, new Date(), copyDeps());
    if (!r) return toast(COPY_3DAYS_EMPTY);
    const ok = await clip(r.text);
    toast(ok ? copy3DaysOk(r.days) : COPY_FAILED);
  };
  const copyDay = async () => {
    const ok = await clip(formatDayForCopy(store.data, dayKey, new Date(), copyDeps()));
    toast(ok ? COPY_DAY_OK : COPY_FAILED);
  };
  return (
    <>
      <div className="actions">
        <button
          className="act primary"
          id="open-chat-btn"
          style={{ display: past ? 'none' : 'flex' }}
          onClick={() => ui.open('ai')}
        >
          <span className="mini-mascot" id="home-mascot" aria-hidden="true">
            <AiMark cls="mini" />
          </span>
          <span>Talk to AI</span>
        </button>
        <button className="act" id="big-add-btn" onClick={() => openAdd(null)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span>Add</span>
        </button>
      </div>
      <div className="bottom-bar in-flow" id="past-bottom-bar" style={{ display: past ? 'block' : 'none' }}>
        <div className="bottom-inner" style={{ gridTemplateColumns: '1fr' }}>
          <button className="btn-primary" id="copy-viewed-day-btn" onClick={copyDay}>
            <CopyIc />
            Copy this day
          </button>
        </div>
      </div>
      <div className="bottom-bar in-flow" id="today-bottom-bar" style={{ display: past ? 'none' : 'block' }}>
        <div className="bottom-inner">
          <Button variant="secondary" icon="copy" id="copy-today-btn" onClick={copyToday}>
            Copy today
          </Button>
          <Button variant="outline" id="copy-3days-btn" onClick={copy3}>
            Last 3 days
          </Button>
        </div>
      </div>
    </>
  );
}

// ---------- offline bar ----------
export const OFFLINE_MSG = 'You are offline. Entries stay on this phone and sync when you reconnect.';
export const BACK_ONLINE_MSG = 'Back online. Syncing now.';

/** #offline-bar: shows when the phone goes offline; "Back online" for 1.8 s when it returns (old ~7463-7470). */
export function OfflineBar() {
  const bar = useRef<HTMLDivElement>(null);
  const msg = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let hideT: ReturnType<typeof setTimeout> | undefined;
    const net = () => {
      const b = bar.current;
      const m = msg.current;
      if (!b || !m) return;
      clearTimeout(hideT);
      if (navigator.onLine) {
        if (b.classList.contains('show')) {
          m.textContent = BACK_ONLINE_MSG;
          hideT = setTimeout(() => b.classList.remove('show'), 1800);
        }
      } else {
        m.textContent = OFFLINE_MSG;
        b.classList.add('show');
      }
    };
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    if (!navigator.onLine) net();
    return () => {
      clearTimeout(hideT);
      window.removeEventListener('online', net);
      window.removeEventListener('offline', net);
    };
  }, []);
  return (
    <div id="offline-bar" role="status" aria-live="polite" ref={bar}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20h.01" />
        <path d="M8.5 16.429a5 5 0 0 1 7 0" />
        <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
        <path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
        <path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
        <path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
        <path d="m2 2 20 20" />
      </svg>
      <span id="offline-msg" ref={msg}>
        {OFFLINE_MSG}
      </span>
    </div>
  );
}
