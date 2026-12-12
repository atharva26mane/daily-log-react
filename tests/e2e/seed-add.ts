// Seed used by the + sheet, Add entry and AI specs (old and new app read the same keys).
// The fixed clock of parity.ts is Sat 12 Dec 2026, 10:18, so "today" is 2026-12-12.
export const TODAY = '2026-12-12';
const NOW_MS = new Date('2026-12-12T10:18:00').getTime();

export function seed() {
  const e = (id: string, text: string, cat: string, time: string) => ({
    id,
    text,
    cat,
    time,
    createdAt: NOW_MS - 86400000,
  });
  return {
    data: {
      '2026-12-10': [e('a1', 'idli 3 sambar', 'food', '08:40'), e('a2', 'water 500ml', 'water', '09:00')],
      '2026-12-11': [e('b1', 'idli 3 sambar', 'food', '08:30'), e('b2', 'slept 11pm woke 6:30am', 'sleep', '06:30')],
      [TODAY]: [
        { id: 't1', text: 'water 250ml', cat: 'water', time: '07:50', createdAt: NOW_MS - 9000000 },
        { id: 't2', text: 'poha', cat: 'food', time: '09:00', createdAt: NOW_MS - 4000000 },
      ],
    },
    settings: { onboarded: 'done', checkinCards: false, name: 'Test' },
  };
}
