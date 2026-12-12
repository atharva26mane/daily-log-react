// Greetings. Ports `greet` from the home-next block (old index.html ~2839) and
// `GREETINGS`, `greetingFor`, the name part of `tickClock` (~5320-5345).

/** New Home greeting line (lower case, with a full stop). */
export function homeGreeting(now: Date): string {
  const h = now.getHours();
  return h < 4
    ? 'good night.'
    : h < 12
      ? 'good morning.'
      : h < 17
        ? 'good afternoon.'
        : h < 21
          ? 'good evening.'
          : 'good night.';
}

/** [fromHour, toHour (exclusive), choices] */
export const GREETINGS: ReadonlyArray<readonly [number, number, readonly string[]]> = [
  [0, 4, ['Still up?', 'Quiet hours']],
  [4, 6, ['Early start', 'Up early']],
  [6, 12, ['Good morning', 'Morning light']],
  [12, 17, ['Good afternoon', 'Afternoon']],
  [17, 21, ['Good evening', 'Evening']],
  [21, 24, ['Winding down', 'Good night']],
];

/** Old header greeting: picks one of the pair by (date + hour). */
export function greetingFor(d: Date): string {
  const h = d.getHours();
  for (const [a, b, list] of GREETINGS) {
    if (h >= a && h < b) return list[(d.getDate() + h) % list.length];
  }
  return 'Hello';
}

/** Header greeting with the name added: "Still up, Badshah?" / "Good morning, Badshah". */
export function greetingWithName(d: Date, name: string | undefined): string {
  let g = greetingFor(d);
  const nm = (name || '').trim();
  if (nm) g = g.endsWith('?') ? g.slice(0, -1) + ', ' + nm + '?' : g + ', ' + nm;
  return g;
}
