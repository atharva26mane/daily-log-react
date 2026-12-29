// Admin side of feedback: load all rows (newest first) each time the admin panel opens, delete one and reload.
// Ports `loadFb` and the #adm-fb click handler (old index.html ~6850-6864). The rows stay on screen between opens,
// like the old innerHTML did, until the next load replaces them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { showToast } from '../../components/kit';
import { supabaseDb } from '../../lib/admin/db';
import { deleteFeedback, loadFeedback, type FbRow } from '../../lib/admin/feedback';
import { getSupabase } from '../../lib/supabase/client';

/** 'loading' before the first load, 'error' when it failed, else the rows. */
export type FbList = 'loading' | 'error' | FbRow[];

const db = () => supabaseDb(getSupabase());

let reload = () => {};
/** "Try again" under a list that did not load. */
export const retryFeedback = () => reload();

export function useAdminFeedback(open: boolean) {
  const [list, setList] = useState<FbList>('loading');
  const load = useCallback(async () => {
    let r: FbRow[] | null = null;
    try {
      r = await loadFeedback(db());
    } catch {
      r = null;
    }
    setList(r || 'error');
    return r;
  }, []);
  const deleting = useRef(new Set<string>());
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  const remove = useCallback(
    async function del(id: string): Promise<void> {
      if (deleting.current.has(id)) return;
      deleting.current.add(id);
      try {
        await deleteFeedback(db(), id);
      } catch {
        /* the list reloads either way */
      }
      const rows = await load();
      deleting.current.delete(id);
      if (!rows || rows.some((f) => f.id === id))
        showToast('Could not delete', { action: 'Try again', onAction: () => void del(id) });
    },
    [load],
  );
  const retry = useCallback(() => {
    setList('loading');
    void load();
  }, [load]);
  useEffect(() => {
    reload = retry;
  }, [retry]);
  return { list, remove, retry };
}
