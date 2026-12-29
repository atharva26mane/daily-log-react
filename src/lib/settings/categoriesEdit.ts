// Settings > Categories sheet: rename, hide, delete your own, add one. Ports the categories modal handlers
// (old index.html ~5978-6033). Pure: each returns the new SETTINGS (and data for delete); the caller saves.
import { categoryState } from '../categories/categories';
import type { AllData, Settings } from '../storage/types';

export const CAT_NAME_MAX = 24;

/** The show/hide switch (water has none). */
export function setCatHidden(s: Settings, id: string, show: boolean): Settings {
  const h = (s.catHidden || []).filter((x) => x !== id);
  if (!show) h.push(id);
  return { ...s, catHidden: h };
}

/** Another category already has this name (any case). */
export function nameTaken(s: Settings, id: string, value: string): boolean {
  const v = value.trim().slice(0, CAT_NAME_MAX).toLowerCase();
  return !!v && categoryState(s).categories.some((c) => c.id !== id && c.name.toLowerCase() === v);
}

/** Typing in a name box: trimmed, max 24; empty goes back to the built-in name; a taken name changes nothing. */
export function renameCat(s: Settings, id: string, value: string): Settings {
  if (nameTaken(s, id, value)) return s;
  const v = value.trim().slice(0, CAT_NAME_MAX);
  const names = { ...(s.catNames || {}) };
  if (v) names[id] = v;
  else delete names[id];
  return { ...s, catNames: names };
}

export function deleteConfirmText(name: string | undefined): string {
  return 'Delete "' + (name || 'this category') + '"? Its entries move to Notes.';
}

/** After the confirm: entries of that category move to notes, and the category goes away. */
export function deleteCat(data: AllData, s: Settings, id: string): { data: AllData; settings: Settings } {
  const next: AllData = {};
  Object.keys(data).forEach((k) => {
    next[k] = (data[k] || []).map((en) => (en.cat === id ? { ...en, cat: 'notes' } : en));
  });
  return { data: next, settings: { ...s, catCustom: (s.catCustom || []).filter((x) => x.id !== id) } };
}

export type AddCatResult = { ok: false; toast: string } | { ok: true; settings: Settings; toast: string };

/** "Add category": a name is needed and must be new; keywords split on commas (none: the name). */
export function addCat(
  s: Settings,
  name: string,
  keywords: string,
  color: string,
  rand: () => number = Math.random,
): AddCatResult {
  name = name.trim();
  if (!name) return { ok: false, toast: 'Give it a name first' };
  const cats = categoryState(s).categories;
  if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase()))
    return { ok: false, toast: 'That name already exists' };
  let kws = keywords
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (!kws.length) kws = [name.toLowerCase()];
  const id =
    'c_' +
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 10) +
    Math.floor(rand() * 900 + 100);
  return {
    ok: true,
    settings: { ...s, catCustom: (s.catCustom || []).concat([{ id, name, color, keywords: kws }]) },
    toast: 'Added ' + name,
  };
}
