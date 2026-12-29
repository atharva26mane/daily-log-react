// History's states: empty month, empty all-days, search with no results.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AllDays } from '../../src/features/history/AllDays';
import { MonthGrid } from '../../src/features/history/MonthGrid';
import { keep } from '../../src/features/history/keep';
import { SearchPanel } from '../../src/features/history/SearchPanel';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => host.querySelector(s) as HTMLElement;
const show = (el: React.ReactNode) => act(async () => root.render(el));

beforeEach(() => {
  localStorage.clear();
  Object.assign(keep, { q: '', cat: '', from: '', to: '', cal: null });
  store.data = {};
  store.settings = { waterTarget: 2500 };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('History states', () => {
  it('says when the month has nothing', async () => {
    await show(<MonthGrid sel={null} onSel={() => {}} />);
    expect(host.textContent).toContain('Nothing logged this month.');
  });

  it('shows the empty state in All days', async () => {
    await show(<AllDays />);
    expect(host.textContent).toContain('No saved days yet');
  });

  it('keeps "Show more" when only old days exist', async () => {
    store.data = { '2000-01-01': [{ id: 'a', text: 'poha', cat: 'food', time: '09:00', createdAt: 1 }] };
    await show(<AllDays />);
    expect(host.textContent).not.toContain('No saved days yet');
    expect($('#p5-more')).not.toBeNull();
  });

  it('offers "Clear search" when nothing matches', async () => {
    keep.q = 'zzz';
    await show(<SearchPanel />);
    const clear = Array.from(host.querySelectorAll('button')).filter((b) => b.textContent === 'Clear search');
    expect(clear.length).toBe(1);
    await act(async () => clear[0].click());
    expect(($('#p5-q') as HTMLInputElement).value).toBe('');
    expect(host.textContent).not.toContain('Clear search');
  });
});
