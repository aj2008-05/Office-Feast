import { useId } from "react";

export function Textarea({
  id,
  label,
  required = false,
  helperText = "",
  error = "",
  maxLength,
  value = "",
  rows = 3,
  className = "",
  ...props
}) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  const errorId = `${textareaId}-error`;
  const helperId = `${textareaId}-helper`;

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        {label && (
          <label htmlFor={textareaId} className="block text-sm font-medium text-ink">
            {label}
            {required && <span className="ml-1 text-[#B91C1C]" aria-hidden="true">*</span>}
          </label>
        )}
        {typeof maxLength === "number" && (
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {String(value || "").length}/{maxLength}
          </span>
        )}
      </div>
      <textarea
        id={textareaId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`w-full rounded-lg border bg-surface px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 disabled:bg-subtle disabled:text-ink-muted ${
          error
            ? "border-[#B91C1C]"
            : "border-hairline-strong hover:border-ink-secondary focus:border-brand-amber"
        }`}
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
