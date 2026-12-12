// The dynamic water plan card (wp2) under the tank. Port of old index.html planHtml / timeline / upcoming / draw
// (~11319-11395). Hidden on past days and when the plan is off.
import { store } from '../../lib/storage/store';
import type { Wp2PlanOn } from '../../lib/waterPlan/v2/engine';
import { planCardModel, timelineModel, upcomingRows } from '../../lib/waterPlan/v2/ui';
import { addQuickWater } from './actions';
import { IcFork, Wp2Drop } from './icons';

function Timeline({ P }: { P: Wp2PlanOn }) {
  const t = timelineModel(P, store.settings);
  return (
    <>
      <div className="wp2-tl" role="img" aria-label={t.label}>
        <div className="wp2-track">
          {t.segs.map((s, i) => (
            <i
              key={i}
              className={'wp2-seg ' + s.cls + (s.meal ? ' meal' : '')}
              style={{ left: s.left + '%', width: 'calc(' + s.width + '% - 2px)' }}
            ></i>
          ))}
          <i className="wp2-sleep" style={{ left: t.sleepLeft + '%', width: t.sleepWidth + '%' }}></i>
          {t.nowAt !== null ? <i className="wp2-now" style={{ left: t.nowAt + '%' }}></i> : null}
        </div>
        <div className="wp2-meals">
          {t.meals.map((m, i) => (
            <span key={i} className="wp2-meal" style={{ left: m.left + '%' }}>
              <IcFork />
              <b>{m.name}</b>
              <small>{m.time}</small>
            </span>
          ))}
        </div>
        <div className="wp2-ends">
          <span>{t.wakeText}</span>
          <span>{t.sleepText}</span>
        </div>
      </div>
      <div className="wp2-legend" aria-hidden="true">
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

export function Wp2Plan({ P }: { P: Wp2PlanOn | null }) {
  const m = P ? planCardModel(P) : null;
  const up = P ? upcomingRows(P, store.settings) : [];
  return (
    <section className="wp2-card hx-water-only" id="wp2-plan" hidden={!P} aria-label="Water plan" aria-live="polite">
      {P && m ? (
        <>
          <div className="wp2-head">
            <span className="wp2-eyebrow">
              <Wp2Drop />
              Water plan
            </span>
            <span className="wp2-total">{m.total}</span>
          </div>
          {m.hero.kind === 'next' ? (
            <>
              <div className="wp2-hero">
                <span className={'wp2-when' + (m.hero.now ? ' now' : '')}>{m.hero.when}</span>
                <div className="wp2-amt">
                  <b>{m.hero.ml}</b>
                  <small>ml</small>
                </div>
                {m.hero.cup ? <div className="wp2-cup">{m.hero.cup}</div> : null}
              </div>
              <button
                type="button"
                className="wp2-log"
                data-w2="log"
                data-ml={m.hero.ml}
                aria-label={m.hero.logAria}
                onClick={() => {
                  if (m.hero.kind === 'next' && m.hero.ml > 0) addQuickWater(m.hero.ml);
                }}
              >
                {m.hero.logLabel}
              </button>
            </>
          ) : (
            <div className="wp2-hero">
              <div className="wp2-state">{m.hero.text}</div>
            </div>
          )}
          {m.message ? (
            <div className={'wp2-msg' + (m.slow ? ' slow' : '')} role="status">
              {m.message}
            </div>
          ) : null}
          {m.reason ? <div className="wp2-why">{m.reason}</div> : null}
          <div className="wp2-sec">Your day</div>
          <Timeline P={P} />
          {up.length ? (
            <ul className="wp2-up" aria-label="Coming up">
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
          <div className="wp2-rule">{m.rule}</div>
        </>
      ) : null}
    </section>
  );
}
