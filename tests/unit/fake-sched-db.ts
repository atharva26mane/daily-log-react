// A fake Supabase client for the website alerts schedule: records delete(...).eq()... and insert() calls.
import type { DbFilter, SchedDb, SchedRow } from '../../src/lib/reminders/webSchedule';

export interface Call {
  op: 'delete' | 'insert';
  table: string;
  eq?: [string, unknown][];
  gt?: [string, unknown];
  rows?: SchedRow[];
}

/** A fake Supabase client that records delete(...).eq()... and insert() calls. */
export function fakeDb(fail: { delete?: boolean; insert?: boolean } = {}) {
  const calls: Call[] = [];
  const db: SchedDb = {
    from(table) {
      return {
        delete() {
          const c: Call = { op: 'delete', table, eq: [] };
          calls.push(c);
          // a real promise that also has .eq(), like the Supabase filter builder
          const f: DbFilter = Object.assign(Promise.resolve({ error: fail.delete ? { message: 'no' } : null }), {
            eq(col: string, v: unknown) {
              c.eq!.push([col, v]);
              return f;
            },
            gt(col: string, v: unknown) {
              c.gt = [col, v];
              return f;
            },
          });
          return f;
        },
        insert(rows) {
          calls.push({ op: 'insert', table, rows });
          return Promise.resolve({ error: fail.insert ? { message: 'no' } : null });
        },
      };
    },
  };
  return { db, calls };
}
