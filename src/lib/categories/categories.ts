// Your categories (rename, hide, add) and keyword sorting, ported 1:1 from the old index.html:
// `applyCategorySettings` (~3311), `escapeRegex`, `keywordMatches` (~3439), `detectCategory` (~3455),
// `matchedCats` (~3650) and `localCat` (~3659).
// The old code kept CATEGORIES / KEYWORDS / KEYWORD_PRIORITY as globals rebuilt from SETTINGS;
// here `categoryState(settings)` builds the same three things as one value.
import type { Settings } from '../storage/types';
import { BASE_CAT_COLORS, BASE_CATEGORIES, BASE_KEYWORDS, BASE_PRIORITY, FALLBACK_CAT_COLOR } from './base';

export interface Category {
  id: string;
  name: string;
  copyLabel: string;
  hint: string;
  hidden: boolean;
  custom?: true;
}

export interface CategoryState {
  /** Built-in first (in base order), then your own. Hidden ones are included with hidden: true. */
  categories: Category[];
  /** id -> keywords (built-in + your own). */
  keywords: Record<string, string[]>;
  /** Order in which keywords are tried: your own visible categories with keywords first, then the built-in ones. */
  priority: string[];
  /** id -> colour. */
  colors: Record<string, string>;
}

/** Feeling or cause words: such lines are left to the AI (old REL_RE). */
export const REL_RE = /\b(felt|feel|feeling|after|before|because|while|since|during|due to|made me|makes me)\b/i;

/** Old applyCategorySettings, as a pure function of SETTINGS. */
export function categoryState(settings: Settings): CategoryState {
  const names = settings.catNames || {};
  const hidden = settings.catHidden || [];
  const custom = settings.catCustom || [];
  const categories: Category[] = BASE_CATEGORIES.map((c) => ({
    ...c,
    name: names[c.id] || c.name,
    hidden: hidden.includes(c.id) && c.id !== 'water',
  })).concat(
    custom.map((c) => ({
      id: c.id,
      name: names[c.id] || c.name,
      copyLabel: (names[c.id] || c.name).toUpperCase(),
      hint: (c.keywords || []).join(', '),
      custom: true as const,
      hidden: hidden.includes(c.id),
    })),
  );
  const keywords: Record<string, string[]> = {};
  Object.keys(BASE_KEYWORDS).forEach((id) => {
    keywords[id] = BASE_KEYWORDS[id].slice();
  });
  const colors: Record<string, string> = { ...BASE_CAT_COLORS };
  custom.forEach((c) => {
    keywords[c.id] = (c.keywords || []).filter(Boolean);
    colors[c.id] = c.color || FALLBACK_CAT_COLOR;
  });
  const priority: string[] = [];
  custom.forEach((c) => {
    if (!hidden.includes(c.id) && (keywords[c.id] || []).length) priority.push(c.id);
  });
  BASE_PRIORITY.forEach((id) => priority.push(id));
  return { categories, keywords, priority, colors };
}

export function visibleCategories(st: CategoryState): Category[] {
  return st.categories.filter((c) => !c.hidden);
}
export function visibleIds(st: CategoryState): string[] {
  return visibleCategories(st).map((c) => c.id);
}
export function findCategory(st: CategoryState, id: string): Category | undefined {
  return st.categories.find((c) => c.id === id);
}
export function categoryName(st: CategoryState, id: string): string {
  const c = findCategory(st, id);
  return c ? c.name : id;
}
export function categoryColor(st: CategoryState, id: string): string {
  return st.colors[id] || FALLBACK_CAT_COLOR;
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Does `keyword` match `text`? "tab", "vsl", "sip" match whole words only; "kg" matches "65kg" and "65 kg";
 * other words match the start of a word ("burn" matches "burning").
 */
export function keywordMatches(text: string, keyword: string): boolean {
  const kw = keyword.toLowerCase();
  const esc = escapeRegex(kw);
  if (kw === 'tab' || kw === 'vsl' || kw === 'sip') return new RegExp(`\\b${esc}\\b`, 'i').test(text);
  if (kw === 'kg') return /(?:^|[^a-z])kg(?![a-z])/i.test(text);
  return new RegExp(`\\b${esc}`, 'i').test(text);
}

function targetFor(catId: string, clean: string): string {
  // "ice cream" never counts as the medicine "cream"
  return catId === 'medicines' ? clean.replace(/\bice\s+cream\b/g, ' ') : clean;
}

/** Category by keywords. Empty text or no match -> "food". */
export function detectCategory(text: string | null | undefined, st: CategoryState): string {
  const clean = (text || '').trim().toLowerCase();
  if (!clean) return 'food';
  for (const catId of st.priority) {
    const list = st.keywords[catId] || [];
    const target = targetFor(catId, clean);
    for (const kw of list) if (keywordMatches(target, kw)) return catId;
  }
  return 'food';
}

/** Every category whose keywords match this line, in priority order (detectCategory returns the first one). */
export function matchedCats(text: string | null | undefined, st: CategoryState): string[] {
  const clean = (text || '').trim().toLowerCase();
  const out: string[] = [];
  for (const catId of st.priority) {
    const target = targetFor(catId, clean);
    if ((st.keywords[catId] || []).some((kw) => keywordMatches(target, kw))) out.push(catId);
  }
  return out;
}

/** Category for quick sort: only when exactly one visible category matches (text <= 160, no feeling words). Else null. */
export function localCat(text: unknown, st: CategoryState): string | null {
  const t = String(text || '').trim();
  if (!t || t.length > 160 || REL_RE.test(t)) return null;
  const cats = matchedCats(t, st);
  if (cats.length !== 1) return null;
  const d = findCategory(st, cats[0]);
  return d && !d.hidden ? cats[0] : null;
}
