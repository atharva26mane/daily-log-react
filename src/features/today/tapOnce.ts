// Double-tap safety: a second tap on the same button right after the first one does nothing.
const last = new WeakMap<Element, number>();
export const TAP_GAP_MS = 700;

export function tooSoon(el: Element, at: number = performance.now()): boolean {
  const t = last.get(el);
  if (t !== undefined && at - t < TAP_GAP_MS) return true;
  last.set(el, at);
  return false;
}
