// Icons, drop pictures and card colours of the old "Track signal" sheet (index.html 12958-12965, 13001-13037).
// Raw colours are the old asset colours (this is an SVG asset file).
import type { CSSProperties, ReactNode } from 'react';

const S = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);
export const SIC = {
  drop: (
    <S>
      <path d="M12 3.5s-6 6.6-6 10.9A6 6 0 0 0 18 14.4C18 10.1 12 3.5 12 3.5z" />
    </S>
  ),
  body: (
    <S>
      <circle cx="12" cy="5" r="2.5" />
      <path d="M6 21l2-7-3-4 7-2 7 2-3 4 2 7" />
    </S>
  ),
  mind: (
    <S>
      <path d="M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z" />
      <path d="M8.5 14.5s1.2 1.5 3.5 1.5 3.5-1.5 3.5-1.5" />
      <path d="M9 9.5h.01M15 9.5h.01" />
    </S>
  ),
  note: (
    <S>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </S>
  ),
  x: (
    <S>
      <path d="M6 6l12 12M18 6 6 18" />
    </S>
  ),
  ok: (
    <S>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </S>
  ),
  bulb: (
    <S>
      <path d="M9 18h6M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z" />
    </S>
  ),
};

export function DropSvg({ c }: { c: string }) {
  return (
    <svg viewBox="0 0 30 40" aria-hidden="true">
      <path
        d="M15 2C20 10 27 17 27 25.5A12 12 0 0 1 3 25.5C3 17 10 10 15 2z"
        fill={c}
        stroke="rgba(0,0,0,.14)"
        strokeWidth="1"
      />
      <ellipse cx="10.5" cy="25" rx="2.6" ry="4.6" fill="rgba(255,255,255,.55)" />
    </svg>
  );
}

const card = (tc: string, ti: string) => ({ '--tc': tc, '--ti': ti }) as CSSProperties;
/** --tc / --ti of the sheet's cards (theme tokens). */
export const TS_CARD = {
  water: card('var(--water-soft)', 'var(--cat-water)'),
  body: card('var(--warn-soft)', 'var(--cat-body)'),
  mind: card('var(--accent-soft)', 'var(--cat-mood)'),
  tips: card('var(--warn-soft)', 'var(--warn)'),
};
/** Sparkles from the tick after Save. */
export const TS_GLIM = ['#7ee0c3', '#6aa8ff', '#ffd27a'] as const;
