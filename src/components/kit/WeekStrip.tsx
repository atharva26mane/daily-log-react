// Week strip (.ds-week, old DS.week): seven days, each with a goal ring. Today is marked; a met day's ring is
// green; future days are faded and off. Tapping a day picks it (aria-pressed) with a tick haptic.
import { useState } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Ring } from './Ring';

export interface WeekDay {
  /** Short name, e.g. "Mon". */
  name: string;
  /** Day of the month. */
  date: number | string;
  /** Share of the goal, 0..1 (1 or more = met). */
  p: number;
  today?: boolean;
  future?: boolean;
  /** Accessible name start (default "Mon 7"). */
  label?: string;
  /** Ring colour: water (blue) instead of accent. Met days are always green. */
  water?: boolean;
  /** Put on the button as data-key (e.g. the day's "2026-12-11"), for the page to find it. */
  dayKey?: string;
}

export interface WeekStripProps {
  days: WeekDay[];
  /** Picked day index; default today. */
  selected?: number;
  onPick?: (i: number, day: WeekDay) => void;
  className?: string;
  id?: string;
}

export function dayLabel(d: WeekDay): string {
  return (d.label || d.name + ' ' + d.date) + ', ' + Math.round((d.p || 0) * 100) + '% of goal';
}

export function WeekStrip({ days, selected, onPick, className, id }: WeekStripProps) {
  const [own, setOwn] = useState<number>(() => days.findIndex((d) => d.today));
  const sel = selected !== undefined ? selected : own;
  return (
    <div className={cx('ds-week', className)} id={id}>
      {days.map((d, i) => (
        <button
          key={i}
          type="button"
          className={cx('ds-day', d.today && 'is-today', d.future && 'is-future', d.p >= 1 && 'is-met')}
          aria-pressed={sel === i ? 'true' : 'false'}
          aria-label={dayLabel(d)}
          data-key={d.dayKey}
          disabled={d.future}
          onClick={() => {
            if (selected === undefined) setOwn(i);
            haptic('tick');
            onPick?.(i, d);
          }}
        >
          <span className="ds-day-name" aria-hidden="true">
            {d.name}
          </span>
          <Ring p={d.p || 0} stroke={3.5} tone={d.water ? 'water' : undefined} innerHidden>
            {d.date}
          </Ring>
        </button>
      ))}
    </div>
  );
}
