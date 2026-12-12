// The pure sync rules (old auth block ~6260-6300: mergeFrom, replaceWith, hasData and the syncOnLogin / pull
// decision table).
import { describe, expect, it } from 'vitest';
import { decide, hasData, mergeFrom, replaceWith, type CloudRow } from '../../src/lib/sync/merge';
import type { AllData, Settings } from '../../src/lib/storage/types';

const e = (id: string, text = id) => ({ id, text, cat: 'food', time: '09:00', createdAt: 1 });

describe('mergeFrom', () => {
  it('adds cloud entries whose id is missing locally, keeps local ones and their order', () => {
    const data: AllData = { '2026-12-12': [e('a', 'local a'), e('b')] };
    const row: CloudRow = { data: { '2026-12-12': [e('a', 'cloud a'), e('c')] }, updated_at: '2026-12-12T10:00:00Z' };
    const m = mergeFrom({ data, settings: {} }, row);
    expect(m.data['2026-12-12'].map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(m.data['2026-12-12'][0].text).toBe('local a'); // local wins for the same id
    expect(m.data).toBe(data); // merged in place, like the old allData
  });

  it('takes a cloud day that is missing (or not a list) locally as it is', () => {
    const data = { '2026-12-10': 'broken' } as unknown as AllData;
    const row: CloudRow = {
      data: { '2026-12-10': [e('x')], '2026-12-11': [e('y')] },
      updated_at: '2026-12-12T10:00:00Z',
    };
    const m = mergeFrom({ data, settings: {} }, row);
    expect(m.data['2026-12-10']).toEqual([e('x')]);
    expect(m.data['2026-12-11']).toEqual([e('y')]);
  });

  it('ignores a cloud day that is not a list when the local day is', () => {
    const data: AllData = { '2026-12-12': [e('a')] };
    const row = { data: { '2026-12-12': { bad: 1 } }, updated_at: 'x' } as unknown as CloudRow;
    expect(mergeFrom({ data, settings: {} }, row).data['2026-12-12']).toEqual([e('a')]);
  });

  it('always adds cloud entries with no id (old rule)', () => {
    const data: AllData = { d: [e('a')] };
    const noId = { text: 'no id', cat: 'food', time: '1', createdAt: 1 } as unknown as AllData[string][number];
    const row = { data: { d: [noId, noId] }, updated_at: 'x' } as CloudRow;
    expect(mergeFrom({ data, settings: {} }, row).data.d.length).toBe(3);
  });

  it('cloud settings win field by field; a missing cloud side changes nothing', () => {
    const settings = { name: 'Local', waterTarget: 2000, catHidden: ['gudlax'] } as Settings;
    const m = mergeFrom(
      { data: {}, settings },
      {
        settings: { name: 'Cloud', theme: 'x' } as unknown as Settings,
        updated_at: 'x',
      },
    );
    expect(m.settings).toEqual({ name: 'Cloud', waterTarget: 2000, catHidden: ['gudlax'], theme: 'x' });
    expect(m.settings).not.toBe(settings);
    const n = mergeFrom({ data: { d: [e('a')] }, settings }, { data: null, settings: null, updated_at: 'x' });
    expect(n.data).toEqual({ d: [e('a')] });
    expect(n.settings).toEqual(settings);
  });
});

describe('replaceWith and hasData', () => {
  it('replaceWith takes the row, empty objects for missing parts', () => {
    const row: CloudRow = { data: { d: [e('a')] }, settings: { name: 'C' } as Settings, updated_at: 'x' };
    expect(replaceWith(row)).toEqual({ data: { d: [e('a')] }, settings: { name: 'C' } });
    expect(replaceWith({ data: null, settings: null, updated_at: 'x' })).toEqual({ data: {}, settings: {} });
  });
  it('hasData is true only with a non-empty day list', () => {
    expect(hasData({})).toBe(false);
    expect(hasData({ d: [] })).toBe(false);
    expect(hasData({ d: 'x' } as unknown as AllData)).toBe(false);
    expect(hasData({ d: [], e: [e('a')] })).toBe(true);
  });
});

describe('decide (old syncOnLogin / pull)', () => {
  const row = (iso: string): CloudRow => ({ data: {}, settings: {}, updated_at: iso });
  const T = Date.parse('2026-12-12T10:00:00Z');
  it('no cloud row: push what is here', () => {
    expect(decide(null, true, 0, false)).toBe('push-new');
    expect(decide(null, false, T, true)).toBe('push-new');
  });
  it('first time on this phone: merge both ways, then push', () => {
    expect(decide(row('2026-12-12T09:00:00Z'), true, T, false)).toBe('merge-push');
  });
  it('cloud newer: replace, or merge + push when there are unsent changes', () => {
    expect(decide(row('2026-12-12T11:00:00Z'), false, T, false)).toBe('replace');
    expect(decide(row('2026-12-12T11:00:00Z'), false, T, true)).toBe('merge-push');
  });
  it('cloud not newer: push unsent changes, else nothing', () => {
    expect(decide(row('2026-12-12T10:00:00Z'), false, T, true)).toBe('push');
    expect(decide(row('2026-12-12T09:00:00Z'), false, T, false)).toBe('nothing');
  });
});
