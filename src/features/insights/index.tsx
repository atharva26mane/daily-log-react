// Insights, badges and the weekly summary (FEATURES 18, 26). Always mounted: the Insights sheet ('insights'),
// the weekly summary sheet ('weekly') and the badge check. `WeekCard` (#wk-card) is for the Home page and
// `BadgeRow` (.bd-row) for the Forest sheet.
import { useBadgeTick } from './badges';
import { InsightsSheet } from './InsightsSheet';
import { WeeklySheet } from './weekly';

export { BADGE_EVENT, BadgeRow } from './badges';
export { WEEKLY_SHEET, WeekCard, openWeekly } from './weekly';
export { browserCopy } from './clipboard';

export function InsightsLayer() {
  useBadgeTick();
  return (
    <>
      <InsightsSheet />
      <WeeklySheet />
    </>
  );
}
