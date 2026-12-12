// Water plan v1 pieces drawn on the Water view and in the plan sheet: the day strip, the status chip and
// the "Water timeline" card. Ports old index.html strip / chip / tlHtml / drawTl (~9321-9375).
import { Icon, haptic } from '../../components/kit';
import { ui } from '../../app/ui';
import { store } from '../../lib/storage/store';
import { zones } from '../../lib/waterPlan/v1/diary';
import type { WpToday } from '../../lib/waterPlan/v1/today';
import { chipModel, stripModel, tlModel } from '../../lib/waterPlan/v1/views';
import { closeOtherSheets } from './actions';
import { IcFork } from './icons';
import { v1Today, type WaterNow } from './model';

export function Chip({ L }: { L: WpToday['L'] }) {
  const c = chipModel(L);
  return c ? <span className={'wp-chip ' + c.cls}>{c.text}</span> : null;
}

export function Strip({ T, big }: { T: WpToday; big?: boolean }) {
  const m = stripModel(T, zones(store.data, store.settings, T.key));
  const blk = (q: [string, string], cls: string, i: number) => (
    <i key={cls + i} className={cls} style={{ left: q[0] + '%', width: q[1] + '%' }}></i>
  );
  return (
    <div className={'wp-strip' + (big ? ' big' : '')} aria-hidden="true">
      <div className="wp-track">
        {m.quiet.map((q, i) => blk(q, 'wp-q', i))}
        {m.busy.map((q, i) => blk(q, 'wp-q busy', i))}
        {m.forget.map((q, i) => blk(q, 'wp-q fz', i))}
        {m.ticks.map((t, i) => (
          <i key={'t' + i} className={'wp-t ' + t.cls + (t.big ? ' big' : '')} style={{ left: t.x + '%' }}></i>
        ))}
        {m.now !== null ? <i className="wp-now" style={{ left: m.now + '%' }}></i> : null}
      </div>
      <div className="wp-marks">
        {m.meals.map((x, i) => (
          <span key={i} className="wp-m" style={{ left: x.x + '%' }} title={x.name}>
            <IcFork />
          </span>
        ))}
      </div>
      <div className="wp-ends">
        <span>{m.ends[0]}</span>
        <span>{m.ends[1]}</span>
      </div>
    </div>
  );
}

function openPlan() {
  haptic('tap');
  closeOtherSheets('water-plan');
  ui.open('water-plan', 'plan');
}

/** The "Water timeline" card (old #wp-tl). Hidden when the plan is off or on a past day. */
export function WpTimeline({ w }: { w: WaterNow }) {
  const T = w.past ? null : v1Today(w.now);
  const m = T ? tlModel(T) : null;
  return (
    <section
      className="ds-card wr-tl"
      id="wp-tl"
      role="button"
      tabIndex={0}
      aria-label="Water timeline"
      hidden={!T}
      onClick={openPlan}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          openPlan();
        }
      }}
    >
      {T && m ? (
        <>
          <div className="wr-tl-head">
            <h3 className="ds-h3">Water timeline</h3>
            <Chip L={T.L} />
          </div>
          <Strip T={T} big />
          <div className="wr-tl-legend">
            <span>
              <i className="dn"></i>Drunk
            </span>
            <span>
              <i className="nx"></i>Next
            </span>
            <span>
              <i className="now"></i>Now
            </span>
          </div>
          {m.up.length ? (
            <ul className="wr-tl-list" aria-label="Coming up">
              {m.up.map((x, i) => (
                <li key={i} className={x.next ? 'nx' : undefined}>
                  <span className="t">{x.time}</span>
                  <span className="a">
                    {x.ml} ml<small>{x.sip}</small>
                  </span>
                  <span className="k">{x.when}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="wr-tl-foot">
            <span>{m.foot}</span>
            <span className="wp-open">
              Full plan
              <Icon name="caret-right" size="sm" />
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
