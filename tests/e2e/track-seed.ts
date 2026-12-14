// Seed for the new tracking features (ask E, Part B): 3 weeks of water, meals, chai and coffee, sleep, weight,
// two habits (one missed day covered by a freeze), two medicines (one running low) and three favourite meals.
// The clock is Sunday 13 Dec 2026, 19:30, so the weekly review shows on Home.
export const NOW = new Date('2026-12-13T19:30:00');
export const TODAY = '2026-12-13';

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const back = (i: number) => {
  const d = new Date(2026, 11, 13);
  d.setDate(d.getDate() - i);
  return keyOf(d);
};

export function trackSeed() {
  const data: Record<string, unknown[]> = {};
  let n = 0;
  const add = (k: string, text: string, cat: string, time: string, more: object = {}) => {
    (data[k] = data[k] || []).push({ id: 'x' + n++, text, cat, time, createdAt: NOW.getTime() - 1000 * n, ...more });
  };
  for (let i = 40; i >= 0; i--) {
    const k = back(i);
    if (i % 2 === 0) add(k, 'Weight ' + (74.6 - (40 - i) * 0.04).toFixed(1) + ' kg', 'weight', '07:15');
    if (i > 20) continue;
    const lateCoffee = (i + 1) % 3 === 0; // the day before: coffee at 5:30 pm
    if (i > 0) add(k, lateCoffee ? 'slept 12:40 am, woke 6:30 am' : 'slept 11:05 pm, woke 6:45 am', 'sleep', '06:50');
    add(k, 'water 750ml', 'water', '09:30');
    add(k, 'water 750ml', 'water', '13:30');
    add(k, 'Chai', 'food', '08:30', { caf: 'chai' });
    if (i === 0) continue;
    if (i !== 5) add(k, 'water 1000ml', 'water', '17:00'); // one short day: the freeze keeps the streak
    add(k, i % 3 === 0 ? 'Coffee' : 'Tea', 'food', i % 3 === 0 ? '17:30' : '11:00', {
      caf: i % 3 === 0 ? 'coffee' : 'tea',
    });
    add(k, 'dal rice', 'food', '13:10');
    add(k, i % 3 === 0 ? 'roti sabzi' : 'khichdi', 'food', i % 3 === 0 ? '21:40' : '20:15');
  }
  const habitLog: Record<string, string[]> = {};
  for (let i = 12; i >= 1; i--) {
    const k = back(i);
    const day = new Date(2026, 11, 13 - i).getDay();
    const ids: string[] = [];
    if (i !== 3) ids.push('h-walk');
    if (day >= 1 && day <= 5) ids.push('h-read');
    if (ids.length) habitLog[k] = ids;
  }
  habitLog[TODAY] = ['h-walk'];
  return {
    data,
    settings: {
      onboarded: 'done',
      checkinCards: false,
      name: 'Test User',
      waterTarget: 2500,
      profile: { wake: '06:30', bed: '23:00' },
      habits: [
        { id: 'h-walk', name: 'Evening walk', icon: 'walk', days: [], created: back(30) },
        { id: 'h-read', name: 'Read 10 pages', icon: 'book', days: [1, 2, 3, 4, 5], created: back(30) },
        { id: 'h-yoga', name: 'Yoga', icon: 'leaf', days: [0, 6], created: back(30) },
      ],
      habitLog,
      meds: [
        { id: 'm-d', name: 'Vitamin D', dose: '1 tablet', times: ['09:00'], days: [], stock: 24, low: 5, on: true },
        { id: 'm-o', name: 'Omega 3', dose: '1 capsule', times: ['21:00'], days: [], stock: 4, low: 5, on: true },
      ],
      medLog: { [TODAY]: { 'm-d@09:00': new Date('2026-12-13T09:05:00').getTime() } },
      favMeals: [
        { id: 'f1', text: 'Dal rice', n: 6, last: 1 },
        { id: 'f2', text: 'Poha', n: 3, last: 1 },
        { id: 'f3', text: 'Idli sambar', n: 1, last: 1 },
      ],
    },
  };
}
