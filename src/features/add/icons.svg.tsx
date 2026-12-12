// Icons and tile colours of the + sheet, copied from the old index.html quick-sheet (~2545-2560) and the
// Track signal card (~12959). Colours here are the old asset colours (this file is an SVG asset file).
import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  drop: <path d="M12 3.5s-6 6.6-6 10.9A6 6 0 0 0 18 14.4C18 10.1 12 3.5 12 3.5z" />,
  pen: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>
  ),
  todo: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  bell: (
    <>
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5 11 15l4.5-5" />
    </>
  ),
  plan: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  snap: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="3" />
      <circle cx="12" cy="13" r="3.5" />
      <path d="M8 6l1.5-2h5L16 6" />
    </>
  ),
  tree: (
    <>
      <path d="M12 22v-6" />
      <path d="M12 3 5 13h4l-3 4h12l-3-4h4z" />
    </>
  ),
  mic: (
    <>
      <path d="M12 19v3" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <rect x="9" y="2" width="6" height="13" rx="3" />
    </>
  ),
  send: (
    <>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </>
  ),
  pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
};

export type QaIcon = keyof typeof P;

export function Ic({ n }: { n: QaIcon }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {P[n]}
    </svg>
  );
}

/** The Quick tiles: [action, label, icon, tile colour, icon colour]. */
export const TILES: readonly (readonly [string, string, QaIcon, string, string])[] = [
  ['water', 'Water', 'drop', '#e3f0f7', '#1f5f80'],
  ['entry', 'Entry', 'pen', '#eef0ef', '#111'],
  ['todo', 'To-do', 'todo', '#e9f3ea', '#2d6a3e'],
  ['reminder', 'Reminder', 'bell', '#f8ecdf', '#8e3d1c'],
  ['checkin', 'Check-in', 'check', '#ece9f7', '#4b3d8f'],
  ['plans', 'Plans', 'plan', '#eef0ef', '#111'],
  ['snippets', 'Snippets', 'snap', '#f6e6ec', '#8a2d50'],
  ['forest', 'Forest', 'tree', '#e9f3ea', '#2d6a3e'],
];
