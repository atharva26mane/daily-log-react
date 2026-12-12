// The Volcano and Himalaya themes colour many parts by hand for their dark scenery. Home and Water sit on light
// cards, so the old page switched those colour rules off there (and only there), once when the page opened: each
// rule that starts with body.theme-volcano or body.theme-himalaya gets ":not(.hx-home):not(.hx-water)". Sheets,
// History, the AI page and the lock screen keep their theme colours. Port of old index.html ~2934-2956 (`scopeThemes`).

/** Rules whose selector part matches this keep their theme colours everywhere (old `KEEP`). */
export const THEME_SCOPE_KEEP =
  /modal|overlay|sheet|history|hist-|p5-|chat|\.ai-|#ai|toast|tabbar|\.tab\b|auth|\.lk\b|onb|tree-view|\.tv-|lb-|leader|settings|set-|entry-|undo/;

const THEME = /body\.theme-(volcano|himalaya)(?![\w-])/;
const THEME_ALL = /body\.theme-(volcano|himalaya)(?![\w-])/g;

/** One selector list, scoped as the old `fix` did (split on every comma, like the old code). */
export function scopeThemeSelector(sel: string): { text: string; n: number } {
  let n = 0;
  const text = sel
    .split(',')
    .map((part) => {
      if (!THEME.test(part) || THEME_SCOPE_KEEP.test(part) || /:not\(\.hx-home\)/.test(part)) return part;
      n++;
      return part.replace(THEME_ALL, 'body.theme-$1:not(.hx-home):not(.hx-water)');
    })
    .join(',');
  return { text, n };
}

interface RuleLike {
  selectorText?: string;
  cssRules?: ArrayLike<unknown>;
}

/**
 * Walks the style sheets (and rules nested in @media and the like) and rewrites each matching selector.
 * Returns how many selector parts were scoped. Running it again changes nothing (scoped parts are skipped).
 */
export function scopeThemes(sheets: ArrayLike<{ cssRules: ArrayLike<unknown> }>): number {
  let n = 0;
  const walk = (rules: ArrayLike<unknown> | undefined) => {
    Array.prototype.forEach.call(rules || [], (x: unknown) => {
      const r = x as RuleLike;
      if (r.cssRules && !r.selectorText) {
        walk(r.cssRules);
        return;
      }
      if (!r.selectorText || !/theme-(volcano|himalaya)/.test(r.selectorText)) return;
      const f = scopeThemeSelector(r.selectorText);
      if (f.text === r.selectorText) return;
      try {
        r.selectorText = f.text;
        n += f.n;
      } catch {
        /* the old code ignored a selector the browser refused */
      }
    });
  };
  Array.prototype.forEach.call(sheets, (sh: { cssRules: ArrayLike<unknown> }) => {
    try {
      walk(sh.cssRules);
    } catch {
      /* a sheet from another origin cannot be read */
    }
  });
  return n;
}
