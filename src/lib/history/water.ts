// Minimal LOCAL copy of the old water total, only so History / badges / weekly / insights can be
// tested on their own. Ports `extractWaterMl` (index.html ~3475) and `getWaterTotal` (~3517) 1:1.
// The water agent owns the real port; callers may pass their own `waterTotal` instead of this one.
import type { Entry } from '../storage/types';

export function extractWaterMl(text: string | null | undefined): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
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
    const g = lower.match(/(\d+)\s*glass/);
    if (g) total = parseInt(g[1], 10) * 200;
    else if (/\bglass\b/.test(lower)) total = 200;
  }
  return total;
}

export type WaterTotalFn = (entries: readonly Pick<Entry, 'cat' | 'text'>[]) => number;

export const getWaterTotal: WaterTotalFn = (entries) =>
  entries.filter((e) => e.cat === 'water').reduce((sum, e) => sum + extractWaterMl(e.text), 0);
