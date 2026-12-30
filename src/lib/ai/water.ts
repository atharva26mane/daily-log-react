// Water amounts in words, as the AI layer and the local parser read them. One rule for all of it: the
// code lives in `src/lib/water/amount.ts`; this file keeps the names the AI modules import, with the
// settings-based signatures they use.
import type { Entry, Settings } from '../storage/types';
import {
  WATER_MAX_ML,
  WATER_MIN_ML,
  WSZ_DEFAULT,
  extractWaterMl as extractWaterMlOf,
  getWaterTotal as getWaterTotalOf,
  parseWaterAmount as parseWaterAmountOf,
  waterAsk,
  waterUnits as waterUnitsOf,
  waterUnitsText as waterUnitsTextOf,
  type WaterAmount,
  type WaterUnits,
  type WaterWhy,
} from '../water/amount';

export { WATER_MAX_ML, WATER_MIN_ML, WSZ_DEFAULT, waterAsk };
export type { WaterAmount, WaterUnits, WaterWhy };

/** Ml in an entry text (used for every total). Glass / cup sizes come from the settings when given. */
export function extractWaterMl(text: string | null | undefined, settings?: Settings): number {
  return extractWaterMlOf(text, settings);
}

export function getWaterTotal(entries: readonly Entry[], settings?: Settings): number {
  return getWaterTotalOf(entries, settings);
}

/** Your own named sizes (Settings > Water sizes, each 10-2000, else default) and My water bottle (100-5000, else 0). */
export function waterUnits(settings: Settings): WaterUnits {
  return waterUnitsOf(settings);
}

export function waterUnitsText(settings: Settings): string {
  return waterUnitsTextOf(waterUnitsOf(settings));
}

/** How much water does this line say? why: 'none', 'unit', 'range', 'bottle', 'negative'. */
export function parseWaterAmount(text: unknown, settings: Settings): WaterAmount {
  return parseWaterAmountOf(text === undefined || text === null ? '' : String(text), waterUnitsOf(settings));
}
