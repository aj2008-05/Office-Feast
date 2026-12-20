import { Sparkles } from "lucide-react";
import { ASSISTANT_SUGGESTED_QUESTIONS } from "../../config/constants.js";

/**
 * Clickable event-specific prompt chips that submit common HR planning questions.
 */
export function SuggestedQuestions({ disabled = false, onSelectQuestion }) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        <Sparkles className="h-3.5 w-3.5 text-brand-amber" aria-hidden="true" />
        Suggested Questions
      </p>
      <div className="flex flex-wrap gap-2">
        {ASSISTANT_SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onSelectQuestion(question)}
            className="rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:border-brand-amber hover:bg-[#FEF3C7]/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
