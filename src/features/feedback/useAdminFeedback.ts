// Admin side of feedback: load all rows (newest first) each time the admin panel opens, delete one and reload.
// Ports `loadFb` and the #adm-fb click handler (old index.html ~6850-6864). The rows stay on screen between opens,
// like the old innerHTML did, until the next load replaces them.
import { useCallback, useEffect, useState } from 'react';
import { supabaseDb } from '../../lib/admin/db';
import { deleteFeedback, loadFeedback, type FbRow } from '../../lib/admin/feedback';
import { getSupabase } from '../../lib/supabase/client';

/** 'loading' before the first load, 'error' when it failed, else the rows. */
export type FbList = 'loading' | 'error' | FbRow[];

const db = () => supabaseDb(getSupabase());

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
  }, []);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteFeedback(db(), id);
      } catch {
        /* the list reloads either way */
      }
      await load();
    },
    [load],
  );
  return { list, remove };
}
