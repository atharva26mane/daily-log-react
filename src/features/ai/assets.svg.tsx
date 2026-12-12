// SVG art of the AI page and the AI mark, copied from the old index.html (quick-sheet ~2543, ai-v2 ~12222,
// ai-v3 ~12513-12601). Colours here are the old asset colours (this file is an SVG asset file).
import type { ReactNode } from 'react';

/** Old window.__aiMark(cls): ring that turns around a four-point spark. */
export function AiMark({ cls }: { cls?: string }) {
  return (
    <span className={'ai-mark' + (cls ? ' ' + cls : '')} aria-hidden="true">
      <span className="am-ring"></span>
      <span className="am-core">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 1.5c.5 4.9 2.6 7.6 7.5 8.6v.8c-4.9 1-7 3.7-7.5 8.6h-.8c-.5-4.9-2.6-7.6-7.5-8.6v-.8c4.9-1 7-3.7 7.5-8.6z" />
        </svg>
      </span>
    </span>
  );
}

const S = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

/** v3 icons. */
export const IC = {
  back: (
    <S>
      <path d="m15 18-6-6 6-6" />
    </S>
  ),
  more: (
    <S>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </S>
  ),
  plan: (
    <S>
      <path d="M8 2v4M16 2v4" />
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M3 10h18" />
    </S>
  ),
  clear: (
    <S>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
    </S>
  ),
  gear: (
    <S>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
    </S>
  ),
  drop: (
    <S>
      <path d="M12 3c3 4 6 7.4 6 11a6 6 0 0 1-12 0c0-3.6 3-7 6-11z" />
    </S>
  ),
  bowl: (
    <S>
      <path d="M3 11h18a9 9 0 0 1-18 0zM7 7c0-1.5 1-2 1-3M12 7c0-1.5 1-2 1-3M17 7c0-1.5 1-2 1-3" />
    </S>
  ),
  sun: (
    <S>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </S>
  ),
  bell: (
    <S>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </S>
  ),
  list: (
    <S>
      <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
    </S>
  ),
  chart: (
    <S>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </S>
  ),
  check: (
    <S>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </S>
  ),
};
export type IcName = keyof typeof IC;

/** v2 starter icons (no aria-hidden in the old markup). */
export const START_IC: Record<string, ReactNode> = {
  sun: (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  repeat: (
    <svg viewBox="0 0 24 24">
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" />
      <path d="M21 13v2a3 3 0 0 1-3 3H3" />
    </svg>
  ),
  plate: (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  ),
  drop: (
    <svg viewBox="0 0 24 24">
      <path d="M12 3c3.2 4 6 7 6 10.5A6 6 0 0 1 6 13.5C6 10 8.8 7 12 3z" />
    </svg>
  ),
};

/** Chat input icons (static markup of #chat-modal). */
export const MicIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 19v3" />
    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
    <rect x="9" y="2" width="6" height="13" rx="3" />
  </svg>
);
export const SendIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z" />
    <path d="M6 12h16" />
  </svg>
);

/** Card colour by category (old COL). */
export const COL: Record<string, string> = {
  water: '#5bb8ff',
  food: '#ffb35c',
  todo: '#9d8cff',
  reminder: '#ff8a7a',
  medicines: '#4fd1a5',
  fibre: '#4fd1a5',
  gudlax: '#4fd1a5',
  plan: '#ffd166',
  action: '#c9cbd1',
  symptoms: '#ff8a7a',
  sleep: '#9d8cff',
  weight: '#ffd166',
  stool: '#c8a27a',
  notes: '#c9cbd1',
};

/** Chip icon and colour by the chip's words (old chipIcons). */
export function chipIcon(t: string): [IcName, string] | null {
  return /skip/i.test(t)
    ? null
    : /water|ml/i.test(t)
      ? ['drop', '#5bb8ff']
      : /plan|goal|kg|sleep/i.test(t)
        ? ['sun', '#ffd166']
        : /remind/i.test(t)
          ? ['bell', '#ff8a7a']
          : /yes/i.test(t)
            ? ['check', '#4fd1a5']
            : /log|what did/i.test(t)
              ? ['list', '#9d8cff']
              : /now|time/i.test(t)
                ? ['bell', '#ff8a7a']
                : ['chart', '#5bb8ff'];
}

/** The water glass; `y` is where the water stands (old glass()). */
export function Glass({ y, shownY }: { y: number; shownY: number }) {
  return (
    <svg className="v3-glass" viewBox="0 0 60 80" aria-hidden="true">
      <defs>
        <clipPath id="v3gc">
          <path d="M7 5h46l-5 67a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" />
        </clipPath>
        <linearGradient id="v3wg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9ad6ff" />
          <stop offset="1" stopColor="#2f7fe0" />
        </linearGradient>
      </defs>
      <g clipPath="url(#v3gc)">
        <g className="v3-liq" data-y={y.toFixed(1)} style={{ transform: 'translateY(' + shownY.toFixed(1) + 'px)' }}>
          <path
            className="v3-wave"
            d="M0 4 Q10 -2 20 4 T40 4 T60 4 T80 4 T100 4 V90 H0z"
            fill="url(#v3wg)"
            stroke="none"
          />
        </g>
      </g>
      <path
        d="M7 5h46l-5 67a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z"
        fill="none"
        stroke="rgba(160,170,185,.55)"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The ring to the day's goal (old ring()); `offset` is the shown dash offset. */
export function RingSvg({ C, to, offset }: { C: number; to: string; offset: string }) {
  return (
    <svg viewBox="0 0 66 66" aria-hidden="true">
      <circle cx="33" cy="33" r="27" fill="none" stroke="rgba(150,160,175,.18)" strokeWidth="6" />
      <circle
        className="v3-p"
        cx="33"
        cy="33"
        r="27"
        fill="none"
        stroke="#5bb8ff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={C.toFixed(1)}
        data-to={to}
        strokeDashoffset={offset}
        style={{ strokeDashoffset: offset }}
      />
    </svg>
  );
}

/** Analog clock of a reminder card (old clock()). `turned` = hands at their place. */
export function Clock({ t, turned }: { t: string; turned: boolean }) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  const h = m ? +m[1] : 9;
  const mi = m ? +m[2] : 0;
  const ha = (h % 12) * 30 + mi * 0.5 + 360;
  const ma = mi * 6 + 360;
  const ticks = [];
  for (let i = 0; i < 12; i++)
    ticks.push(
      <line
        key={i}
        x1="50"
        y1="10"
        x2="50"
        y2={i % 3 ? 14 : 17}
        stroke="rgba(160,170,185,.6)"
        strokeWidth={i % 3 ? 1.5 : 2.5}
        transform={'rotate(' + i * 30 + ' 50 50)'}
      />,
    );
  return (
    <svg className="v3-clock" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" fill="rgba(255,138,122,.10)" stroke="rgba(255,138,122,.55)" strokeWidth="2.5" />
      {ticks}
      <line
        className="v3-h"
        data-a={ha}
        style={turned ? { transform: 'rotate(' + ha + 'deg)' } : undefined}
        x1="50"
        y1="50"
        x2="50"
        y2="29"
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <line
        className="v3-m"
        data-a={ma}
        style={turned ? { transform: 'rotate(' + ma + 'deg)' } : undefined}
        x1="50"
        y1="50"
        x2="50"
        y2="18"
        stroke="#ff8a7a"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="50" cy="50" r="4" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Pill of a medicine / fibre / gudlax card. */
export const Pill = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <rect x="8" y="22" width="48" height="20" rx="10" fill="#e8fff6" stroke="none" />
    <path d="M32 22h14a10 10 0 0 1 0 20H32z" fill="#4fd1a5" stroke="none" />
    <rect x="13" y="25" width="13" height="4" rx="2" fill="#fff" stroke="none" />
  </svg>
);
