// Proverb of the day. Ports PROVERBS, proverbDay, showProverb (old index.html ~5868-5891).
// The proverb day changes at 5 AM, not at the 4 AM day rollover (FEATURES 40: between 4 and 5 AM the
// new day still shows yesterday's proverb). Ported as-is.

export const PROVERBS: readonly string[] = [
  'A journey of a thousand miles begins with a single step.',
  'Well begun is half done.',
  'Slow and steady wins the race.',
  'Actions speak louder than words.',
  "Rome wasn't built in a day.",
  'Practice makes perfect.',
  'Better late than never.',
  "Where there's a will, there's a way.",
  'A stitch in time saves nine.',
  'Little strokes fell great oaks.',
  'Fall seven times, stand up eight.',
  'The best time to plant a tree was twenty years ago. The second best time is now.',
  'Prevention is better than cure.',
  'Health is better than wealth.',
  'An apple a day keeps the doctor away.',
  'Early to bed and early to rise makes a person healthy, wealthy and wise.',
  'Drop by drop, the ocean fills.',
  'Patience is bitter, but its fruit is sweet.',
  'It is always darkest before the dawn.',
  'Every cloud has a silver lining.',
  'Many hands make light work.',
  'The early bird catches the worm.',
  'Time and tide wait for no one.',
  "You can't pour from an empty cup.",
  'Look before you leap.',
  'Measure twice, cut once.',
  'Habit is second nature.',
  'Water wears away stone.',
  'Still waters run deep.',
  'Mighty oaks from little acorns grow.',
  'He who has health has hope.',
  'Haste makes waste.',
  'Eat to live, not live to eat.',
  'Good things come to those who wait.',
  'A good beginning makes a good ending.',
  'Learn to walk before you run.',
  'No pain, no gain.',
  'When the going gets tough, the tough get going.',
  'Do not put off till tomorrow what you can do today.',
  'A healthy mind lives in a healthy body.',
];

/** Day number for the proverb: the local date of (now - 5 h), counted in days since 1970-01-01. */
export function proverbDay(nowMs: number): number {
  // OLD-BUG: 5 AM boundary while the app day starts at 4 AM (FEATURES 40). Kept as-is.
  const d = new Date(nowMs - 5 * 3600 * 1000);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

export function proverbFor(nowMs: number): string {
  return PROVERBS[proverbDay(nowMs) % PROVERBS.length];
}

/** The proverb is hidden on a past day. */
export function proverbVisible(viewingPastDay: boolean): boolean {
  return !viewingPastDay;
}
