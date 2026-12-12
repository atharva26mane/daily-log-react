// Mood picker (old DS.moodPicker): the mood shape, a big label and a 5-step slider under it.
// The shape follows the thumb smoothly; a tick haptic on every whole step; on release it snaps to the
// step with a tap haptic. onChange gets the whole number 1..5.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { MOOD_LABELS, moodClamp } from './mood';
import { MoodShape } from './MoodShape';

export interface MoodPickerProps {
  /** Whole number 1..5 (controlled). */
  value?: number;
  defaultValue?: number;
  onChange?: (step: number) => void;
  /** Five words, low to high (default Very bad .. Great). */
  labels?: string[];
  /** Accessible name of the slider (default "How did you feel"). */
  ariaLabel?: string;
  className?: string;
  id?: string;
}

export function MoodPicker({
  value,
  defaultValue = 3,
  onChange,
  labels = MOOD_LABELS,
  ariaLabel,
  className,
  id,
}: MoodPickerProps) {
  const startStep = Math.round(moodClamp(+(value ?? defaultValue) || 3, 1, 5));
  const [step, setStep] = useState(startStep);
  const [raw, setRaw] = useState<number>(startStep);
  const input = useRef<HTMLInputElement>(null);
  const stepRef = useRef(step);
  stepRef.current = step;

  // controlled value from the parent
  useEffect(() => {
    if (value === undefined) return;
    const s = Math.round(moodClamp(+value, 1, 5));
    // our own onChange echoed back mid-drag: keep following the thumb
    if (s === stepRef.current) return;
    setStep(s);
    setRaw(s);
  }, [value]);

  // release: snap to the step (native change event, after the drag ends)
  useEffect(() => {
    const i = input.current;
    if (!i) return;
    const snap = () => {
      setRaw(stepRef.current);
      haptic('tap');
    };
    i.addEventListener('change', snap);
    return () => i.removeEventListener('change', snap);
  }, []);

  const word = labels[step - 1];
  return (
    <div className={cx('ds-mood', className)} id={id}>
      <div className="ds-mood-art">
        <MoodShape value={raw} label={ariaLabel} />
      </div>
      <p className="ds-mood-label" aria-live="polite">
        {word}
      </p>
      <div className="ds-mood-range" style={{ '--p': ((raw - 1) / 4).toFixed(4) } as CSSProperties}>
        <input
          ref={input}
          type="range"
          min={1}
          max={5}
          step={0.01}
          value={raw}
          aria-label={ariaLabel || 'How did you feel'}
          aria-valuetext={word}
          onInput={(e) => {
            const v = +(e.target as HTMLInputElement).value;
            const s = Math.round(v);
            setRaw(v);
            if (s !== stepRef.current) {
              stepRef.current = s;
              setStep(s);
              haptic('tick');
              onChange?.(s);
            }
          }}
          onChange={() => {
            /* handled in onInput; React needs a handler for a controlled input */
          }}
        />
        <div className="ds-mood-ends">
          <span>{labels[0]}</span>
          <span>{labels[labels.length - 1]}</span>
        </div>
      </div>
    </div>
  );
}
