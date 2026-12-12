// Text field (.ds-field): label, input, help line. `error` turns the border and the help line red;
// a string error replaces the help text.
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  help?: ReactNode;
  error?: boolean | string;
  /** Extra class on the <input> (e.g. 'is-focus' to show the focus look). */
  inputClassName?: string;
}

export function TextField({ label, help, error, className, inputClassName, id, ...rest }: TextFieldProps) {
  const auto = useId();
  const helpId = id ? id + '-help' : auto;
  const helpText = typeof error === 'string' ? error : help;
  return (
    <label className={cx('ds-field', error && 'is-error', className)}>
      <span className="ds-label">{label}</span>
      <input
        className={cx('ds-input', inputClassName)}
        id={id}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={helpText !== undefined ? helpId : undefined}
        {...rest}
      />
      {helpText !== undefined && (
        <span className="ds-help" id={helpId}>
          {helpText}
        </span>
      )}
    </label>
  );
}
