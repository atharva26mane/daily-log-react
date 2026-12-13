// Settings-style form pieces: FormRow (a row whose end is a control), Note (help text under rows), DoneHead (page header
// with a Done button), GoalStepper, Field and AttrSeg. Styles: form-rows.css.
import {
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type InputHTMLAttributes,
  type Ref,
  type ReactNode,
} from 'react';
import { Button } from './Button';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { pop } from './motion';
import { PageHeader } from './PageHeader';
import './form-rows.css';

export interface FormRowProps {
  icon: IconName;
  /** Icon background, a token (e.g. 'var(--cat-water)'). */
  color?: string;
  label: ReactNode;
  sub?: ReactNode;
  /** The control at the end (input, stepper, switch ...). */
  children?: ReactNode;
  /** Render a <label> so a tap anywhere focuses the control. */
  tap?: boolean;
  id?: string;
  className?: string;
}

export function FormRow({ icon, color, label, sub, children, tap, id, className }: FormRowProps) {
  const Tag = tap ? 'label' : 'div';
  return (
    <Tag
      className={cx('ds-set-row', 'r4-row', className)}
      id={id}
      style={color ? ({ '--row-c': color } as CSSProperties) : undefined}
    >
      <span className="ds-set-ic">
        <Icon name={icon} />
      </span>
      <span className="ds-set-label">
        {label}
        {sub !== undefined && <small>{sub}</small>}
      </span>
      {children !== undefined && <span className="r4-end">{children}</span>}
    </Tag>
  );
}

/** Help text under the rows of a group (plain text on the group's card, never a card of its own). */
export function Note({ children, id }: { children?: ReactNode; id?: string }) {
  return (
    <p className="r4-note" id={id}>
      {children}
    </p>
  );
}

/** Title row of a sheet: sentence-case title and one quiet action (Done / Close). */
export function DoneHead({
  title,
  doneId,
  doneAttrs,
  onDone,
  doneLabel = 'Done',
}: {
  title: string;
  doneId?: string;
  doneAttrs?: Record<string, string>;
  onDone: () => void;
  doneLabel?: string;
}) {
  return (
    <PageHeader
      as="h2"
      className="r4-head"
      title={title}
      actions={
        <Button variant="ghost" id={doneId} onClick={onDone} {...doneAttrs}>
          {doneLabel}
        </Button>
      }
    />
  );
}

/**
 * The kit stepper look (ds-stepper) without its rounding to the step: the daily water goal keeps the exact value
 * and the old clamp (src/lib/settings/settings.ts stepWater), so a goal of 2100 stays 2100 until the next tap.
 */
export function GoalStepper({
  value,
  unit,
  onStep,
  lessLabel,
  moreLabel,
  ids,
}: {
  value: number;
  unit?: string;
  onStep: (dir: 1 | -1) => void;
  lessLabel: string;
  moreLabel: string;
  ids: { minus: string; plus: string; value: string };
}) {
  const out = useRef<HTMLOutputElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    pop(out.current);
  }, [value]);
  const go = (dir: 1 | -1) => {
    moved.current = true;
    haptic('tick');
    onStep(dir);
  };
  return (
    <div className="ds-stepper" data-value={value}>
      <button type="button" id={ids.minus} aria-label={lessLabel} onClick={() => go(-1)}>
        <Icon name="minus" />
      </button>
      <output id={ids.value} aria-live="polite" ref={out}>
        {value.toLocaleString()}
        {unit && <small>{unit}</small>}
      </output>
      <button type="button" id={ids.plus} aria-label={moreLabel} onClick={() => go(1)}>
        <Icon name="plus" />
      </button>
    </div>
  );
}

/** The kit text field (ds-field) with a ref to the input, which the kit TextField does not take. */
export function Field({
  label,
  inputRef,
  className,
  ...rest
}: { label: ReactNode; inputRef?: Ref<HTMLInputElement> } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx('ds-field', className)}>
      <span className="ds-label">{label}</span>
      <input className="ds-input" ref={inputRef} {...rest} />
    </label>
  );
}

/**
 * The kit segmented control (ds-seg) with extra attributes on each button (the old `data-m` hooks), so the old
 * selectors still find the buttons. Same markup, motion and haptic as SegmentedControl.
 */
export function AttrSeg({
  options,
  value,
  onChange,
  labelledBy,
  id,
  attrs,
}: {
  options: { value: string; label: ReactNode; attrs?: Record<string, string> }[];
  value: string;
  onChange: (v: string) => void;
  labelledBy?: string;
  id?: string;
  /** Extra attributes on the container (the old `data-seg` hooks). */
  attrs?: Record<string, string>;
}) {
  const uid = useId();
  const i = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div
      className="ds-seg"
      id={id}
      role="radiogroup"
      aria-labelledby={labelledBy}
      data-uid={uid}
      style={{ '--n': options.length, '--i': i } as CSSProperties}
      {...attrs}
    >
      <span className="ds-seg-thumb" aria-hidden="true"></span>
      {options.map((o, j) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={j === i ? 'true' : 'false'}
          className={j === i ? 'on' : undefined}
          onClick={() => {
            if (j === i) return;
            haptic('tick');
            onChange(o.value);
          }}
          {...o.attrs}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
