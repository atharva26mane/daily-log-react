import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => vi.fn(async () => ({ ok: true, toast: '' })));
vi.mock('../../src/app/cloud', () => ({
  cloud: { aiOn: () => false, aiServer: async () => ({ why: 'notallowed' }), me: { uid: 'u', name: 'n', email: 'e' } },
}));
vi.mock('../../src/lib/supabase/client', () => ({ getSupabase: () => ({}) }));
vi.mock('../../src/lib/admin/feedback', async (o) => ({ ...(await o<object>()), sendFeedback: sent }));

import { CounterMaker } from '../../src/features/counts/maker';
import { store } from '../../src/lib/storage/store';
import { counters } from '../../src/lib/track/counters';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let el: HTMLElement;
const done = vi.fn();
const button = (t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === t)!;
const click = async (t: string) => act(async () => button(t).click());

beforeEach(() => {
  store.commit({ settings: { ...store.settings, counters: [] } });
  done.mockClear();
  sent.mockClear();
  el = document.body.appendChild(document.createElement('div'));
  root = createRoot(el);
  act(() => root.render(<CounterMaker onDone={done} />));
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

describe('CounterMaker', () => {
  it('asks once, previews, and saves only on Create', async () => {
    await click('I say too many bad words');
    await click('Both');
    expect(counters(store.settings)).toHaveLength(0);
    await click('Add “Almost”');
    await click('Create');
    const c = counters(store.settings)[0];
    expect(c.marks.map((m) => m.label)).toEqual(['Stopped myself', 'It came out', 'Almost']);
    expect(done).toHaveBeenCalledWith(c.id);
  });
  it('sends a feature request only on Send', async () => {
    await click('Count my steps');
    expect(sent).not.toHaveBeenCalled();
    await click('Send the request');
    expect(sent).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Sent.');
  });
});
