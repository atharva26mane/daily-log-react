// Snippets icons and the Polaroid camera, copied from the old IC object (index.html ~8673-8682) and the viewer
// stickers (~2105-2108). Colours are the old drawing's own (icons.tsx is an asset file for check-tokens).
import type { CSSProperties } from 'react';

export function Cam() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}
export function Img() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="1.6" />
      <path d="m21 15-4.5-4.5L5 21" />
    </svg>
  );
}
export function Bell() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    </svg>
  );
}
export function Drop() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3s6 6.2 6 10.5A6 6 0 0 1 6 13.5C6 9.2 12 3 12 3z" />
    </svg>
  );
}
export function Star() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
    </svg>
  );
}
export function Eye() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
export function Same() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" />
    </svg>
  );
}
export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h15" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}
export function GroupsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <circle cx="17.5" cy="9" r="2.5" />
      <path d="M16.5 14.2a5 5 0 0 1 4.5 5.3" />
    </svg>
  );
}

/** The big camera on the table (old IC.camera); #sn-flash blinks when a Polaroid comes out. */
export function Camera() {
  return (
    <svg viewBox="0 0 220 130" aria-hidden="true">
      <rect x="14" y="2" width="44" height="14" rx="5" fill="#40513B" />
      <circle cx="184" cy="9" r="8" fill="#E2763A" stroke="#40513B" strokeWidth="2.5" />
      <rect x="10" y="10" width="200" height="104" rx="20" fill="#FBF6EA" stroke="#40513B" strokeWidth="3" />
      <rect x="28" y="22" width="40" height="22" rx="6" fill="#E3B04B" stroke="#40513B" strokeWidth="2.5" />
      <rect x="11.5" y="82" width="197" height="7" fill="#E2763A" />
      <rect x="11.5" y="89" width="197" height="7" fill="#E3B04B" />
      <rect x="11.5" y="96" width="197" height="7" fill="#6FA8B8" />
      <circle cx="116" cy="52" r="36" fill="#2F4A38" stroke="#40513B" strokeWidth="3" />
      <circle cx="116" cy="52" r="27" fill="#40513B" />
      <circle cx="116" cy="52" r="18" fill="#6FA8B8" />
      <circle cx="108" cy="44" r="5" fill="#fff" fillOpacity=".65" />
      <circle id="sn-flash" cx="116" cy="52" r="34" fill="#fff" fillOpacity="0" opacity="0" />
      <rect x="38" y="106" width="144" height="9" rx="4.5" fill="#1F2B22" />
    </svg>
  );
}

/** Old inline style of "Delete snippet" (drawMine). */
export const DELETE_STYLE: CSSProperties = {
  background: 'transparent',
  color: '#B3402B',
  border: '1px solid rgba(179,64,43,.5)',
};
