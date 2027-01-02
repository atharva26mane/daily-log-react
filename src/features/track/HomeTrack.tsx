// Home cards for the new tracking features (ask E, Part B): today's habits, today's medicine doses with a
// "running low" line, and the Sunday evening weekly review. Each card shows only when it has something in it.
import { useEffect, useRef, useState } from 'react';
import { readLook } from '../../app/body';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Card, Icon, Tick } from '../../components/kit';
import { toast } from '../../components/toast';
import { store } from '../../lib/storage/store';
import { getCurrentHHMM, getTodayKey, mondayOf } from '../../lib/time/day';
import { habitStreak, habitsOn, habitToggle } from '../../lib/track/habits';
import { dosesOn, isLow, lowLines, meds, toggleDose, type Dose } from '../../lib/track/meds';
import {
  fallbackReview,
  parseReview,
  reviewOf,
  reviewRequest,
  reviewSave,
  reviewTime,
  REVIEW_TIMEOUT_MS,
  weekNumbers,
} from '../../lib/track/weekReview';
import { cafTime } from '../../lib/track/caffeine';
import { schedSoon } from '../../app/native';
import './track.css';
import '../../design/worlds/flows.css';
import './track.worlds.css';
import { setSettings, setDataAndSettings } from '../../app/actions';

/** A small snowflake with the count of freezes, for a streak that a freeze kept going. */
export function Frozen({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="tk-frozen" title={n === 1 ? '1 freeze used' : n + ' freezes used'}>
      <Icon name="snowflake" />
      <span className="ds-sr">{n === 1 ? '1 freeze used' : n + ' freezes used'}</span>
    </span>
  );
}

export function HabitsCard() {
  const s = useStore();
  const today = getTodayKey();
  const list = habitsOn(s.settings, today);
  if (!list.length) return null;
  const done = list.filter((x) => x.done).length;
  return (
    <Card
      className="tk-card"
      id="tk-habits"
      title="Habits"
      action={
        <button type="button" className="tk-more" aria-label="Open habits" onClick={() => ui.open('habits')}>
          {done + ' of ' + list.length}
          <Icon name="caret-right" />
        </button>
      }
    >
      <ul className="tk-list">
        {list.map(({ h, done: on }) => {
          const st = habitStreak(store.settings, h, today);
          return (
            <li key={h.id} className={'tk-row' + (on ? ' is-done' : '')} data-habit={h.id}>
              <Tick
                label={(on ? 'Not done: ' : 'Done: ') + h.name}
                checked={on}
                onChange={() => {
                  setSettings(habitToggle(store.settings, h.id, today));
                }}
              />
              <span className="tk-ic">
                <Icon name={h.icon} />
              </span>
              <span className="tk-main">{h.name}</span>
              {st.n > 0 && (
                <span className="tk-streak" data-streak={st.n}>
                  {st.n + (st.n === 1 ? ' day' : ' days')}
                  <Frozen n={st.frozen.length} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** `k` is the day the card was drawn for: a tap just after 4 AM ticks what is on screen, like habits. */
function tickDose(d: Dose, k: string) {
  const now = new Date();
  const r = toggleDose(store.settings, store.data, k, d.med.id, d.time, now, getCurrentHHMM(now));
  setDataAndSettings(r.data, r.settings);
  schedSoon();
  const m = meds(r.settings).find((x) => x.id === d.med.id);
  if (r.taken && m && isLow(m)) toast(m.name + ' is running low: ' + m.stock + ' left.');
}

export function MedsCard() {
  const s = useStore();
  const today = getTodayKey();
  const doses = dosesOn(s.settings, today);
  const low = lowLines(s.settings);
  // new look: a medicine counted down to nothing is said too, also without a "running low" number
  const none =
    readLook() === 'worlds'
      ? meds(s.settings)
          .filter((m) => m.on !== false && m.stock === 0)
          .map((m) => m.name)
      : [];
  const few = none.length ? low.filter((l) => !none.some((n) => l === n + ': 0 left')) : low;
  if (!doses.length && !low.length && !none.length) return null;
  const done = doses.filter((d) => d.at).length;
  return (
    <Card
      className="tk-card"
      id="tk-meds"
      title="Medicines"
      action={
        <button type="button" className="tk-more" aria-label="Open medicines" onClick={() => ui.open('meds')}>
          {doses.length ? done + ' of ' + doses.length : 'Open'}
          <Icon name="caret-right" />
        </button>
      }
    >
      {doses.length > 0 && (
        <ul className="tk-list">
          {doses.map((d) => (
            <li key={d.key} className={'tk-row' + (d.at ? ' is-done' : '')} data-dose={d.key}>
              <Tick
                label={(d.at ? 'Not taken: ' : 'Taken: ') + d.med.name + ' at ' + cafTime(d.time)}
                checked={!!d.at}
                onChange={() => tickDose(d, today)}
              />
              <span className="tk-main">
                {d.med.name}
                {d.med.dose ? <small>{d.med.dose}</small> : null}
              </span>
              <span className="tk-time">{cafTime(d.time)}</span>
            </li>
          ))}
        </ul>
      )}
      {none.length > 0 && (
        <p className="tk-low" id="tk-none">
          <Icon name="warning" />
          <span>{'None left: ' + none.join(', ') + '. Time to refill.'}</span>
        </p>
      )}
      {few.length > 0 && (
        <p className="tk-low" id="tk-low">
          <Icon name="warning" />
          <span>{'Running low: ' + few.join(', ') + '.'}</span>
        </p>
      )}
    </Card>
  );
}

/** Make this week's review once (AI first, fixed text when AI is off or does not answer). */
async function makeReview(now: Date): Promise<void> {
  const monday = mondayOf(getTodayKey(now));
  if (reviewOf(store.settings, monday)) return;
  const target = store.waterTarget;
  const n = weekNumbers(store.data, store.settings, now);
  let r = null;
  try {
    const w = await import('../ai/world');
    if (w.aiOn()) r = parseReview(await w.aiClient.generate(reviewRequest(n, target), REVIEW_TIMEOUT_MS), Date.now());
  } catch {
    r = null;
  }
  if (reviewOf(store.settings, monday)) return;
  setSettings(reviewSave(store.settings, monday, r || fallbackReview(n, target, Date.now())));
}

export function ReviewCard() {
  const s = useStore();
  const now = new Date();
  const on = reviewTime(now);
  const monday = mondayOf(getTodayKey(now));
  const r = on ? reviewOf(s.settings, monday) : null;
  const asked = useRef(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!on || r || asked.current) return;
    asked.current = true;
    setBusy(true);
    void makeReview(new Date()).finally(() => setBusy(false));
  }, [on, r]);
  if (!on || (!r && !busy)) return null;
  return (
    <Card className="tk-card tk-review" id="tk-review" title="Your week" aria-busy={busy && !r}>
      {r ? (
        <dl className="tk-review-list">
          <div>
            <dt>Went well</dt>
            <dd id="tk-rv-well">{r.well}</dd>
          </div>
          <div>
            <dt>Slipped</dt>
            <dd id="tk-rv-slip">{r.slipped}</dd>
          </div>
          <div>
            <dt>Try next week</dt>
            <dd id="tk-rv-next">{r.next}</dd>
          </div>
        </dl>
      ) : (
        <p className="ds-text-2">Looking at your week...</p>
      )}
      {r && !r.ai ? <p className="tk-note">Written from your numbers.</p> : null}
    </Card>
  );
}

export function TrackHome({ past }: { past: boolean }) {
  if (past) return null;
  return (
    <>
      <ReviewCard />
      <HabitsCard />
      <MedsCard />
    </>
  );
}
