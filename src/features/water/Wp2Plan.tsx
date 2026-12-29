// The dynamic water plan card (wp2) under the tank. Port of old index.html planHtml / timeline / upcoming / draw
// (~11319-11395). Hidden on past days and when the plan is off.
import { useState } from 'react';
import { Button, Icon } from '../../components/kit';
import { store } from '../../lib/storage/store';
import type { Wp2PlanOn } from '../../lib/waterPlan/v2/engine';
import {
  bottleTimelineModel,
  bottleUpcomingRows,
  planCardModel,
  timelineModel,
  upcomingRows,
  type BottleTlInput,
} from '../../lib/waterPlan/v2/ui';
import { addQuickWater } from './actions';
import { IcFork } from './icons';
import { useOnce } from './once';

/** The plan's hero while an open bottle gives the steps. */
export const BOTTLE_PAUSE = 'Your bottle plan is on';

/** "Step 4 of 10 · next 100 ml at 10:38": where the bottle plan is now, in one line. */
function bottleNowLine(b: BottleTlInput): string {
  const done = b.marks.filter((x) => x.reached).length;
  const n = b.steps[0];
  const hm = n ? new Date(n.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  return n
    ? 'Step ' + Math.min(done + 1, b.marks.length) + ' of ' + b.marks.length + ' · next ' + n.ml + ' ml at ' + hm
    : 'All steps done. Tap Finish to close the bottle.';
}

function Timeline({ P, b }: { P: Wp2PlanOn; b: BottleTlInput | null }) {
  const t = b ? bottleTimelineModel(P, store.settings, b) : timelineModel(P, store.settings);
  return (
    <>
      <div className="wr2-tl" role="img" aria-label={t.label}>
        <div className="wr2-track">
          {t.segs.map((s, i) => (
            <i
              key={i}
              className={'wr2-seg ' + s.cls + (s.meal ? ' meal' : '')}
              style={{ left: s.left + '%', width: 'calc(' + s.width + '% - 2px)' }}
            ></i>
          ))}
          <i className="wr2-sleep" style={{ left: t.sleepLeft + '%', width: t.sleepWidth + '%' }}></i>
          {t.nowAt !== null ? <i className="wr2-now" style={{ left: t.nowAt + '%' }}></i> : null}
        </div>
        <div className="wr2-meals">
          {t.meals.map((m, i) => (
            <span key={i} className="wr2-meal" style={{ left: m.left + '%' }}>
              <IcFork />
              <b>{m.name}</b>
              <small>{m.time}</small>
            </span>
          ))}
        </div>
        <div className="wr2-ends">
          <span>{t.wakeText}</span>
          <span>{t.sleepText}</span>
        </div>
      </div>
      <div className="wr2-legend" aria-hidden="true">
        <span>
          <i className="done"></i>Drunk
        </span>
        <span>
          <i className="next"></i>Next
        </span>
        <span>
          <i className="plan"></i>Planned
        </span>
        <span>
          <i className="now"></i>Now
        </span>
      </div>
    </>
  );
}

/**
 * With `bottle` (an open bottle drives the next step) the plan shows no next sip of its own, and the bar and the
 * rows under it show only the bottle's steps until the bottle is finished or stopped.
 */
export function Wp2Plan({ P, bottle = null }: { P: Wp2PlanOn | null; bottle?: BottleTlInput | null }) {
  // the bottle's steps start closed: the person opens the list only when they want it
  const [stepsOpen, setStepsOpen] = useState(false);
  const once = useOnce();
  const m = P ? planCardModel(P) : null;
  const up = P ? (bottle ? bottleUpcomingRows(bottle, Date.now()) : upcomingRows(P, store.settings)) : [];
  return (
    <section className="ds-card wr-plan" id="wp2-plan" hidden={!P} aria-label="Water plan" aria-live="polite">
      {P && m ? (
        <>
          <div className="wr2-head">
            <span className="wr2-eyebrow">
              <Icon name="drop" size="sm" />
              Water plan
            </span>
            <span className="wr2-total">{m.total}</span>
          </div>
          {bottle ? (
            <div className="wp2-hero">
              <div className="wp2-state wr2-bstate">{BOTTLE_PAUSE}</div>
              <div className="wr2-bnow">{bottleNowLine(bottle)}</div>
            </div>
          ) : m.hero.kind === 'next' ? (
            <>
              <div className="wr2-hero">
                <span className={'wr2-when' + (m.hero.now ? ' now' : '')}>{m.hero.when}</span>
                <div className="wr2-amt">
                  <b>{m.hero.ml}</b>
                  <small>ml</small>
                </div>
                {m.hero.cup ? <div className="wr2-cup">{m.hero.cup}</div> : null}
              </div>
              <Button
                variant="primary"
                block
                data-w2="log"
                data-ml={m.hero.ml}
                aria-label={m.hero.logAria}
                onClick={() => {
                  if (m.hero.kind === 'next' && m.hero.ml > 0 && once()) addQuickWater(m.hero.ml);
                }}
              >
                {m.hero.logLabel}
              </Button>
            </>
          ) : (
            <div className="wr2-hero">
              <div className="wr2-state">{m.hero.text}</div>
            </div>
          )}
          {m.message ? (
            <div className={'wr2-msg' + (m.slow ? ' slow' : '')} role="status">
              {m.message}
            </div>
          ) : null}
          {m.reason && !bottle ? <div className="wr2-why">{m.reason}</div> : null}
          {bottle ? (
            <button
              type="button"
              className="wr2-sec wr2-fold"
              id="wp2-steps-toggle"
              aria-expanded={stepsOpen}
              aria-controls="wp2-steps"
              onClick={() => setStepsOpen((v) => !v)}
            >
              <span>
                Your bottle steps
                <small>
                  {bottle.marks.filter((x) => x.reached).length} of {bottle.marks.length} done
                </small>
              </span>
              <Icon name="caret-down" size="sm" />
            </button>
          ) : (
            <div className="wr2-sec">Your day</div>
          )}
          <div id="wp2-steps" hidden={!!bottle && !stepsOpen}>
            <Timeline P={P} b={bottle} />
            {up.length ? (
              <ul className="wr2-up" aria-label={bottle ? 'Bottle steps coming up' : 'Coming up'}>
                {up.map((r, i) => (
                  <li key={i} className={r.first ? 'nx' : undefined}>
                    <span className="t">{r.time}</span>
                    <span className="a">
                      {r.ml} ml<small>{r.note}</small>
                    </span>
                    <span className="k">{r.tag}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="wr2-rule">{m.rule}</div>
        </>
      ) : null}
    </section>
  );
}
