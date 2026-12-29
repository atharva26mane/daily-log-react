// Water amounts in words, as the AI layer and the local parser read them. Ported 1:1 from the old
// index.html: `extractWaterMl` + `getWaterTotal` (~3475-3523), `WSZ_DEFAULT`, `waterUnits`,
// `waterUnitsText`, `waterAsk`, `NUMW`, `parseWaterAmount` (~3582-3647).
// NOTE: extractWaterMl/getWaterTotal also belong to the water area (totals). This is the same rule,
// kept here so the AI checks have no dependency on another area; keep the two in step.
import type { Entry, Settings } from '../storage/types';
import { plainAmounts } from '../water/amount';

export const WATER_MIN_ML = 20;
export const WATER_MAX_ML = 3000;
export const WSZ_DEFAULT = { glass: 200, cup: 250, katori: 100 } as const;

export interface WaterUnits {
  glass: number;
  cup: number;
  katori: number;
  /** My water bottle; 0 = not set. */
  bottle: number;
}

/** Ml in an entry text (used for every total): litres + ml; else a bare 2-4 digit number 20-5000; else glasses x 200. */
export function extractWaterMl(text: string | null | undefined): number {
  if (!text) return 0;
  const lower = plainAmounts(text);
  let total = 0;
  let foundExplicit = false;
  const litreRegex = /(\d+(?:\.\d+)?)\s*(?:litres?|liters?|l)\b/g;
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
  if (!foundExplicit) {
    const withoutClock = lower.replace(/\b\d{1,2}:\d{2}\b/g, ' ');
    const bare = withoutClock.match(/\b(\d{2,4})\b/);
    if (bare) {
      const num = parseInt(bare[1], 10);
      if (num >= 20 && num <= 5000) total += num;
    }
  }
  if (total === 0) {
    const g = lower.match(/(\d+(?:\.\d+)?)\s*glass/);
    if (g) total = Math.round(parseFloat(g[1]) * 200);
    else if (/\bglass\b/.test(lower)) total = 200;
  }
  return total;
}

export function getWaterTotal(entries: readonly Entry[]): number {
  return entries.filter((e) => e.cat === 'water').reduce((sum, e) => sum + extractWaterMl(e.text), 0);
}

/** Your own named sizes (Settings > Water sizes, each 10-2000, else default) and My water bottle (100-5000, else 0). */
export function waterUnits(settings: Settings): WaterUnits {
  const w = (settings.waterSizes || {}) as Record<string, unknown>;
  const out = { glass: 0, cup: 0, katori: 0, bottle: 0 };
  (Object.keys(WSZ_DEFAULT) as Array<keyof typeof WSZ_DEFAULT>).forEach((k) => {
    const v = Number(w[k]);
    out[k] = v >= 10 && v <= 2000 ? Math.round(v) : WSZ_DEFAULT[k];
  });
  const b = Number(settings.bottle && settings.bottle.size);
  out.bottle = b >= 100 && b <= 5000 ? Math.round(b) : 0;
  return out;
}

export function waterUnitsText(settings: Settings): string {
  const u = waterUnits(settings);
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

export type WaterWhy = '' | 'none' | 'unit' | 'range' | 'bottle';

/** The question the app asks when a water amount is missing or odd. */
export function waterAsk(why: WaterWhy | string, ml?: number): string {
  if (why === 'range')
    return (
      'That looks like ' +
      ml +
      ' ml, which is too much or too little for one drink. How much was it? For example "250 ml".'
    );
  if (why === 'bottle')
    return 'I do not know your bottle size yet. Say the ml (for example "500 ml"), or set it in Settings > My water bottle.';
  return 'How much water was it? For example "250 ml" or "1 glass".';
}

const NUMW: Record<string, number> = {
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

export interface WaterAmount {
  ml: number;
  ok: boolean;
  why: WaterWhy;
}

/** How much water does this line say? why: 'none' (no amount), 'unit' (a small number with no unit), 'range', 'bottle'. */
export function parseWaterAmount(text: unknown, settings: Settings): WaterAmount {
  const t =
    ' ' +
    plainAmounts(String(text || ''))
      .replace(/\b\d{1,2}(?::\d{2})?\s*baje\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?/g, ' ')
      .replace(/\b\d{1,2}\.\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)/g, ' ')
      .replace(/\b(?:at|by|@)\s*\d{1,2}\b(?:\s*(?:am|pm))?/g, ' ')
      .replace(/\b\d{1,2}\s*(?:am|pm)\b/g, ' ') +
    ' ';
  const U = waterUnits(settings);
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
    const n = m[1] == null ? null : NUMW[m[1]] != null ? NUMW[m[1]] : parseFloat(m[1]);
    if (u === 'ml' || u === 'l') {
      if (n == null || (NUMW[m[1]] != null && m[1] !== 'half')) continue;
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
