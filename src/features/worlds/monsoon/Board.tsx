// The board on the platform: what is next, and today's water as a row of lamps.
import type { WorldModel, WorldNext } from '../types';

/** "Next, at 3:15 pm, in 42 min" or "Next, due now". */
export function nextLine(when: string): string {
  return 'Next, ' + (/^\d/.test(when) ? 'at ' + when : when.charAt(0).toLowerCase() + when.slice(1));
}

export function Board({ m }: { m: WorldModel }) {
  const n: WorldNext | null = m.next;
  const what = n ? n.what : 'All set';
  return (
    <section className="mg-led" id="wd-next" aria-label="Next">
      <p className="mg-led-when">{n ? nextLine(n.when) : 'Nothing else is planned for today'}</p>
      <div className="mg-led-top">
        <div className="mg-led-txt">
          <h2 className={'mg-dot' + (what.length > 28 ? ' is-long' : what.length > 12 ? ' is-mid' : '')}>{what}</h2>
          {n?.sub ? <p className="mg-led-sub">{n.sub}</p> : null}
        </div>
        {n?.primary && (
          <button type="button" id="wd-next-go" className="mg-led-go" onClick={(e) => n.primary?.run(e.currentTarget)}>
            {n.primary.label}
          </button>
        )}
      </div>
      <div className="mg-led-bar" aria-hidden="true">
        <i style={{ width: Math.round(m.water.f * 100) + '%' }} />
      </div>
      <div className="mg-led-foot">
        <span>{m.water.leftText}</span>
        {n && (
          <button
            type="button"
            id="wd-next-more"
            className="mg-led-more"
            onClick={(e) => n.secondary.run(e.currentTarget)}
          >
            {n.secondary.label}
          </button>
        )}
      </div>
    </section>
  );
}
