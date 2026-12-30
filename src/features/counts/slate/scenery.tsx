// The small living scenery round each board, what flies off when a mark is made, and how one is taken back.
import type { CSSProperties } from 'react';
import type { WorldId } from '../../../lib/settings/look';

export type Look = WorldId | 'classic';

const v = (i: number, n: number) => ({ '--i': i, '--n': n }) as CSSProperties;
const many = (n: number, cls: string) =>
  Array.from({ length: n }, (_, i) => <i key={i} className={cls} style={v(i, n)} />);

function Art({ cls, box, d, parts }: { cls: string; box: string; d?: string; parts?: [string, string][] }) {
  return (
    <svg className={cls} viewBox={box} preserveAspectRatio="none" aria-hidden="true">
      {d && <path d={d} />}
      {parts?.map(([c, p]) => (
        <path key={p} className={c} d={p} />
      ))}
    </svg>
  );
}

const LEAF = 'M0 8Q8 -3 20 8Q8 19 0 8Z';

/** Above the writing surface. */
export function Scenery({ look }: { look: Look }) {
  return (
    <div className="sl-sky" aria-hidden="true">
      {look === 'classic' && (
        <>
          <i className="sl-beam" />
          {many(7, 'sl-mote')}
        </>
      )}
      {look === 'forest' && (
        <>
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="sl-bough" style={v(i, 9)}>
              <Art cls="sl-leaf" box="0 0 20 16" d={LEAF} />
            </span>
          ))}
          {many(3, 'sl-fallleaf')}
        </>
      )}
      {look === 'volcano' && (
        <>
          <Art
            cls="sl-peak"
            box="0 0 100 40"
            parts={[
              ['sl-rock', 'M0 40L36 8L44 12L52 7L100 40Z'],
              ['sl-lavaline', 'M40 10L44 13L50 8L47 20L49 28L43 18Z'],
            ]}
          />
          {many(3, 'sl-smoke')}
          {many(8, 'sl-ember')}
        </>
      )}
      {look === 'himalaya' && (
        <>
          <Art
            cls="sl-peak"
            box="0 0 100 40"
            parts={[
              ['sl-rock', 'M0 40L22 14L34 24L58 3L80 26L88 20L100 32V40Z'],
              ['sl-snowcap', 'M58 3L67 12L61 11L57 15L52 10Z M22 14L27 18L22 17L18 19Z'],
            ]}
          />
          <span className="sl-flags">{many(9, 'sl-flag')}</span>
          {many(14, 'sl-flake')}
        </>
      )}
      {look === 'ocean' && (
        <>
          <i className="sl-sun" />
          <Art cls="sl-gull" box="0 0 24 10" d="M1 8Q7 1 12 7Q17 1 23 8" />
          <Art cls="sl-gull sl-gull--2" box="0 0 24 10" d="M1 8Q7 1 12 7Q17 1 23 8" />
          <Art
            cls="sl-sea sl-sea--back"
            box="0 0 200 20"
            d="M0 10Q12 2 25 10T50 10T75 10T100 10T125 10T150 10T175 10T200 10V20H0Z"
          />
          <Art
            cls="sl-sea"
            box="0 0 200 20"
            d="M0 12Q12 5 25 12T50 12T75 12T100 12T125 12T150 12T175 12T200 12V20H0Z"
          />
        </>
      )}
      {look === 'monsoon' && (
        <>
          <span className="sl-train">{many(3, 'sl-coach')}</span>
          <span className="sl-sign">Platform 1</span>
          {many(16, 'sl-rain')}
        </>
      )}
    </div>
  );
}

/** Under the writing surface: the ledge, floor or ground. */
export function Below({ look }: { look: Look }) {
  return (
    <div className="sl-ground" aria-hidden="true">
      {look === 'classic' && (
        <>
          {many(3, 'sl-chalkstick')}
          <i className="sl-duster" />
        </>
      )}
      {look === 'forest' && many(9, 'sl-fern')}
      {look === 'volcano' && (
        <>
          <Art cls="sl-flow" box="0 0 200 20" d="M0 8Q12 2 25 8T50 8T75 8T100 8T125 8T150 8T175 8T200 8V20H0Z" />
          {many(4, 'sl-bubble')}
        </>
      )}
      {look === 'himalaya' && <Art cls="sl-drift" box="0 0 100 10" d="M0 10V6Q10 0 22 5T45 4T70 5T100 3V10Z" />}
      {look === 'ocean' && (
        <Art cls="sl-flow" box="0 0 200 20" d="M0 8Q12 1 25 8T50 8T75 8T100 8T125 8T150 8T175 8T200 8V20H0Z" />
      )}
      {look === 'monsoon' && many(3, 'sl-ripple')}
    </div>
  );
}

/** Plays once on the row that just got a mark. */
export function Burst({ look }: { look: Look }) {
  return (
    <span className="sl-burst" aria-hidden="true">
      {look === 'ocean' ? (
        <Art
          cls="sl-wash"
          box="0 0 100 40"
          parts={[
            ['sl-water', 'M0 0H78Q96 8 84 14Q100 22 82 28Q94 36 74 40H0Z'],
            ['sl-foam', 'M78 0Q96 8 84 14Q100 22 82 28Q94 36 74 40'],
          ]}
        />
      ) : (
        many(look === 'monsoon' ? 3 : 7, 'sl-bit')
      )}
    </span>
  );
}

/** Plays once on the row that lost a mark. */
export function Wipe({ look }: { look: Look }) {
  return <span className={`sl-wipe sl-wipe--${look}`} aria-hidden="true" />;
}
