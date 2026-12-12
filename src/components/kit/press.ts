// Press state: the old kit's pressInit (design/components.js). Adds .is-pressed on pointer down so touch
// devices always show the pressed look (CSS does the drawing); removed on pointer up / cancel / leave.
// One set of listeners on document, added once when the kit is first imported.

export const PRESSABLE =
  '.ds-btn,.ds-icon-btn,.ds-fab,.ds-chip,.ds-tile,.ds-row-card,.ds-set-row,.ds-tab,.ds-day,.ds-stepper button,.ds-seg button,[data-press]';

let started = false;
export function initPress(doc: Document = document): void {
  if (started) return;
  started = true;
  let cur: Element | null = null;
  const up = () => {
    if (cur) {
      cur.classList.remove('is-pressed');
      cur = null;
    }
  };
  doc.addEventListener(
    'pointerdown',
    (e) => {
      const t = (e.target as Element | null)?.closest?.(PRESSABLE) as HTMLButtonElement | null;
      if (!t || t.disabled || t.getAttribute('aria-disabled') === 'true') return;
      cur = t;
      t.classList.add('is-pressed');
    },
    { passive: true },
  );
  doc.addEventListener('pointerup', up, { passive: true });
  doc.addEventListener('pointercancel', up, { passive: true });
  doc.addEventListener('pointerleave', up, { passive: true });
}
