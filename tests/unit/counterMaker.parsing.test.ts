// The counter maker's AI answer: a valid-looking answer the counter rules refuse is shown as refused (no silent
// fallback), and trimmed names and marks are reported in notes.
import { describe, expect, it } from 'vitest';
import { askAi, parseAnswerDetail, type MakerDeps } from '../../src/lib/ai/counterMaker';

const deps = (text: string): MakerDeps => ({
  online: true,
  aiOn: true,
  generate: async () => text,
  server: async () => ({}),
});

describe('a refused AI answer is reported', () => {
  it.each([
    ['too many marks', '{"kind":"counter","name":"Chai","marks":["a","b","c","d","e"]}', 'It has 5 marks'],
    ['a mark too long', '{"kind":"counter","name":"Chai","marks":["aaaaaaaaaaaaaaaaaaaaa"]}', 'longer than 20 letters'],
    ['a name too long', '{"kind":"counter","name":"' + 'x'.repeat(31) + '","marks":["a"]}', 'longer than 30 letters'],
    ['two marks the same', '{"kind":"counter","name":"Chai","marks":["Cup","cup"]}', 'same name'],
  ])('%s is rejected with the reason', (_, raw, reason) => {
    const a = parseAnswerDetail(raw);
    expect(a).toMatchObject({ kind: 'rejected' });
    if (a?.kind === 'rejected') expect(a.reason).toContain(reason);
  });

  it('askAi returns the refusal, it does not fall back', async () => {
    const r = await askAi({ text: 'chai' }, deps('{"kind":"counter","name":"Chai","marks":["a","b","c","d","e"]}'));
    expect(r).toMatchObject({ kind: 'rejected' });
  });

  it('an answer that is not the answer shape still gives null (the phone rules may take over)', async () => {
    expect(await askAi({ text: 'chai' }, deps('not json'))).toBeNull();
  });
});

describe('trimmed names and marks are reported', () => {
  it('whitespace trimmed from the name and a mark is in notes', () => {
    const a = parseAnswerDetail('{"kind":"counter","name":" Chai ","marks":["Cup ", "Sip"]}');
    expect(a).toMatchObject({
      kind: 'counter',
      draft: { name: 'Chai', marks: ['Cup', 'Sip'] },
      notes: ['The name was trimmed to "Chai".', 'The mark was trimmed to "Cup".'],
    });
  });

  it('an empty mark is reported as left out', () => {
    const a = parseAnswerDetail('{"kind":"counter","name":"Chai","marks":["Cup","  "]}');
    expect(a).toMatchObject({ kind: 'counter', draft: { marks: ['Cup'] }, notes: ['An empty mark was left out.'] });
  });

  it('a clean answer has no notes', () => {
    const a = parseAnswerDetail('{"kind":"counter","name":"Chai","marks":["Cup"]}');
    expect(a && 'notes' in a).toBe(false);
  });
});
