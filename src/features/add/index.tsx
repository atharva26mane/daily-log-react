// The + sheet ('add'), Add / Edit entry ('entry'), and two things every sheet uses: drag down to close and
// "sheets follow the keyboard" (old ~7162-7207 and ~7379-7393). Always mounted while the app is open.
import { useEffect } from 'react';
import { ui } from '../../app/ui';
import { EntrySheet } from './EntrySheet';
import { QuickSheet } from './QuickSheet';

export type { EntryArg } from './EntrySheet';

const CLOSE_BTNS =
  '#cancel-entry-btn, #settings-close-btn, #insights-close-btn, #cats-close-btn, #adm-close, #fb-close, #rem-close';

/** Close the sheet that was dragged down: its own close button, else the top open sheet. */
function closeOf(ov: Element) {
  const b = ov.querySelector<HTMLElement>(CLOSE_BTNS);
  if (b) {
    b.click();
    return;
  }
  const top = ui.openNames().at(-1);
  if (top) ui.close(top);
}
function scrolledInside(t: Node | null, sheet: Element): boolean {
  for (let n = t as Element | null; n && n !== sheet; n = n.parentNode as Element | null)
    if (n.scrollTop > 0) return true;
  return sheet.scrollTop > 0;
}

interface Drag {
  sheet: HTMLElement;
  ov: Element;
  x: number;
  y: number;
  t: number;
  on: boolean;
  dy: number;
}

/** Drag a sheet down to close it (old ~7163-7207). */
function useDragToClose() {
  useEffect(() => {
    let drag: Drag | null = null;
    const start = (e: TouchEvent) => {
      const tg = e.target as Element | null;
      const sheet = tg && tg.closest ? (tg.closest('.overlay.open .sheet') as HTMLElement | null) : null;
      if (!sheet || e.touches.length !== 1 || sheet.closest('#settings-modal.as-page')) {
        drag = null;
        return;
      }
      if (tg!.closest('input, select, textarea, button, a, label')) {
        drag = null;
        return;
      }
      if (scrolledInside(tg, sheet)) {
        drag = null;
        return;
      }
      drag = {
        sheet,
        ov: sheet.closest('.overlay')!,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        t: Date.now(),
        on: false,
        dy: 0,
      };
    };
    const move = (e: TouchEvent) => {
      if (!drag) return;
      const t = e.touches[0];
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dy) < 8) return;
        if (dy < 0 || Math.abs(dx) > Math.abs(dy)) {
          drag = null;
          return;
        }
        drag.on = true;
        drag.sheet.style.animation = 'none';
        drag.sheet.style.transition = 'none';
      }
      e.preventDefault();
      drag.dy = Math.max(0, dy);
      drag.sheet.style.transform = 'translateY(' + drag.dy + 'px)';
    };
    const end = () => {
      if (!drag || !drag.on) {
        drag = null;
        return;
      }
      const d = drag;
      drag = null;
      const v = d.dy / Math.max(1, Date.now() - d.t);
      const s = d.sheet;
      if (d.dy > 110 || v > 0.6) {
        s.style.transition = 'transform 200ms cubic-bezier(0.32,0.72,0,1)';
        s.style.transform = 'translateY(105%)';
        setTimeout(() => {
          closeOf(d.ov);
          s.style.transform = '';
          s.style.transition = '';
          s.style.animation = '';
        }, 190);
      } else {
        s.style.transition = 'transform 260ms cubic-bezier(0.32,0.72,0,1)';
        s.style.transform = 'translateY(0)';
        setTimeout(() => {
          s.style.transform = '';
          s.style.transition = '';
          s.style.animation = '';
        }, 270);
      }
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', end);
    };
  }, []);
}

/** Sheets follow the visible screen and never sit under the keyboard (old fit(), ~7379-7393). */
function useKeyboardFit() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // In the app the whole window shrinks for the keyboard, so compare with the tallest it has been at this width.
    let full = window.innerHeight;
    let width = window.innerWidth;
    const fit = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        full = 0;
      }
      full = Math.max(full, window.innerHeight);
      const kb = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const typing = !!document.activeElement?.matches(
        'textarea, input:not([type=checkbox], [type=radio], [type=range], [type=button])',
      );
      const on = kb > 90 || (typing && full - window.innerHeight > 90);
      document.documentElement.style.setProperty('--kb', kb > 90 ? kb + 'px' : '0px');
      document.body.classList.toggle('kb-open', on);
      if (!on) return;
      const log = document.getElementById('chat-log');
      if (log && ui.isOpen('ai')) log.scrollTop = log.scrollHeight;
      const a = document.activeElement as HTMLElement | null;
      if (a && a.closest && a.closest('.overlay.open') && a.id !== 'chat-input')
        setTimeout(() => {
          try {
            a.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } catch {
            /* ignore */
          }
        }, 120);
    };
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => {
      vv.removeEventListener('resize', fit);
      vv.removeEventListener('scroll', fit);
    };
  }, []);
}

export function AddLayer() {
  useDragToClose();
  useKeyboardFit();
  return (
    <>
      <QuickSheet />
      <EntrySheet />
    </>
  );
}
