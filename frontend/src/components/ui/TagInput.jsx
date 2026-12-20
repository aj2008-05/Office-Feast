import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { VALIDATION_LIMITS } from "../../config/constants.js";
import { dedupeNormalizedTags, normalizeText } from "../../utils/formatters.js";

/**
 * Accessible tag list control supporting suggestions and custom free-text entries.
 * Deduplicates tags case-insensitively while preserving the first spelling.
 */
export function TagInput({
  id,
  label,
  required = false,
  values = [],
  onChange,
  suggestions = [],
  placeholder = "Type an item and press Enter",
  helperText = "",
  error = "",
  disabled = false,
  className = "",
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");

  const addTag = (rawTag) => {
    if (disabled) return;
    const cleaned = normalizeText(rawTag);
    if (!cleaned) return;
    if (cleaned.length > VALIDATION_LIMITS.MAX_TAG_LENGTH) {
      setLocalError(`Each entry must be ${VALIDATION_LIMITS.MAX_TAG_LENGTH} characters or less.`);
      return;
    }
    const next = dedupeNormalizedTags([...values, cleaned]);
    if (next.length > VALIDATION_LIMITS.MAX_LIST_ITEMS) {
      setLocalError(`Maximum ${VALIDATION_LIMITS.MAX_LIST_ITEMS} entries allowed.`);
      return;
    }
    setLocalError("");
    onChange(next);
    setDraft("");
  };

  const removeTag = (tagToRemove) => {
    if (disabled) return;
    onChange(values.filter((item) => item !== tagToRemove));
    setLocalError("");
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(draft);
    }
  };

  const existingLower = new Set(values.map((v) => v.toLowerCase()));
  const visibleSuggestions = suggestions.filter((s) => !existingLower.has(s.toLowerCase()));
  const displayedError = error || localError;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
          {label}
          {required && <span className="ml-1 text-[#B91C1C]" aria-hidden="true">*</span>}
        </label>
      )}

      <div className="flex gap-2">
        <input
          id={inputId}
          type="text"
          value={draft}
          disabled={disabled}
          onChange={(e) => {
            setDraft(e.target.value);
            if (localError) setLocalError("");
          }}
          onBlur={() => {
            if (normalizeText(draft)) addTag(draft);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-invalid={Boolean(displayedError)}
          className={`flex-1 min-h-[44px] rounded-lg border bg-surface px-3.5 py-2 text-base sm:text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 disabled:bg-subtle ${
            displayedError ? "border-[#B91C1C]" : "border-hairline-strong focus:border-brand-amber"
          }`}
        />
        <button
          type="button"
          disabled={disabled || !normalizeText(draft)}
          onClick={() => addTag(draft)}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-hairline-strong bg-subtle px-3 text-sm font-medium text-ink hover:bg-hairline transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </div>

      {values.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${label || "Selected"} tags`}>
          {values.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-md border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink"
            >
              {tag}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove ${tag}`}
                  className="rounded p-0.5 text-ink-secondary hover:bg-hairline hover:text-ink cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {visibleSuggestions.length > 0 && !disabled && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ink-muted">Suggestions:</span>
          {visibleSuggestions.slice(0, 8).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addTag(item)}
              className="rounded-md border border-dashed border-hairline-strong px-2 py-0.5 text-xs text-ink-secondary hover:border-brand-amber hover:text-brand-amber transition-colors cursor-pointer"
            >
              + {item}
            </button>
          ))}
        </div>
      )}

      {displayedError && (
        <p className="mt-1.5 text-xs font-medium text-[#B91C1C]" role="alert">
          {displayedError}
        </p>
      )}
      {!displayedError && helperText && (
        <p className="mt-1.5 text-xs text-ink-muted">{helperText}</p>
      )}
    </div>
  );
}
