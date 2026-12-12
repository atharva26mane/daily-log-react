// Seed used by the to-do, History and Insights specs (old and new app read the same keys).
// The fixed clock of parity.ts is Sat 12 Dec 2026, 10:18, so "today" is 2026-12-12.

function key(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function shift(k: string, n: number): string {
  const d = new Date(k + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return key(d);
}

export const TODAY = '2026-12-12';
const NOW_MS = new Date('2026-12-12T10:18:00').getTime();

/** About 45 days of realistic logs, with gaps, goal days, sleep, weight and stool entries. */
export function seedData(): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {};
  let n = 0;
  const add = (k: string, text: string, cat: string, time: string) => {
    (out[k] = out[k] || []).push({ id: 's' + ++n, text, cat, time, createdAt: 1765000000000 + n });
  };
  for (let i = 45; i >= 0; i--) {
    if (i === 20 || i === 21 || i === 22 || i === 23) continue; // a quiet gap (comeback badge)
    const k = shift(TODAY, -i);
    const goal = i % 3 !== 0;
    add(k, 'water 750ml', 'water', '08:30');
    add(k, 'water 1 litre', 'water', '13:15');
    if (goal) add(k, 'water 1000ml', 'water', '18:40');
    add(k, i % 2 ? 'poha and tea' : 'idli sambar', 'food', '09:10');
    add(k, 'dal rice and sabzi', 'food', '13:30');
    if (i % 4 === 0) add(k, 'banana shake', 'food', '17:00');
    if (i < 30) add(k, 'slept 11:15pm woke 6:40am', 'sleep', '06:40');
    if (i % 5 === 0) add(k, 'weight ' + (58 + (45 - i) * 0.05).toFixed(1) + ' kg', 'weight', '07:05');
    if (i % 2 === 0) add(k, 'potty normal', 'stool', '07:30');
  }
  // today: a morning only
  out[TODAY] = [
    { id: 't1', text: 'water 500ml', cat: 'water', time: '07:50', createdAt: NOW_MS - 9000000 },
    { id: 't2', text: 'poha', cat: 'food', time: '09:00', createdAt: NOW_MS - 4000000 },
  ];
  return out;
}

export function seedTodos() {
  const t = (id: string, text: string, when: string, due: string, extra: Record<string, unknown> = {}) => ({
    id,
    text,
    when,
    due,
    time: '',
    done: false,
    created: NOW_MS - 86400000,
    ...extra,
  });
  return [
    t('td1', 'Buy bananas', 'today', TODAY, { time: '18:30' }),
    t('td2', 'Call the bank', 'today', shift(TODAY, -2)),
    t('td3', 'Stretch for 10 minutes', 'today', TODAY, { daily: 'dstretch' }),
    t('td4', 'Submit lab record', 'today', TODAY, { done: true, doneAt: NOW_MS - 3600000 }),
    t('td5', 'Book train tickets', 'tomorrow', shift(TODAY, 1)),
    t('td6', 'Clean my room', 'week', shift(TODAY, 8)),
    t('td7', 'Finish the course', 'month', '2026-12-31'),
    t('td8', 'Read 20 pages', 'today', shift(TODAY, -1), { done: true, doneAt: NOW_MS - 90000000 }),
  ];
}

export function seedSettings(extra: Record<string, unknown> = {}) {
  return {
    name: 'Atharva',
    onboarded: 'done',
    waterTarget: 2500,
    checkinCards: false,
    todos: seedTodos(),
    todoDaily: [{ id: 'dstretch', text: 'Stretch for 10 minutes', time: '' }],
    ...extra,
  };
}

export function seed(extra: Record<string, unknown> = {}) {
  return { data: seedData(), settings: seedSettings(extra) };
}
