// The Home / Water body class is left off on a past day, so a late re-apply does not hide that day's cards.
import { describe, expect, it } from 'vitest';
import { bodyView } from '../../src/app/body';

describe('body view class', () => {
  const now = new Date(2026, 11, 11, 10, 18);
  it('Home and Water on today; none on a past day or on History / Settings', () => {
    expect(bodyView('home', null, now)).toBe('home');
    expect(bodyView('water', '2026-12-11', now)).toBe('water');
    expect(bodyView('water', '2026-12-09', now)).toBe(null);
    expect(bodyView('home', '2026-12-09', now)).toBe(null);
    expect(bodyView('history', null, now)).toBe(null);
  });
});
