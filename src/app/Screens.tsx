import type { TabName } from '../components/TabBar';
import { useStore } from './useStore';
import { getTodayKey, formatDisplayDate } from '../lib/time/day';

/**
 * Phase 2: empty screens for each tab. Each feature folder replaces its placeholder in Phase 4.
 */
export function Screens({ tab }: { tab: TabName; onClose: () => void }) {
  const s = useStore();
  const today = getTodayKey();
  const n = (s.data[today] || []).length;
  const title: Record<TabName, string> = {
    home: 'Home',
    water: 'Water',
    add: 'Add entry',
    history: 'History',
    settings: 'Settings',
  };
  return (
    <main id="main-screen" className="screen active">
      <div className="screen-placeholder" data-testid={`screen-${tab}`}>
        <h1>{title[tab]}</h1>
        <p>
          {formatDisplayDate(today)} · {n} {n === 1 ? 'entry' : 'entries'} today
        </p>
      </div>
    </main>
  );
}
