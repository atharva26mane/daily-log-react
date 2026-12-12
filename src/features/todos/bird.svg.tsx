// The little bird on the "All done today" to-do card. Copied from the old `renderCard` (index.html ~7637).
// Colours are the old inline SVG's own (an asset file: check-tokens allows *.svg.tsx).
export const TdBird = () => (
  <span className="td-bird" aria-hidden="true">
    <svg viewBox="0 0 38 30">
      <path d="M6 20c3-9 12-12 20-9l7-4-3 7c2 3 1 7-2 9-6 4-16 4-22-3z" fill="#6f8f72" />
      <path d="M10 21c5 3 13 3 18-1" fill="none" stroke="#e9dfc2" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="27" cy="12" r="1.5" fill="#1d2a1d" />
      <path d="M33 8l5-1-4 4z" fill="#e2a24a" />
      <path d="M14 27v3M20 27v3" stroke="#6b5a3c" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  </span>
);
