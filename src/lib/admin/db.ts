// The small part of a Supabase client that the admin and feedback helpers use (`from(table)...`).
// Defined here so the helpers take the client as a parameter and tests can pass a fake.

export interface DbError {
  message?: string;
}

export interface DbResult {
  data: unknown;
  error: DbError | null;
  count?: number | null;
}

export interface DbFilter extends PromiseLike<DbResult> {
  eq(column: string, value: string): PromiseLike<DbResult>;
}

export interface DbTable {
  select(columns: string, options?: { count?: 'exact'; head?: boolean }): DbFilter;
  insert(values: Record<string, unknown>): PromiseLike<DbResult>;
  update(values: Record<string, unknown>): DbFilter;
  delete(): DbFilter;
}

export interface DbClient {
  from(table: string): DbTable;
}

/** Minimal view of a SupabaseClient (`from` only). A real client fits this; checked by the adapter below. */
interface SupabaseLike {
  from(table: string): {
    select(columns: string, options?: { count?: 'exact'; head?: boolean }): unknown;
    insert(values: Record<string, unknown>): unknown;
    update(values: Record<string, unknown>): unknown;
    delete(): unknown;
  };
}

/**
 * Wrap a SupabaseClient as a DbClient. (Assigning the client straight to DbClient makes TypeScript give up with
 * "type instantiation is excessively deep", so the results are cast here once.)
 */
export function supabaseDb(sb: SupabaseLike): DbClient {
  return {
    from(table: string): DbTable {
      const q = sb.from(table);
      return {
        select: (c, o) => q.select(c, o) as DbFilter,
        insert: (v) => q.insert(v) as PromiseLike<DbResult>,
        update: (v) => q.update(v) as DbFilter,
        delete: () => q.delete() as DbFilter,
      };
    },
  };
}
