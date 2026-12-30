import { describe, expect, it, vi } from 'vitest';
import {
  askAi,
  localEdit,
  localMake,
  makerBody,
  parseAnswer,
  pickMarks,
  type MakerDeps,
} from '../../src/lib/ai/counterMaker';
import { FEEDBACK_MAX, claudeText, featureRequestText, isRequest } from '../../src/lib/admin/feedback';
import { counterCheck } from '../../src/lib/track/counters';

const made = (t: string) => {
  const a = localMake(t);
  if (a.kind !== 'counter' && a.kind !== 'ask') throw new Error(t + ' -> ' + a.kind);
  expect(counterCheck(a.draft, [])).toBe('');
  return a.draft;
};

describe('rules on the phone', () => {
  it.each([
    ['I say too many bad words', 'Bad words'],
    ['mujhe gaali dena band karna hai', 'Bad words'],
    ['How much chai do I drink?', 'Chai'],
    ['sutta kam karna hai', 'Smoking'],
    ['did I go to the gym', 'Gym'],
    ['I want to stop looking at my phone', 'Phone checks'],
    ['count nail biting', 'Nail biting'],
    ['count my sneezes', 'Sneezes'],
    ['I want to stop cracking my knuckles', 'Cracking my knuckles'],
  ])('%s', (t, name) => expect(made(t).name).toBe(name));

  it.each([
    ['Count my steps in my pocket', 'steps'],
    ['take a photo of my food', 'photo'],
    ['track the distance I walk', 'location'],
    ['remind me to drink water', 'reminder'],
    ['how long am I on my phone, screen time', 'timer'],
    ['count my expenses in rupees', 'number'],
  ])('cannot: %s', (t, missing) => expect(localMake(t)).toEqual({ kind: 'cant', missing }));

  it('unsure for something else', () => expect(localMake('hello there')).toEqual({ kind: 'unsure' }));

  it('edits and picks', () => {
    const d = made('I say too many bad words');
    expect(localEdit('add a mark called Almost', d)?.marks).toEqual([...d.marks, 'Almost']);
    expect(localEdit('remove it came out', d)?.marks).toEqual(['Stopped myself']);
    expect(localEdit('call it Swearing', d)?.name).toBe('Swearing');
    expect(localEdit('change the look', d)?.look).toBe('tune');
    expect(localEdit('blah', d)).toBeNull();
    expect(pickMarks('both', d)).toEqual(d);
    expect(pickMarks('only when it comes out', d)?.marks).toEqual(['It came out']);
  });
});

describe('AI answers', () => {
  it('keeps only checked fields', () => {
    expect(parseAnswer('{"kind":"counter","name":"Chai","marks":["Cup"],"look":"x","html":"<b>"}')).toEqual({
      kind: 'counter',
      draft: { name: 'Chai', look: 'slate', marks: ['Cup'] },
    });
    expect(parseAnswer('{"kind":"cant","missing":"<script>"}')).toEqual({ kind: 'cant', missing: 'other' });
  });
  it.each([
    'nope',
    'null',
    '{"kind":"run","name":"a","marks":["b"]}',
    '{"kind":"counter","name":"","marks":["b"]}',
    '{"kind":"counter","name":"a","marks":["1","2","3","4","5"]}',
    '{"kind":"counter","name":"a","marks":[{}]}',
    '{"kind":"counter","name":"a","marks":["aaaaaaaaaaaaaaaaaaaaa"]}',
  ])('rejects %s', (raw) => expect(parseAnswer(raw)).toBeNull());

  const deps = (over: Partial<MakerDeps>): MakerDeps => ({
    online: true,
    aiOn: false,
    generate: vi.fn(async () => null),
    server: vi.fn(async () => ({})),
    ...over,
  });
  const good = '{"kind":"ask","name":"Chai","marks":["Cup","No"]}';

  it('uses the normal path with AI access, the narrow mode without', async () => {
    const a = deps({ aiOn: true, generate: vi.fn(async () => good) });
    expect((await askAi({ text: 'chai' }, a))?.kind).toBe('ask');
    expect(a.server).not.toHaveBeenCalled();
    expect(a.generate).toHaveBeenCalledWith(makerBody({ text: 'chai' }), 8000);
    const b = deps({ server: vi.fn(async () => ({ text: good })) });
    expect((await askAi({ text: 'chai', asked: true }, b))?.kind).toBe('counter');
    expect(b.server).toHaveBeenCalledWith({ counterMaker: { text: 'chai', asked: true, current: undefined } }, 8000);
    expect(b.generate).not.toHaveBeenCalled();
  });
  it('gives null offline, not allowed, or on a throw', async () => {
    const off = deps({ online: false });
    expect(await askAi({ text: 'x' }, off)).toBeNull();
    expect(off.server).not.toHaveBeenCalled();
    expect(await askAi({ text: 'x' }, deps({ server: async (): Promise<{ text?: string }> => ({}) }))).toBeNull();
    expect(await askAi({ text: 'x' }, deps({ server: () => Promise.reject(new Error('x')) }))).toBeNull();
  });
});

describe('feature requests', () => {
  it('is marked, fits, and carries no name in the copy', () => {
    const m = featureRequestText('count steps '.repeat(300), 'It needs the step sensor.');
    expect(m.length).toBeLessThanOrEqual(FEEDBACK_MAX);
    expect(m.endsWith('It needs the step sensor.')).toBe(true);
    expect(isRequest({ message: m })).toBe(true);
    expect(isRequest({ message: 'The app is nice' })).toBe(false);
    expect(claudeText({ message: m })).toMatch(/^NEW FEATURE REQUEST/);
  });
});
