import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import './Input.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Visible label, associated with the input via `htmlFor`. */
  label: string;
  /** Helper text shown under the field (hidden while an error is shown). */
  hint?: string;
  /** Error message. Marks the field `aria-invalid` and is announced via `aria-describedby`. */
  error?: string;
}

/**
 * The one text Input implementation. Label, hint and error are wired for
 * assistive technology; all visuals come from canonical `--ds-*` tokens.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, className, disabled, required, 'aria-describedby': describedByProp, ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? `ds-input-${generatedId.replace(/:/g, '')}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const hasError = Boolean(error);
  const showHint = Boolean(hint) && !hasError;

  const describedBy =
    [describedByProp, showHint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ') || undefined;

  const fieldClasses = [
    'ds-field',
    hasError ? 'ds-field--invalid' : null,
    disabled ? 'ds-field--disabled' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={fieldClasses}>
      <label className="ds-field__label" htmlFor={inputId}>
        {label}
        {required ? (
          <span className="ds-field__required" aria-hidden="true">
            {' *'}
          </span>
        ) : null}
      </label>
      <input
        ref={ref}
        id={inputId}
        className="ds-input"
        disabled={disabled}
        required={required}
        aria-invalid={hasError ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {showHint ? (
        <p id={hintId} className="ds-field__hint">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} className="ds-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
});
