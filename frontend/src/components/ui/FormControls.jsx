import { forwardRef } from 'react';
import { Check } from 'lucide-react';

export const Input = forwardRef(function Input(
  {
    id,
    label,
    error,
    valid = false,
    helperText,
    rightElement,
    className = '',
    ...props
  },
  ref
) {
  const showValidTick = Boolean(valid) && !error;
  const paddingRight =
    showValidTick && rightElement
      ? 'pr-16'
      : showValidTick || rightElement
      ? 'pr-10'
      : '';

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-700">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={id}
          className={`w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-slate-300 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 ${paddingRight} ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />

        {(showValidTick || rightElement) && (
          <div className="absolute inset-y-0 right-2.5 flex items-center gap-1.5">
            {showValidTick && (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
                aria-label="Valid"
                title="Valid"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
              </span>
            )}
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="text-xs text-rose-600" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
});

export function Select({
  id,
  label,
  options = [],
  error,
  helperText,
  className = '',
  ...props
}) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-slate-700">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 transition-colors ${
          error
            ? 'border-rose-400 focus:border-rose-500'
            : 'border-slate-200 hover:border-slate-300 focus:border-brand-500'
        } ${className}`}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <p className="text-xs text-rose-600">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}
