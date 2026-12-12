// A tiny fake of the Supabase query builder for the admin and feedback UI tests:
// from(table).select(cols, opts?)[.eq()], .insert(v), .update(v).eq(), .delete().eq(). Every call is recorded.
export interface FakeCall {
  table: string;
  op: string;
  arg?: unknown;
  eq?: [string, string];
}
export type Reply = { data?: unknown; error?: { message: string } | null; count?: number };

export function fakeSupabase(reply: (c: FakeCall) => Reply) {
  const calls: FakeCall[] = [];
  const run = (c: FakeCall) => {
    calls.push(c);
    const r = reply(c);
    return Promise.resolve({ data: r.data ?? null, error: r.error ?? null, count: r.count ?? null });
  };
  // A thenable that only runs once: either when awaited directly or after .eq().
  const filter = (c: FakeCall) => {
    let p: Promise<unknown> | null = null;
    const go = () => (p ||= run(c));
    return {
      eq(col: string, v: string) {
        c.eq = [col, v];
        return go();
      },
      then(a?: (v: unknown) => unknown, b?: (e: unknown) => unknown) {
        return go().then(a, b);
      },
    };
  };
  const client = {
    from(table: string) {
      return {
        select: (arg: string) => filter({ table, op: 'select', arg }),
        insert: (arg: unknown) => run({ table, op: 'insert', arg }),
        update: (arg: unknown) => filter({ table, op: 'update', arg }),
        delete: () => filter({ table, op: 'delete' }),
      };
    },
  };
  return { client, calls };
}
