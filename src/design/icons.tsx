// Shared SVG icons, same paths as the old app. (Brand colours of the Google logo are allowed here.)
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = { viewBox: '0 0 24 24', 'aria-hidden': true } as const;

export const IconHome = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
  </svg>
);
export const IconDrop = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 3.5s-6 6.6-6 10.9A6 6 0 0 0 18 14.4C18 10.1 12 3.5 12 3.5z" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconHistory = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4.5V9H8" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const IconSettings = (p: P) => (
  <svg {...base} {...p}>
    <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const IconGoogle = (p: P) => (
  <svg {...base} {...p}>
    <path
      fill="#4285F4"
      d="M23 12.27c0-.8-.07-1.56-.2-2.3H12v4.35h6.17a5.3 5.3 0 0 1-2.3 3.47v2.88h3.7C21.8 18.7 23 15.7 23 12.27z"
    />
    <path
      fill="#34A853"
      d="M12 23.5c3.1 0 5.7-1.03 7.6-2.8l-3.7-2.88c-1.03.7-2.35 1.1-3.9 1.1-3 0-5.5-2.02-6.4-4.75H1.8v2.97A11.5 11.5 0 0 0 12 23.5z"
    />
    <path fill="#FBBC05" d="M5.6 14.17a6.9 6.9 0 0 1 0-4.34V6.86H1.8a11.5 11.5 0 0 0 0 10.28l3.8-2.97z" />
    <path
      fill="#EA4335"
      d="M12 5.08c1.7 0 3.2.58 4.4 1.72l3.3-3.3A11.4 11.4 0 0 0 12 .5C7.5.5 3.7 3.1 1.8 6.86l3.8 2.97C6.5 7.1 9 5.08 12 5.08z"
    />
  </svg>
);
