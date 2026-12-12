// Phase 4: Home and Water views of the today page. Placeholder until ported.
import { useStore } from '../../app/useStore';
import { formatDisplayDate, getTodayKey } from '../../lib/time/day';

export function TodayPage({ view }: { view: 'home' | 'water' }) {
  const s = useStore();
  const today = getTodayKey();
  const n = (s.data[today] || []).length;
  return (
    <main id="main-screen" className="screen active">
      <div className="screen-placeholder" data-testid={`screen-${view}`}>
        <h1>{view === 'home' ? 'Home' : 'Water'}</h1>
        <p>
          {formatDisplayDate(today)} · {n} {n === 1 ? 'entry' : 'entries'} today
        </p>
      </div>
    </main>
  );
}
