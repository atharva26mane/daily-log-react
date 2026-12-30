// Water amounts read from entry text, and the daily total.
// Ports from old index.html: extractWaterMl (~3475), getWaterTotal (~3517), WATER_MIN_ML/WATER_MAX_ML,
// WSZ_DEFAULT + waterUnits (~3584), waterUnitsText, waterAsk (~3593), NUMW + parseWaterAmount (~3621),
// getDayEntries (~3428).
import type { AllData, Entry, Settings } from '../storage/types';
import type { DayKey } from '../time/day';

/** Old `getDayEntries(key)`: the stored (unsorted) list, or [] when the day has none. */
export function dayEntries(data: AllData, key: DayKey): Entry[] {
  const list = data[key];
  if (!Array.isArray(list)) return [];
  // a broken row (null, a bare text) never stops a screen
  return list.every((e) => e && typeof e === 'object') ? list : list.filter((e) => e && typeof e === 'object');
}

const CONTAINER = '(?:glass(?:es)?|cups?|katoris?|bottles?)';
const COUNT = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|ek|do|teen)';
const SIZE = '(\\d+(?:\\.\\d+)?)\\s*(ml|millilit(?:er|re)s?|lit(?:er|re)s?|ltr|l)\\b';
const UNIT = '(?=\\s*(?:(?:a|an)\\s+)?(?:ml\\b|lit(?:er|re)s?\\b|ltr\\b|l\\b|glass|cup|katori|bottle))';

/**
 * Rewrites amounts said in other ways to plain numbers: "1,000 ml", "1,5 l", "1/2 glass", "half a glass",
 * "1 and half litre", "dedh litre"; a sized container ("300ml glass", "a glass of 300 ml") is one amount.
 */
export function plainAmounts(text: string): string {
  const num = (w: string | undefined) => (w == null ? 1 : (NUMW[w] ?? parseFloat(w)));
  const sized = (n: string | undefined, size: string, unit: string) =>
    Math.round(num(n) * parseFloat(size) * (/^m/.test(unit) ? 1 : 1000)) + 'ml';
  return (
    text
      .toLowerCase()
      .replace(/(\d),(\d{3})(?=\s*(?:ml|millilit))/g, '$1$2')
      .replace(/(\d),(\d{1,2})(?=\s*(?:l|ltr|lit(?:er|re)s?)\b)/g, '$1.$2')
      .replace(/\bdedh\b/g, '1.5')
      .replace(/\ba?dhai\b/g, '2.5')
      .replace(
        /\b(\d+|one|two|three|ek|do)\s+(?:(?:and|&)\s+(?:a\s+)?(?:half\b|1\/2)|1\/2)/g,
        (_, n: string) => String(num(n) + 0.5),
      )
      .replace(
        /\b(\d+|a|an|one|two|three|ek|do)\s+(lit(?:er|re)|ltr|l|glass|cup|bottle)\s+and\s+(?:a\s+)?half\b/g,
        (_, n: string, u: string) => num(n) + 0.5 + ' ' + u,
      )
      .replace(new RegExp('\\b([1-3])\\s*/\\s*([2-4])' + UNIT, 'g'), (_, a: string, b: string) => String(+a / +b))
      .replace(/\b(?:a\s+)?half\s+(?:a\s+|an\s+)?(?=(?:lit|ltr|glass|cup|katori|bottle))/g, '0.5 ')
      .replace(/(\d)\s+(?:a|an)\s+(?=(?:lit|ltr|glass|cup|katori|bottle))/g, '$1 ')
      // "a litre", "two litres", "ek litre": word numbers for litres only ("one ml" stays not an amount)
      .replace(/\b(a|an|one|two|three|four|five|ek|do|teen)\s+(?=(?:lit(?:er|re)s?|ltrs?)\b)/g, (_, w: string) => NUMW[w] + ' ')
      // "2 glasses of 300 ml"
      .replace(
        new RegExp('(?:\\b' + COUNT + '\\s*)?\\b' + CONTAINER + '\\s*(?:of\\s+|\\(\\s*)?' + SIZE, 'g'),
        (_, n: string | undefined, s: string, u: string) => sized(n, s, u),
      )
      // "300 ml glass", "2 500ml bottles"
      .replace(
        new RegExp('(?:\\b' + COUNT + '\\s*(?:x\\s*)?(?<=\\s|x))?\\b' + SIZE + '\\s*' + CONTAINER + '\\b', 'g'),
        (_, n: string | undefined, s: string, u: string) => sized(n, s, u),
      )
  );
}

/** Glass and cup sizes for the totals: the user's own (Settings > Water sizes), else the defaults. */
function sizesFor(settings: Settings | undefined): { glass: number; cup: number } {
  return settings && typeof settings === 'object' && 'waterSizes' in settings
    ? waterUnits(settings)
    : { glass: WSZ_DEFAULT.glass, cup: WSZ_DEFAULT.cup };
}

const CONTAINER_RE = /(?:\b(\d+(?:\.\d+)?|a|an|one|two|three|four|five|ek|do|teen)\s*)?\b(glass(?:es)?|cups?)\b/g;

/**
 * Water amount used for every total. Litres + ml (also "1 ltr", "a litre"); else "2 glasses", "a glass",
 * "1 cup" (the glass / cup size from Settings, else 200 / 250); else a bare 2-4 digit number 20-5000 (clock
 * times removed). `settings` is optional: without it the default sizes are used.
 */
export function extractWaterMl(text: string | null | undefined, settings?: Settings): number {
  if (!text || typeof text !== 'string') return 0;
  const lower = plainAmounts(text);
  let total = 0;
  let foundExplicit = false;
  const litreRegex = /(\d+(?:\.\d+)?)\s*(?:lit(?:er|re)s?|ltrs?|l)\b/g;
  let match: RegExpExecArray | null;
  while ((match = litreRegex.exec(lower)) !== null) {
    total += Math.round(parseFloat(match[1]) * 1000);
    foundExplicit = true;
  }
  const mlRegex = /(\d+(?:\.\d+)?)\s*ml\b/g;
  while ((match = mlRegex.exec(lower)) !== null) {
    total += Math.round(parseFloat(match[1]));
    foundExplicit = true;
  }
  // glasses and cups count next to an explicit amount too, as parseWaterAmount sums them ("250ml and a glass")
  // a glass with its own ml ("2 glasses of 300 ml") was already turned into ml by plainAmounts
  const sz = sizesFor(settings);
  CONTAINER_RE.lastIndex = 0;
  let hadContainer = false;
  while ((match = CONTAINER_RE.exec(lower)) !== null) {
    hadContainer = true;
    const n = match[1] == null ? 1 : (NUMW[match[1]] ?? parseFloat(match[1]));
    total += Math.round(n * (/^glass/.test(match[2]) ? sz.glass : sz.cup));
  }
  if (!foundExplicit && !hadContainer) {
    const withoutClock = lower.replace(/\b\d{1,2}:\d{2}\b/g, ' ');
    const bare = withoutClock.match(/\b(\d{2,4})\b/);
    if (bare) {
      const num = parseInt(bare[1], 10);
      if (num >= 20 && num <= 5000) total += num;
    }
  }
  return total;
}

/** Sum of extractWaterMl over the water entries. */
export function getWaterTotal(entries: readonly Entry[], settings?: Settings): number {
  return entries.filter((e) => e.cat === 'water').reduce((sum, e) => sum + extractWaterMl(e.text, settings), 0);
}

/** Water total of one day of the diary. */
export function waterTotalOf(data: AllData, key: DayKey, settings?: Settings): number {
  return getWaterTotal(dayEntries(data, key), settings);
}

/** Water entries that hold an amount (the old `cat === 'water' && extractWaterMl(text) > 0` filter). */
export function waterEntries(entries: readonly Entry[], settings?: Settings): Entry[] {
  return entries.filter((e) => e.cat === 'water' && extractWaterMl(e.text, settings) > 0);
}

export const WATER_MIN_ML = 20;
export const WATER_MAX_ML = 3000;

export interface WaterUnits {
  glass: number;
  cup: number;
  katori: number;
  /** 0 = My water bottle not set. */
  bottle: number;
}

export const WSZ_DEFAULT = { glass: 200, cup: 250, katori: 100 } as const;

/** Your own sizes (Settings > Water sizes, each 10-2000) and My water bottle (100-5000, 0 = not set). */
export function waterUnits(settings: Settings): WaterUnits {
  const w = (settings.waterSizes || {}) as Record<string, unknown>;
  const pick = (k: keyof typeof WSZ_DEFAULT): number => {
    const v = Number(w[k]);
    return v >= 10 && v <= 2000 ? Math.round(v) : WSZ_DEFAULT[k];
  };
  const b = Number(settings.bottle && settings.bottle.size);
  return {
    glass: pick('glass'),
    cup: pick('cup'),
    katori: pick('katori'),
    bottle: b >= 100 && b <= 5000 ? Math.round(b) : 0,
  };
}

/** The line about sizes that goes to the AI. */
export function waterUnitsText(u: WaterUnits): string {
  return (
    '1 katori = ' +
    u.katori +
    'ml, 1 glass = ' +
    u.glass +
    'ml, 1 cup = ' +
    u.cup +
    'ml' +
    (u.bottle ? ', 1 bottle = ' + u.bottle + 'ml' : ' (bottle size is not set: ask the user for the ml)')
  );
}

/** The question asked back when the amount is not clear. */
export function waterAsk(why: WaterWhy | string, ml?: number): string {
  if (why === 'range')
    return (
      'That looks like ' +
      ml +
      ' ml, which is too much or too little for one drink. How much was it? For example "250 ml".'
    );
  if (why === 'negative') return 'That amount is below zero. How much water was it? For example "250 ml".';
  if (why === 'bottle')
    return 'I do not know your bottle size yet. Say the ml (for example "500 ml"), or set it in Settings > My water bottle.';
  return 'How much water was it? For example "250 ml" or "1 glass".';
}

export const NUMW: Readonly<Record<string, number>> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  panch: 5,
  half: 0.5,
  aadha: 0.5,
  adha: 0.5,
};

export type WaterWhy = '' | 'none' | 'unit' | 'range' | 'bottle' | 'negative';

export interface WaterAmount {
  ml: number;
  ok: boolean;
  why: WaterWhy;
}

/** Strict amount check used before saving a new water line (AI / local parser). */
export function parseWaterAmount(text: string | null | undefined, U: WaterUnits): WaterAmount {
  // "-250 ml", "minus 2 glasses": refused, never saved as a positive amount
  if (/(?:^|[\s(])[-\u2212\u2013]\s*\d|\b(?:minus|negative)\s+\d/i.test(String(text || ''))) {
    return { ml: 0, ok: false, why: 'negative' };
  }
  const t =
    ' ' +
    plainAmounts(String(text || ''))
      .replace(/\b\d{1,2}(?::\d{2})?\s*baje\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?/g, ' ')
      .replace(/\b\d{1,2}\.\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)/g, ' ')
      .replace(/\b(?:at|by|@)\s*\d{1,2}\b(?:\s*(?:am|pm))?/g, ' ')
      .replace(/\b\d{1,2}\s*(?:am|pm)\b/g, ' ') +
    ' ';
  const re =
    /(?<![a-z])(\d+(?:\.\d+)?|a|an|one|two|three|four|five|half|ek|do|teen|char|paanch|panch|aadha|adha)?\s*(ml|millilit(?:er|re)s?|lit(?:er|re)s?|ltr|l|glass(?:es)?|cups?|katoris?|bottles?)\b/g;
  let total = 0;
  let found = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const u = /^m/.test(m[2])
      ? 'ml'
      : /^(l|lit|ltr)/.test(m[2])
        ? 'l'
        : /^g/.test(m[2])
          ? 'glass'
          : /^c/.test(m[2])
            ? 'cup'
            : /^k/.test(m[2])
              ? 'katori'
              : 'bottle';
    const word = m[1];
    const n = word == null ? null : NUMW[word] != null ? NUMW[word] : parseFloat(word);
    if (u === 'ml' || u === 'l') {
      // word numbers are not taken for ml ("one ml"); they are for litres ("a litre", "two litres")
      if (n == null || (u === 'ml' && NUMW[word as string] != null && word !== 'half')) continue;
      total += u === 'ml' ? n : n * 1000;
      found = true;
    } else {
      if (u === 'bottle' && !U.bottle) return { ml: 0, ok: false, why: 'bottle' };
      total += (n == null ? 1 : n) * U[u];
      found = true;
    }
  }
  if (!found) {
    const bare = /(?:^|[^\d.])(\d{1,4})(?![\d.]*\d)/.exec(t.replace(/\b\d+(?:\.\d+)?\s*(?:kg|g)\b/g, ' '));
    if (!bare) return { ml: 0, ok: false, why: 'none' };
    const n = +bare[1];
    if (n < WATER_MIN_ML) return { ml: n, ok: false, why: 'unit' };
    total = n;
  }
  total = Math.round(total);
  const ok = total >= WATER_MIN_ML && total <= WATER_MAX_ML;
  return { ml: total, ok, why: ok ? '' : 'range' };
}
