import { beforeEach, describe, expect, it } from 'vitest';
import {
  addFact,
  editFact,
  forgetAll,
  isSensitive,
  listMemory,
  memAdd,
  memCtx,
  removeFact,
  setMemoryOn,
  summaryAdd,
} from '../../src/lib/ai/memory';
import { buildRecall, RECALL_MAX } from '../../src/lib/ai/recall';
import { chatContents, chatNeeds } from '../../src/lib/ai/prompt';
import { buildSiteState } from '../../src/lib/ai/siteState';
import { DEFAULT_UI } from '../../src/lib/ai/types';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

const NOW = new Date(2026, 11, 29, 14, 0);
const texts = () => listMemory().map((f) => f.text);

describe('memory', () => {
  beforeEach(() => store.commit({ settings: {} }));
  it('replaces single-value topics and takes strings only', () => {
    const s = memAdd({}, ['I wake at 6', 'I am vegetarian', { a: 1 }, 'I wake at 7 am', 'I am vegan now']).settings;
    expect(s.aiNotes).toEqual(['I wake at 7 am', 'I am vegan now']);
  });
  it('blocks secrets and health conditions', () => {
    ['my PIN is 4321', 'cvv 123', 'UPI id', 'bank account', 'number 9876 543210', 'I have BP', 'thyroid', 'asthma'].forEach(
      (t) => expect(isSensitive(t), t).toBe(true),
    );
    expect(isSensitive('I like pineapple')).toBe(false);
  });
  it('a deleted fact stays deleted, and old app edits of aiNotes are followed', () => {
    addFact('I like poha');
    addFact('I cycle on Sundays');
    removeFact(listMemory()[1].id);
    expect(texts()).toEqual(['I cycle on Sundays']);
    expect(memAdd(store.settings, ['I like poha']).added).toEqual([]);
    store.commit({ settings: { ...store.settings, aiNotes: ['Added by old app'] } });
    expect(texts()).toEqual(['Added by old app']);
    expect(editFact(listMemory()[0].id, 'Edited line')).toBe(true);
    expect(store.settings.aiNotes).toEqual(['Edited line']);
    forgetAll();
    expect(texts()).toEqual([]);
    expect(store.settings.aiNotes).toEqual([]);
  });
  it('off: nothing is added or sent; summaries are filtered', () => {
    addFact('I like poha');
    setMemoryOn(false);
    expect(memCtx(store.settings)).toBe('');
    expect(addFact('I like idli')).toBe(false);
    const s: Settings = summaryAdd({}, 'Decided to walk after dinner', NOW);
    expect(memCtx(s)).toContain('walk after dinner');
    expect(summaryAdd({}, 'password is abc', NOW)).toEqual({});
  });
});

const entry = (id: string, cat: string, time: string, text: string) => ({ id, cat, time, text, createdAt: 1 });

describe('recall, history and site state', () => {
  it('recall gives usual meals and a digest within the budget', () => {
    const data: AllData = {};
    for (let d = 20; d <= 29; d++)
      data['2026-12-' + d] = [entry('a' + d, 'food', '08:30', 'poha and chai'), entry('b' + d, 'water', '09:00', 'water 250ml')];
    const r = buildRecall(data, {}, NOW);
    expect(r).toContain('usual breakfast about 08:30: poha, chai');
    expect(r).toContain('(yesterday): water 250 ml; food: poha and chai');
    expect(r.length).toBeLessThanOrEqual(RECALL_MAX);
    expect(chatNeeds([{ role: 'user', text: 'same as usual' }], false).history).toBe(true);
    expect(chatNeeds([{ role: 'user', text: 'what is pending' }], false).todo).toBe(true);
  });
  it('keeps the app question, drops failed lines', () => {
    const c = chatContents([
      { role: 'user', text: 'blah' },
      { role: 'model', local: true, text: "Didn't get that. Try again." },
      { role: 'user', text: 'water' },
      { role: 'model', local: true, text: 'How much water was it?' },
      { role: 'user', text: '200' },
    ]);
    expect(c.map((m) => m.parts[0].text)).toEqual(['water', 'How much water was it?', '200']);
  });
  it('site state keeps the newest logs with yesterday, and says overdue', () => {
    const data: AllData = {
      '2026-12-29': Array.from({ length: 40 }, (_, i) => entry('t' + i, 'notes', '10:' + String(i).padStart(2, '0'), 'n' + i)),
      '2026-12-28': [entry('y', 'food', '20:00', 'dal')],
    };
    const todos = [{ id: '1', text: 'pay', when: 'tomorrow', due: '2026-12-20', time: '', done: false, created: 1 }];
    const s = buildSiteState({ data, settings: { todos } as Settings, ui: DEFAULT_UI }, NOW);
    expect(s.text).toContain('n39');
    expect(s.text).not.toContain('] n10\n');
    expect(s.text).toContain('[food] dal');
    expect(s.text).toContain('"pay" overdue');
  });
});
