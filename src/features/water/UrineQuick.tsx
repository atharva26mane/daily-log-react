// Quick bathroom visit: one slider for the urine colour (4 steps, very light to dark). Moving it and letting go logs
// the visit (a diary entry with the colour) and sets the plan's urine signal, so the next sip, Home, the Water tab,
// the widgets and the notifications move together. Same entry as the phone's Urine widget.
import { useState, type CSSProperties } from 'react';
import { schedSoon } from '../../app/native';
import { Slider } from '../../components/kit';
import { toast } from '../../components/toast';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { setSignal } from '../../lib/waterPlan/v2/ui';
import { URINE } from '../../lib/waterPlan/signal';
import { URINE_LEVELS, visitEntry, visitToast, type UrineLevel } from '../../lib/water/urine';
import { addEntries, saveSettingsWith } from './actions';
import { v2Plan } from './model';

/** The 4 colours of the track: very light, light, yellow, dark (from the Track signal drops). */
export const URINE_TRACK = [URINE[0][0], URINE[2][0], URINE[3][0], URINE[4][0]] as const;

/** Log one visit now. Returns the toast line ("Logged: dark urine at 2:10 pm. Moved sooner: ..."). */
export function logVisit(v: UrineLevel, now: Date = new Date()): string {
  const ms = now.getTime();
  addEntries(getTodayKey(now), [visitEntry(v, ms)]);
  saveSettingsWith(setSignal(store.settings, 'urine', v, ms));
  schedSoon();
  const P = v2Plan(now);
  const why = P && P.urineWhy ? ' ' + P.urineWhy + '.' : '';
  return visitToast(v, ms) + '.' + why;
}

export function UrineQuick({ id = 'ur-quick' }: { id?: string }) {
  const [v, setV] = useState<UrineLevel>(1);
  const [done, setDone] = useState('');
  const track = 'linear-gradient(90deg, ' + URINE_TRACK.join(', ') + ')';
  return (
    <div className="ur-quick" style={{ '--ur-track': track } as CSSProperties}>
      <Slider
        id={id}
        label="Bathroom visit"
        min={0}
        max={3}
        step={1}
        value={v}
        format={(x) => URINE_LEVELS[x]}
        ticks={['Very light', 'Dark']}
        onChange={(x) => setV(x as UrineLevel)}
        onCommit={(x) => {
          const line = logVisit(x as UrineLevel);
          setDone(line);
          toast(line);
        }}
      />
      <p className="ur-quick-note" aria-live="polite">
        {done || 'Move it to the colour and let go to log a visit.'}
      </p>
    </div>
  );
}
