import { useId } from "react";

export function Input({
  id,
  label,
  required = false,
  helperText = "",
  error = "",
  className = "",
  inputClassName = "",
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {required && <span className="ml-1 text-[#B91C1C]" aria-hidden="true">*</span>}
        </label>
      )}
      <input
        id={inputId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`w-full min-h-[44px] rounded-lg border bg-surface px-3.5 py-2 text-base sm:text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 disabled:bg-subtle disabled:text-ink-muted ${
          error
            ? "border-[#B91C1C] focus:border-[#B91C1C]"
            : "border-hairline-strong hover:border-ink-secondary focus:border-brand-amber"
        } ${inputClassName}`}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-ink-muted">
          {helperText}
        </p>
      )}
    </div>
  );
}
