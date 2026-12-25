// What every world must pass on any day, size and setting (edge.spec.ts).
import { expect, type Page } from '@playwright/test';

/** Page errors and console errors of the app itself (the network is blocked on purpose in these specs). */
export function watchErrors(page: Page): string[] {
  const out: string[] = [];
  page.on('pageerror', (e) => out.push('page: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/supabase|ERR_FAILED|ERR_INTERNET|Failed to load resource/.test(m.text()))
      out.push('console: ' + m.text().slice(0, 300));
  });
  return out;
}

/**
 * The faults seen on the page now, in words: text over text, text or buttons outside the page or behind the tab bar
 * at the end, sideways scrolling, "NaN" and friends. `root` = the scene (#world or #world-water).
 */
export function layoutFaults(page: Page, root = '#world'): Promise<string[]> {
  return page.evaluate((sel) => {
    const bad: string[] = [];
    const R = document.querySelector<HTMLElement>(sel);
    if (!R) return ['no ' + sel];
    window.scrollTo(0, document.documentElement.scrollHeight);
    const side = document.documentElement.scrollWidth - innerWidth;
    if (side > 0) bad.push('scrolls sideways by ' + side);
    const edge = R.getBoundingClientRect();
    const seen = (e: Element) => {
      if (e.closest('[aria-hidden="true"], [hidden], .ds-scrim')) return false;
      return (e as HTMLElement).checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    // each block of text: the box around its lines, trimmed a little, cut where its parents cut it
    type Box = { el: Element; t: string; l: number; r: number; u: number; d: number };
    const boxes = new Map<Element, Box>();
    const w = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent!.trim() || !seen(n.parentElement!)) continue;
      let el = n.parentElement!;
      while (el !== R && getComputedStyle(el).display === 'inline') el = el.parentElement!;
      const g = document.createRange();
      g.selectNodeContents(n);
      for (const q of Array.from(g.getClientRects())) {
        if (q.width < 1) continue;
        const trim = q.height * 0.2;
        let [l, r, u, d] = [q.left, q.right, q.top + trim, q.bottom - trim];
        for (let p: Element | null = n.parentElement; p && p !== R; p = p.parentElement) {
          const o = getComputedStyle(p);
          if (o.overflowX === 'visible' && o.overflowY === 'visible') continue;
          const c = p.getBoundingClientRect();
          l = Math.max(l, c.left);
          r = Math.min(r, c.right);
          u = Math.max(u, c.top);
          d = Math.min(d, c.bottom);
        }
        if (r - l < 1 || d - u < 1) continue;
        const b = boxes.get(el);
        if (!b) boxes.set(el, { el, t: el.textContent!.trim().slice(0, 40), l, r, u, d });
        else Object.assign(b, { l: Math.min(b.l, l), r: Math.max(b.r, r), u: Math.min(b.u, u), d: Math.max(b.d, d) });
      }
    }
    const all = [...boxes.values()];
    all.forEach((a, i) => {
      if (a.l < edge.left - 1 || a.r > edge.right + 1) bad.push('outside the page: "' + a.t + '"');
      if (/\b(NaN|undefined|null|Infinity)\b|\[object/.test(a.el.textContent!)) bad.push('broken value: "' + a.t + '"');
      for (const b of all.slice(i + 1)) {
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const y = Math.min(a.d, b.d) - Math.max(a.u, b.u);
        if (x > 2 && y > 2) bad.push(`over each other: "${a.t}" and "${b.t}" ${Math.round(x)}x${Math.round(y)}`);
      }
    });
    // scrolled to the end: the last things are above the tab bar
    const bar = document.querySelector('#tabbar')!.getBoundingClientRect().top;
    for (const b of all) if (b.d > bar + 1) bad.push('behind the tab bar: "' + b.t + '"');
    for (const b of Array.from(R.querySelectorAll('button')))
      if (seen(b) && b.getBoundingClientRect().bottom > bar + 1)
        bad.push('button behind the tab bar: "' + (b.getAttribute('aria-label') || b.textContent) + '"');
    window.scrollTo(0, 0);
    return [...new Set(bad)];
  }, root);
}

/** Names, sizes, ids. `min` = the smallest side of a tap target in real px. */
export function a11yFaults(page: Page, min = 44, root = '#world'): Promise<string[]> {
  return page.evaluate(
    async ([sel, least]) => {
      const bad: string[] = [];
      const R = document.querySelector<HTMLElement>(sel as string)!;
      const ids = new Map<string, number>();
      document.querySelectorAll('[id]').forEach((e) => ids.set(e.id, (ids.get(e.id) || 0) + 1));
      ids.forEach((n, id) => n > 1 && bad.push(`id "${id}" is there ${n} times`));
      const said = (e: Element): string => {
        const c = e.cloneNode(true) as Element;
        c.querySelectorAll('[aria-hidden="true"], [hidden]').forEach((x) => x.remove());
        const alt = Array.from(c.querySelectorAll('img[alt], [aria-label]')).map(
          (x) => x.getAttribute('alt') || x.getAttribute('aria-label') || '',
        );
        return (c.textContent + alt.join(' ')).trim();
      };
      const S = 'button, a[href], input, [role="button"], [role="checkbox"], [role="switch"], [tabindex]';
      for (const e of Array.from(R.querySelectorAll<HTMLElement>(S))) {
        if (e.tabIndex < 0 && e.closest('[aria-hidden="true"]')) continue;
        if (e.closest('[hidden], .ds-scrim') || !e.checkVisibility({ visibilityProperty: true })) continue;
        const by = e.getAttribute('aria-labelledby');
        const name =
          e.getAttribute('aria-label')?.trim() ||
          (by && document.getElementById(by)?.textContent?.trim()) ||
          said(e) ||
          (e as HTMLInputElement).labels?.[0]?.textContent?.trim();
        const who = e.id ? '#' + e.id : e.className + ' "' + (name || '') + '"';
        if (!name) bad.push('no name: ' + e.outerHTML.slice(0, 120));
        if (e.closest('[aria-hidden="true"]') && e.tabIndex >= 0)
          bad.push('hidden from readers but can be focused: ' + who);
        if (e.tabIndex > 0) bad.push('tabindex above 0: ' + who);
        if (e.tabIndex < 0) continue;
        const q = e.getBoundingClientRect();
        const need = (least as number) - 0.6;
        if (q.width >= need && q.height >= need) continue;
        // a larger area can come from ::before / ::after or a label: try the edges
        e.scrollIntoView({ block: 'center', behavior: 'instant' });
        const p = e.getBoundingClientRect();
        const [cx, cy] = [p.left + p.width / 2, p.top + p.height / 2];
        const h = need / 2 - 0.5;
        const own = (x: number, y: number) => {
          const hit = document.elementFromPoint(x, y);
          return !!hit && (e.contains(hit) || (hit.closest('label') as HTMLLabelElement | null)?.control === e);
        };
        const [x1, x2] = p.width >= need ? [cx, cx] : [cx - h, cx + h];
        const [y1, y2] = p.height >= need ? [cy, cy] : [cy - h, cy + h];
        if (!(own(x1, cy) && own(x2, cy) && own(cx, y1) && own(cx, y2)))
          bad.push(`small (${Math.round(p.width)}x${Math.round(p.height)}): ${who}`);
      }
      window.scrollTo(0, 0);
      return [...new Set(bad)];
    },
    [root, min] as const,
  );
}

/** Animations that run now inside the scene. */
export const moving = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (a) => a.playState === 'running' && (a.effect as KeyframeEffect).target?.closest('#world, #world-water'),
        )
        .map((a) => {
          const t = (a.effect as KeyframeEffect).target!;
          return (a as CSSAnimation).animationName + ' on ' + (t.getAttribute('class') || t.tagName);
        }).length,
  );

/** Starts the app again with these saved values (put in before the app's own code runs, so nothing saves over them). */
export async function restart(page: Page, put: Record<string, string>) {
  await page.addInitScript(() => {
    const p = sessionStorage.getItem('e2e-put');
    sessionStorage.removeItem('e2e-put');
    if (p) for (const [k, v] of Object.entries(JSON.parse(p) as Record<string, string>)) localStorage.setItem(k, v);
  });
  await page.evaluate((v) => sessionStorage.setItem('e2e-put', v), JSON.stringify(put));
  await page.reload();
}

/** What is saved for today, in ml, worked out here on its own. */
export const savedMl = (page: Page, day = '2026-12-24') =>
  page.evaluate((k) => {
    const list = (JSON.parse(localStorage.getItem('daily_log_data_v1') || '{}')[k] || []) as {
      cat: string;
      text: string;
    }[];
    return list.reduce((n, e) => n + (e.cat === 'water' ? parseInt(e.text.replace(/\D/g, '')) || 0 : 0), 0);
  }, day);
export const shownMl = async (page: Page) => Number((await page.locator('#wd-ml').innerText()).replace(/[^\d]/g, ''));
export const expectMl = (page: Page, ml: number) =>
  expect.poll(() => shownMl(page), { message: 'the big number' }).toBe(ml);

/** The app goes to the background; `meanwhile` runs in the page; it comes back. */
export async function background(page: Page, meanwhile: () => void = () => {}) {
  const set = (s: string) =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, s);
  await set('hidden');
  await page.evaluate(meanwhile);
  await set('visible');
}
