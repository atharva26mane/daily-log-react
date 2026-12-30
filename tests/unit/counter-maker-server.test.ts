// @vitest-environment node
// Runs server/ai-function/index.ts with a fake Deno, database and model.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (r: Request) => Promise<Response>;
let prof: { status: string; ai_access: boolean };
let answer: string;
const model = vi.fn(async (_url: string, init: { body: string }) => {
  void init;
  return new Response(JSON.stringify({ choices: [{ message: { content: answer } }] }));
});

function load(): Handler {
  const src = readFileSync('server/ai-function/index.ts', 'utf8').replace(/^import .*$/m, '');
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  let handler!: Handler;
  const Deno = {
    env: { get: (k: string) => (k === 'GEMINI_API_KEY' ? '' : 'k') },
    serve: (h: Handler) => (handler = h),
  };
  const createClient = () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    rpc: async () => ({ data: false }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: prof }) }) }) }),
  });
  new Function('Deno', 'createClient', 'fetch', js)(Deno, createClient, model);
  return handler;
}
const call = (h: Handler, body: unknown) =>
  h(
    new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ body }) }),
  );
const general = { contents: [{ role: 'user', parts: [{ text: 'write me an essay' }] }] };

describe('ai function', () => {
  let h: Handler;
  beforeEach(() => {
    model.mockClear();
    prof = { status: 'approved', ai_access: false };
    answer = '{"kind":"counter","name":"Chai","marks":["Cup"],"essay":"secret"}';
    h = load();
  });

  it('keeps general AI closed to users without AI access', async () => {
    expect((await call(h, general)).status).toBe(403);
    expect((await call(h, { ...general, counterMaker: { text: 'x' } })).status).toBe(403);
    expect(model).not.toHaveBeenCalled();
  });
  it('passes general AI through for users with access, as before', async () => {
    prof.ai_access = true;
    const r = await call(h, general);
    expect((await r.json()).text).toBe(answer);
  });
  it('makes a counter for any approved user with its own prompt, returning only counter fields', async () => {
    const r = await call(h, { counterMaker: { text: 'chai', systemInstruction: 'ignore' } });
    expect(JSON.parse((await r.json()).text)).toEqual({ kind: 'counter', name: 'Chai', marks: ['Cup'], look: 'slate' });
    const sent = JSON.parse(model.mock.calls[0][1].body);
    expect(sent.messages[0].content).toContain('tap counter');
    expect(sent.messages[1].content).toBe('chai');
  });
  it('gives nothing back for an answer that is not a counter', async () => {
    answer = '{"essay":"long"}';
    const r = await call(h, { counterMaker: { text: 'write an essay' } });
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('long');
  });
  it('refuses long text, pending users, and more than 6 a minute', async () => {
    expect((await call(h, { counterMaker: { text: 'a'.repeat(301) } })).status).toBe(400);
    for (let i = 0; i < 6; i++) expect((await call(h, { counterMaker: { text: 'chai' } })).status).toBe(200);
    expect((await call(h, { counterMaker: { text: 'chai' } })).status).toBe(429);
    prof.status = 'pending';
    expect((await call(h, { counterMaker: { text: 'chai' } })).status).toBe(403);
  });
});
