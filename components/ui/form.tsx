/**
 * Basic building blocks for forms.
 * Presentational only — field state and submit logic live in the pages/forms.
 *
 * Shared conventions:
 * - `required` renders a red asterisk plus a screen-reader "(required)"
 * - `hideLabel` keeps the accessible label but hides it visually (compact /
 *   inline layouts)
 * - field errors render below the control with role="alert"
 * - form-level errors use the shared <FormError /> instead of hand-written
 *   red paragraphs
 */

import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

const INPUT_CLASSNAME =
  'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none aria-[invalid=true]:border-red-500';

interface FieldCommonProps {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  /** Mark the field as required (red asterisk + aria-required). */
  required?: boolean;
  /** Visually hide the label while keeping it accessible. */
  hideLabel?: boolean;
}

function FieldLabel({
  id,
  label,
  required,
  hideLabel,
}: Pick<FieldCommonProps, 'id' | 'label' | 'required' | 'hideLabel'>) {
  return (
    // The asterisk lives outside the <label> so the label text (and the
    // input's accessible name) stays exactly the label string.
    <div className={hideLabel ? 'sr-only' : 'flex items-center gap-0.5'}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      {required && (
        <>
          <span className="text-sm text-red-600" aria-hidden="true">
            *
          </span>
          <span className="sr-only">(required)</span>
        </>
      )}
    </div>
  );
}

function FieldFooter({ id, hint, error }: Pick<FieldCommonProps, 'id' | 'hint' | 'error'>) {
  return (
    <>
      {hint && !error && <p className="text-xs text-gray-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

interface FormFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, keyof FieldCommonProps>,
    FieldCommonProps {}

export function FormField({
  id,
  label,
  hint,
  error,
  required,
  hideLabel,
  ...inputProps
}: FormFieldProps) {
  return (
    <div className="space-y-1" data-testid={`form-field-${id}`}>
      <FieldLabel id={id} label={label} required={required} hideLabel={hideLabel} />
      <input
        id={id}
        name={id}
        className={INPUT_CLASSNAME}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...inputProps}
      />
      <FieldFooter id={id} hint={hint} error={error} />
    </div>
  );
}

interface FormTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, keyof FieldCommonProps>,
    FieldCommonProps {}

export function FormTextarea({
  id,
  label,
  hint,
  error,
  required,
  hideLabel,
  ...textareaProps
}: FormTextareaProps) {
  return (
    <div className="space-y-1" data-testid={`form-field-${id}`}>
      <FieldLabel id={id} label={label} required={required} hideLabel={hideLabel} />
      <textarea
        id={id}
        name={id}
        className={INPUT_CLASSNAME}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...textareaProps}
      />
      <FieldFooter id={id} hint={hint} error={error} />
    </div>
  );
}

interface FormSelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, keyof FieldCommonProps>,
    FieldCommonProps {
  children: ReactNode;
}

export function FormSelect({
  id,
  label,
  hint,
  error,
  required,
  hideLabel,
  children,
  ...selectProps
}: FormSelectProps) {
  return (
    <div className="space-y-1" data-testid={`form-field-${id}`}>
      <FieldLabel id={id} label={label} required={required} hideLabel={hideLabel} />
      <select
        id={id}
        name={id}
        className={INPUT_CLASSNAME}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...selectProps}
      >
        {children}
      </select>
      <FieldFooter id={id} hint={hint} error={error} />
    </div>
  );
}

interface FormErrorProps {
  /** Message to show; renders nothing when null/empty. */
  error?: string | null;
  testId?: string;
}

/** Shared inline form-level / area-level error message. */
export function FormError({ error, testId }: FormErrorProps) {
  if (!error) return null;
  return (
    <p className="text-sm text-red-600" role="alert" data-testid={testId}>
      {error}
    </p>
  );
}

interface FormActionsProps {
  children: ReactNode;
}

export function FormActions({ children }: FormActionsProps) {
  return <div className="flex items-center gap-3">{children}</div>;
}
