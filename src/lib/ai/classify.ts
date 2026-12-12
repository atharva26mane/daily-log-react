// Quick sorting of one line into a category, ported from the old index.html: `aiClassify` (~4276) and the
// AI part of `saveEntry` (~5430: local category first, then the AI with an 8 s limit; "unsure" or a bad
// answer asks you to pick; AI down falls back to keyword sorting).
import { categoryName, localCat, visibleCategories, type CategoryState } from '../categories/categories';
import { AI_TIMEOUT_MS, type AiClient } from './client';

/** The request body for sorting one line (Gemini-style body, sent through the `ai` Edge Function). */
export function classifyBody(text: string, st: CategoryState): { body: unknown; ids: string[] } {
  const vis = visibleCategories(st);
  const ids = vis.map((c) => c.id);
  const lines = vis
    .map(
      (c) =>
        '- ' +
        c.id +
        ': ' +
        c.name +
        (c.hint ? ' (' + c.hint + ')' : '') +
        ((st.keywords[c.id] || []).length ? '; words: ' + st.keywords[c.id].slice(0, 12).join(', ') : ''),
    )
    .join('\n');
  const prompt =
    "You sort one short personal diary line into ONE of the user's own categories. The line may mix English with Hindi or Marathi words (katori, paani, sambar, chapati).\n" +
    'Categories (answer with the id):\n' +
    lines +
    '\n' +
    'If the line fits none of them, or is too unclear, answer "unsure". Do not guess.\n' +
    'Line: "' +
    text.replace(/"/g, "'") +
    '"';
  return {
    ids,
    body: {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: { category: { type: 'STRING', enum: ids.concat('unsure') } },
          required: ['category'],
        },
      },
    },
  };
}

/** Read the sorting answer. A category id, or null with the reason set on the client ('unsure' or 'shape'). */
export function readClassifyAnswer(raw: string, ids: readonly string[], client: AiClient): string | null {
  let cat = '';
  try {
    const j = JSON.parse(raw) as { category?: unknown } | null;
    cat = j && typeof j.category === 'string' ? j.category.trim() : '';
  } catch {
    client.fail('shape', 'not valid JSON: ' + String(raw).slice(0, 60));
    return null;
  }
  if (ids.includes(cat)) return cat;
  if (cat === 'unsure') {
    client.fail('unsure', 'AI was unsure');
    return null;
  }
  client.fail('shape', 'unknown category "' + cat.slice(0, 30) + '"');
  return null;
}

/** Old aiClassify. */
export async function aiClassify(text: string, st: CategoryState, client: AiClient): Promise<string | null> {
  if (!client.hasAi()) return null;
  const { body, ids } = classifyBody(text, st);
  const raw = await client.generate(body, AI_TIMEOUT_MS);
  if (!raw) return null;
  return readClassifyAnswer(raw, ids, client);
}

export const SORT_ASK_MSG = "Didn't get that. Pick a category, then Save.";
export const SORT_FALLBACK_MSG = 'AI not available, used keyword sorting';

export type SaveSort =
  /** Save with this category. `toastAfter` is shown after the save, `toastBefore` before it. */
  | { save: true; cat: string; aiUsed: boolean; toastBefore?: string; toastAfter?: string }
  /** Do not save: lock the category picker and ask the user to pick. */
  | { save: false; lock: true; toast: string };

/**
 * The category part of Save in the Add entry sheet. Only new entries whose category was not picked by hand
 * are sorted (and only when AI is on); otherwise `selectedCat` (the keyword pick) is used as it is.
 */
export async function sortOnSave(args: {
  text: string;
  editing: boolean;
  manualLocked: boolean;
  selectedCat: string;
  st: CategoryState;
  client: AiClient;
}): Promise<SaveSort> {
  const { text, editing, manualLocked, st, client } = args;
  let cat = args.selectedCat;
  let aiUsed = false;
  let toastBefore: string | undefined;
  if (!editing && !manualLocked && client.hasAi()) {
    let pick = localCat(text, st);
    if (!pick) {
      pick = await aiClassify(text, st, client);
      if (pick) aiUsed = true;
      else if (client.lastWhy === 'unsure' || client.lastWhy === 'shape')
        return { save: false, lock: true, toast: SORT_ASK_MSG };
      else toastBefore = SORT_FALLBACK_MSG;
    }
    if (pick) cat = pick;
  }
  return {
    save: true,
    cat,
    aiUsed,
    toastBefore,
    toastAfter: aiUsed ? 'AI sorted into ' + categoryName(st, cat) : undefined,
  };
}
