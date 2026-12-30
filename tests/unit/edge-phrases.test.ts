import { describe, expect, it } from 'vitest';
import { dayRefusal } from '../../src/lib/ai/chat';
import { isCrisis } from '../../src/lib/ai/crisis';
import { askAi, editTooLong, localMake, parseAnswer } from '../../src/lib/ai/counterMaker';

describe('day words', () => {
  it.each([
    'meeting tomorrow at 5',
    'I have an exam tomorrow',
    'how much water did I drink last Monday?',
    'what did I eat 2 days ago',
    'show my logs from last week',
    'pay rent on monday',
    'every monday gym at 7',
    'ate sunday special thali',
    'move buy bananas to tomorrow',
  ])('is not refused: %s', (t) => expect(dayRefusal(t)).toBeNull());
  it.each(['2 days ago I drank tea', 'I will have dal tomorrow', 'had rice last monday', '300 ml 3 days ago'])(
    'is refused: %s',
    (t) => expect(dayRefusal(t)).not.toBeNull(),
  );
});

describe('crisis words', () => {
  it.each([
    'I want to die',
    'mujhe jeena nahi hai',
    'jeene ka mann nahi',
    'khudkushi',
    'marna chahta hu',
    'I hurt myself',
  ])('is caught: %s', (t) => expect(isCrisis(t)).toBe(true));
  it.each(['cut myself a slice of cake', 'hurt myself at gym', 'I am dying of laughter', 'want to die of hunger'])(
    'is an everyday line: %s',
    (t) => expect(isCrisis(t)).toBe(false),
  );
});

describe('private urges', () => {
  const urge = { kind: 'counter', draft: { name: 'Urge control', look: 'slate', marks: ['Resisted', 'Gave in'] } };
  it.each(['I want to control my urge of masturbating', 'masterbation', 'I watch too much porn', 'control my urges'])(
    'gets a neutral counter: %s',
    (t) => expect(localMake(t)).toEqual(urge),
  );
  it('keeps other habits', () => {
    expect(localMake('I have an urge to smoke')).toMatchObject({ draft: { name: 'Smoking' } });
    expect(localMake('count muthiya')).toMatchObject({ draft: { name: 'Muthiya' } });
  });
  it('is not sent to the AI, and an AI answer with such words is replaced', async () => {
    const generate = async () => {
      throw new Error('called');
    };
    expect(await askAi({ text: 'stop porn' }, { online: true, aiOn: true, generate, server: generate })).toBeNull();
    expect(parseAnswer('{"kind":"counter","name":"Masturbation Count","marks":["With porn"]}')).toEqual(urge);
  });
});

it('a typed name or mark that is too long is refused, not cut', () => {
  expect(editTooLong('call it ' + 'a'.repeat(31))).toMatch(/30/);
  expect(editTooLong('add ' + 'a'.repeat(21))).toMatch(/20/);
  expect(editTooLong('add Almost')).toBe('');
});
