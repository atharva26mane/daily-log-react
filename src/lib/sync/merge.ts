// Pure parts of the old sync (auth block ~6270). Do NOT "improve": the old app runs the same rules
// on the same Supabase row, so both apps must behave the same.
import type { AllData, Entry, Settings } from '../storage/types';

export interface CloudRow {
  data?: AllData | null;
  settings?: Settings | null;
  updated_at: string;
}

/** Old mergeFrom: add cloud entries whose id is missing locally; cloud settings win field by field. */
export function mergeFrom(
  local: { data: AllData; settings: Settings },
  row: CloudRow,
): { data: AllData; settings: Settings } {
  const data = local.data;
  const cd = row.data || {};
  Object.keys(cd).forEach((k) => {
    const c = cd[k] as Entry[] | unknown;
    const l = data[k];
    if (!Array.isArray(l)) {
      data[k] = c as Entry[];
      return;
    }
    if (!Array.isArray(c)) return;
    const ids: Record<string, 1> = {};
    l.forEach((e) => {
      if (e && e.id) ids[e.id] = 1;
    });
    (c as Entry[]).forEach((e) => {
      if (!e || !e.id || !ids[e.id]) l.push(e);
    });
  });
  const settings = Object.assign({}, local.settings, row.settings || {});
  return { data, settings };
}

/** Old replaceWith. */
export function replaceWith(row: CloudRow): { data: AllData; settings: Settings } {
  return { data: row.data || {}, settings: row.settings || {} };
}

export function hasData(data: AllData): boolean {
  return Object.keys(data).some((k) => Array.isArray(data[k]) && data[k].length > 0);
}

export type LoginAction = 'push-new' | 'merge-push' | 'replace' | 'push' | 'nothing';

/** Decision table of the old syncOnLogin / pull. */
export function decide(row: CloudRow | null, firstHere: boolean, lastSync: number, dirty: boolean): LoginAction {
  if (!row) return 'push-new';
  const cloudTs = Date.parse(row.updated_at);
  if (firstHere) return 'merge-push';
  if (cloudTs > lastSync) return dirty ? 'merge-push' : 'replace';
  return dirty ? 'push' : 'nothing';
}
