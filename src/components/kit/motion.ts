// Motion helpers: the old kit's DS.anim / pop / enter / leave (design/components.js).
// All use the Web Animations API with the token durations. Under reduced motion they fade only,
// never move or scale. Where element.animate is missing (old WebViews, jsdom) they do nothing and
// leave() calls back at once.

export function reducedMotion(): boolean {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function cssVal(name: string): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  } catch {
    return '';
  }
}
/** A duration token in ms (e.g. '--dur-med' -> 220). */
export function cssMs(name: string, fallback: number): number {
  const v = cssVal(name);
  const n = parseFloat(v);
  if (!n && n !== 0) return fallback;
  return /ms$/.test(v) ? n : n * 1000;
}

export function anim(
  el: Element | null | undefined,
  frames: Keyframe[],
  opts: KeyframeAnimationOptions = {},
): Animation | null {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return null;
  return (el as HTMLElement).animate(frames, {
    duration: cssMs('--dur-med', 220),
    easing: cssVal('--ease-out') || 'ease-out',
    ...opts,
  });
}

/** Success pop: a short scale bounce (e.g. a number after logging). */
export function pop(el: Element | null | undefined): Animation | null {
  if (reducedMotion()) return anim(el, [{ opacity: 0.4 }, { opacity: 1 }], { duration: cssMs('--dur-med', 220) });
  return anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)', offset: 0.4 }, { transform: 'scale(1)' }], {
    duration: cssMs('--dur-slow', 380),
    easing: cssVal('--ease-spring') || 'ease-out',
  });
}

/** List item enter: rise a little and fade in, staggered. */
export function enter(els: Element | ArrayLike<Element> | null | undefined, opts: { stagger?: number } = {}): void {
  if (!els) return;
  const list = 'length' in els ? Array.from(els as ArrayLike<Element>) : [els as Element];
  const step = opts.stagger || 30;
  const r = reducedMotion();
  list.forEach((el, i) => {
    anim(
      el,
      r
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: 'translateY(8px)' },
            { opacity: 1, transform: 'none' },
          ],
      { duration: cssMs('--dur-med', 220), delay: i * step, fill: 'backwards' },
    );
  });
}

/** Leave: fade (and slide by dir px) out, then collapse the height, then call done. */
export function leave(el: HTMLElement, done?: () => void, dir = 0): void {
  const r = reducedMotion();
  const h = el.offsetHeight;
  const a = anim(
    el,
    r
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateX(' + dir + 'px)' },
        ],
    { duration: cssMs('--dur-med', 220), fill: 'forwards' },
  );
  const finish = () => {
    const b = anim(
      el,
      [
        { height: h + 'px' },
        { height: '0px', marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' },
      ],
      { duration: cssMs('--dur-med', 220), fill: 'forwards' },
    );
    if (b) b.onfinish = () => done && done();
    else if (done) done();
  };
  if (a) a.onfinish = finish;
  else finish();
}

/** Cancel the animations left on an element by leave() (fill: forwards). */
export function clearAnims(el: Element | null | undefined): void {
  if (el && typeof (el as HTMLElement).getAnimations === 'function') {
    (el as HTMLElement).getAnimations().forEach((a) => a.cancel());
  }
}
