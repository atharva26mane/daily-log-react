// Typed text stays as a draft when a sheet closes, and goes when it is saved. Kept on this phone only, for this run
// of the app and the next; never for passwords or PINs.
import { useState } from 'react';
import { DRAFT_PREFIX } from '../../lib/storage/drafts';
import { lsDel, lsGet, lsSet } from '../../lib/storage/local';

const key = (name: string) => DRAFT_PREFIX + name;
export const readDraft = (name: string): string => lsGet(key(name)) || '';
export function saveDraft(name: string, text: string): void {
  if (text.trim()) lsSet(key(name), text);
  else lsDel(key(name));
}
export const clearDraft = (name: string): void => saveDraft(name, '');

/** useState that survives closing the sheet. Call clear() after saving. */
export function useDraft(name: string, initial = '') {
  const [value, set] = useState(() => readDraft(name) || initial);
  return [
    value,
    (v: string) => {
      set(v);
      saveDraft(name, v);
    },
    () => {
      set('');
      clearDraft(name);
    },
  ] as const;
}
