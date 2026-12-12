// Drawing colours of the water screens (canvas water, SVG pictures, dots and swatches), copied from the old app.
// Kept with the SVG drawings (this file is an SVG asset file for the colour check).
export const WC = {
  simFill: '#7fa9bd',
  simWave: '#a9c8d6',
  simLine: 'rgba(255,255,255,0.45)',
  simWhite: (a: string) => 'rgba(255,255,255,' + a + ')',
  simBubble: 'rgba(255,255,255,0.35)',
  /** pull-down day timeline dots */
  dot: { water: '#5f97b4', food: '#c98a5e', plan: '#9dc08b', todo: '#40513b', rem: '#b99470' } as Record<
    string,
    string
  >,
  dotDefault: '#a9b388',
  /** urine chips of the plan sheet */
  uClear: '#f3f1d8',
  uPale: '#f1df7a',
  uDark: '#c98f1c',
  /** bottle pace picture */
  bpBack: 'rgba(79,157,184,0.10)',
  bpFill: '#4f9db8',
  bpLine: '#2f3e2f',
  /** sparkles (old __glimmer) */
  glim: ['#ffd27a', '#ff8a5c', '#7ee0c3', '#6aa8ff', '#c48bff', '#ffffff'],
  /** crab */
  crabMouth: '#5b2f22',
  crabZ: '#526247',
} as const;
