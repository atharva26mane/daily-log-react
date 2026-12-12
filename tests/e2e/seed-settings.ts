// Seed for the Settings, Reminders and Check-in specs (old and new app read the same keys).
// The fixed clock of parity.ts is Sat 12 Dec 2026, 10:18, so "today" is 2026-12-12.
export const TODAY = '2026-12-12';
const NOW_MS = new Date('2026-12-12T10:18:00').getTime();

export function seed(extra: Record<string, unknown> = {}) {
  const e = (id: string, text: string, cat: string, time: string, ago = 86400000) => ({
    id,
    text,
    cat,
    time,
    createdAt: NOW_MS - ago,
  });
  return {
    data: {
      '2026-12-10': [e('a1', 'vitamin d', 'medicines', '08:00', 2 * 86400000), e('a2', 'dal rice', 'food', '13:10')],
      '2026-12-11': [e('b1', 'vitamin d', 'medicines', '08:05'), e('b2', 'roti sabzi', 'food', '20:30')],
      [TODAY]: [{ id: 't1', text: 'water 250ml', cat: 'water', time: '07:50', createdAt: NOW_MS - 9000000 }],
    },
    settings: {
      onboarded: 'done',
      // no check-in pops up by itself; the specs open them by hand
      checkinCards: false,
      name: 'Test User',
      waterTarget: 2500,
      profile: { wake: '06:30', bed: '23:00' },
      reminders: {
        water: { on: true, mode: 'smart' },
        custom: [
          { id: 'r1', label: 'Take vitamins', time: '09:00', days: [1, 3, 5], on: true },
          { id: 'r2', label: 'Stretch', time: '18:30', days: [], on: false },
        ],
      },
      ...extra,
    },
  };
}
